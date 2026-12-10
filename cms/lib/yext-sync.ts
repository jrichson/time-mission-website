// Copies hours from Yext into the CMS for venues linked to a Yext location
// (Hours page, "Hours from Yext"). Runs from the scheduled GitHub workflow
// through POST /api/yext-hours-sync, or from the "Check Yext now" button.
import { timingSafeEqual } from 'node:crypto';

import type { Payload, PayloadRequest } from 'payload';

import { triggerSystemDeploy } from './cms-deploy-gate.js';
import { SITE_SETTINGS_SLUG } from './site-settings.js';
import { YEXT_API_VERSION, planYextHours, venueToday, type YextHours } from './yext-hours';

export const YEXT_SYNC_ACTOR = 'Yext hours sync';
const YEXT_ENTITIES_URL = 'https://api.yextapis.com/v2/accounts/me/entities';
const YEXT_TIMEOUT_MS = 20_000;
const MAX_PAGES = 10;

type YextEntity = { hours?: YextHours | null; meta?: { id?: string }; name?: string; timezone?: string };

type LinkedDoc = {
  hours?: unknown;
  id: number | string;
  locationSlug: string;
  published?: boolean | null;
  specialHours?: unknown;
  title?: string;
  yext?: { entityId?: string | null; syncHours?: boolean | null } | null;
};

export type VenueSyncResult = {
  notes: string[];
  slug: string;
  status: 'failed' | 'missing' | 'unchanged' | 'updated';
  title: string;
};

export type YextSyncResult = {
  checkedAt: string;
  deploy: { message: string; status: string } | null;
  error: string | null;
  ok: boolean;
  summary: string;
  venues: VenueSyncResult[];
};

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** Every Yext location the key can read, by Yext entity ID. Never puts the key in an error. */
export async function fetchYextEntities(apiKey: string, fetchImpl: typeof fetch = fetch): Promise<Map<string, YextEntity>> {
  const entities = new Map<string, YextEntity>();
  let pageToken = '';
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const url = new URL(YEXT_ENTITIES_URL);
    url.searchParams.set('api_key', apiKey);
    url.searchParams.set('v', YEXT_API_VERSION);
    url.searchParams.set('limit', '50');
    url.searchParams.set('fields', 'name,hours,timezone,meta');
    if (pageToken) url.searchParams.set('pageToken', pageToken);

    const res = await fetchImpl(url, { signal: AbortSignal.timeout(YEXT_TIMEOUT_MS) });
    const body = (await res.json().catch(() => null)) as {
      meta?: { errors?: Array<{ message?: string }> };
      response?: { entities?: YextEntity[]; pageToken?: string };
    } | null;
    if (!res.ok) {
      const reason = body?.meta?.errors?.[0]?.message;
      throw new Error(`Yext returned ${res.status}${reason ? `: ${reason}` : ''}`);
    }
    for (const entity of body?.response?.entities ?? []) {
      const id = typeof entity?.meta?.id === 'string' ? entity.meta.id : '';
      if (id) entities.set(id, entity);
    }
    pageToken = body?.response?.pageToken || '';
    if (!pageToken) break;
  }
  return entities;
}

function summarize(venues: VenueSyncResult[]): string {
  if (!venues.length) return 'No venue takes its hours from Yext.';
  const by = (status: VenueSyncResult['status']) => venues.filter((venue) => venue.status === status);
  const parts: string[] = [];
  const updated = by('updated');
  parts.push(updated.length ? `Updated ${updated.map((venue) => venue.title).join(', ')}.` : 'No hours changed.');
  for (const venue of [...by('missing'), ...by('failed')]) parts.push(`${venue.title}: ${venue.notes.join(' ')}`);
  return parts.join(' ');
}

async function recordResult(payload: Payload, result: YextSyncResult) {
  try {
    await payload.updateGlobal({
      data: { yextHoursCheckedAt: result.checkedAt, yextHoursResult: result.summary.slice(0, 1000) } as never,
      depth: 0,
      overrideAccess: true,
      slug: SITE_SETTINGS_SLUG as never,
    });
  } catch (error) {
    payload.logger?.error?.(`[yext-sync] could not record the result: ${errorMessage(error)}`);
  }
}

export async function runYextHoursSync({
  apiKey = process.env.YEXT_API_KEY || '',
  deploy = false,
  fetchImpl = fetch,
  now = new Date(),
  payload,
}: {
  apiKey?: string;
  deploy?: boolean;
  fetchImpl?: typeof fetch;
  now?: Date;
  payload: Payload;
}): Promise<YextSyncResult> {
  const checkedAt = now.toISOString();
  const finish = async (result: Omit<YextSyncResult, 'checkedAt' | 'summary'> & { summary?: string }) => {
    const done = { ...result, checkedAt, summary: result.summary ?? summarize(result.venues) };
    await recordResult(payload, done);
    return done;
  };

  const found = await payload.find({
    collection: 'location-details' as never,
    depth: 0,
    limit: 100,
    overrideAccess: true,
    pagination: false,
    where: { 'yext.syncHours': { equals: true } } as never,
  });
  const docs = (found.docs as unknown as LinkedDoc[]).filter((doc) => (doc.yext?.entityId || '').trim());
  if (!docs.length) return finish({ deploy: null, error: null, ok: true, venues: [] });

  if (!apiKey.trim()) {
    return finish({ deploy: null, error: 'YEXT_API_KEY is not set.', ok: false, summary: 'YEXT_API_KEY is not set on the CMS.', venues: [] });
  }

  let entities: Map<string, YextEntity>;
  try {
    entities = await fetchYextEntities(apiKey.trim(), fetchImpl);
  } catch (error) {
    const message = errorMessage(error);
    payload.logger?.error?.(`[yext-sync] ${message}`);
    return finish({ deploy: null, error: message, ok: false, summary: `Could not read Yext: ${message}`, venues: [] });
  }

  const venues: VenueSyncResult[] = [];
  let publishedChange = false;
  for (const doc of docs) {
    const title = doc.title || doc.locationSlug;
    const entityId = (doc.yext?.entityId || '').trim();
    const entity = entities.get(entityId);
    if (!entity) {
      venues.push({ notes: [`Yext has no location with ID "${entityId}".`], slug: doc.locationSlug, status: 'missing', title });
      continue;
    }

    const plan = planYextHours(doc, entity.hours, { today: venueToday(now, entity.timezone) });
    if (!plan.changed) {
      venues.push({ notes: plan.notes, slug: doc.locationSlug, status: 'unchanged', title });
      continue;
    }

    try {
      await payload.update({
        collection: 'location-details' as never,
        context: { yextHoursSync: true },
        data: {
          hours: plan.hours,
          specialHours: plan.specialHours.map((row) => ({ ...row, close: row.close || null, open: row.open || null })),
        } as never,
        depth: 0,
        id: doc.id,
        overrideAccess: true,
      });
      venues.push({ notes: plan.notes, slug: doc.locationSlug, status: 'updated', title });
      if (doc.published) publishedChange = true;
    } catch (error) {
      payload.logger?.error?.(`[yext-sync] ${doc.locationSlug} save failed: ${errorMessage(error)}`);
      venues.push({ notes: [`Could not save: ${errorMessage(error)}`], slug: doc.locationSlug, status: 'failed', title });
    }
  }

  let deployResult: YextSyncResult['deploy'] = null;
  if (deploy && publishedChange) {
    const started = await triggerSystemDeploy({
      actor: YEXT_SYNC_ACTOR,
      reason: 'yext-hours-sync',
      req: { payload } as unknown as PayloadRequest,
    });
    deployResult = { message: started.message, status: started.status };
  }

  const failed = venues.some((venue) => venue.status === 'failed');
  const summary = [summarize(venues), deployResult ? `Deploy: ${deployResult.message}` : '']
    .filter(Boolean)
    .join(' ');
  return finish({ deploy: deployResult, error: null, ok: !failed, summary, venues });
}

/** True when the request carries the sync token the CMS was given (YEXT_SYNC_TOKEN). */
export function hasSyncToken(header: string | null | undefined, token = process.env.YEXT_SYNC_TOKEN || ''): boolean {
  const expected = token.trim();
  const match = /^Bearer\s+(\S+)$/i.exec((header || '').trim());
  if (expected.length < 32 || !match) return false;
  const given = Buffer.from(match[1]);
  const wanted = Buffer.from(expected);
  return given.length === wanted.length && timingSafeEqual(given, wanted);
}

function isAdmin(user: unknown): boolean {
  const candidate = user as { collection?: string; role?: string } | null;
  return candidate?.collection === 'users' && candidate.role === 'admin';
}

// POST /api/yext-hours-sync. The scheduled workflow calls it with the sync
// token and gets a deploy when hours changed; ?deploy=0 only saves.
export const yextHoursSyncEndpoint = {
  handler: async (req: PayloadRequest) => {
    const byToken = hasSyncToken(req.headers.get('authorization'));
    if (!byToken && !isAdmin(req.user)) {
      return Response.json({ error: 'Not allowed.' }, { status: 401 });
    }
    const url = new URL(req.url || 'http://cms.local/');
    const deploy = byToken && url.searchParams.get('deploy') !== '0';
    const result = await runYextHoursSync({ deploy, payload: req.payload });
    return Response.json(result, { status: result.ok ? 200 : 502 });
  },
  method: 'post' as const,
  path: '/yext-hours-sync',
};
