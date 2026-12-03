import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';

import {
  LIVE_CONTENT_COLLECTIONS,
  changesWaitingToGoLive,
  liveContentAsOf,
  waitingChangeHref,
} from '../cms/lib/live-content';
import { approveAndDeploy } from '../cms/lib/review-deploy';

const root = path.resolve(__dirname, '..');

function profileFetch(stamps: Record<string, unknown>) {
  return vi.fn(async (url: string) => {
    const host = new URL(url).hostname;
    if (!(host in stamps)) throw new Error('offline');
    const value = stamps[host];
    if (value === 404) return new Response('missing', { status: 404 });
    return new Response(JSON.stringify({ commit: 'abc', contentAsOf: value }), { status: 200 });
  }) as unknown as typeof fetch;
}

describe('liveContentAsOf', () => {
  it('reads both live stamps and takes the older one', async () => {
    const result = await liveContentAsOf({
      fetchImpl: profileFetch({
        'www.timemission.com': '2026-12-01T10:00:00.000Z',
        'www.timemission.eu': '2026-12-01T09:00:00.000Z',
      }),
    });
    expect(result.us?.toISOString()).toBe('2026-12-01T10:00:00.000Z');
    expect(result.eu?.toISOString()).toBe('2026-12-01T09:00:00.000Z');
    expect(result.oldest?.toISOString()).toBe('2026-12-01T09:00:00.000Z');
  });

  it('is unknown when either site has no stamp, fails, or cannot be reached', async () => {
    for (const stamps of [
      { 'www.timemission.com': '2026-12-01T10:00:00.000Z', 'www.timemission.eu': null },
      { 'www.timemission.com': '2026-12-01T10:00:00.000Z', 'www.timemission.eu': 404 },
      { 'www.timemission.com': '2026-12-01T10:00:00.000Z' },
      { 'www.timemission.com': 'not a date', 'www.timemission.eu': '2026-12-01T10:00:00.000Z' },
    ]) {
      const result = await liveContentAsOf({ fetchImpl: profileFetch(stamps) });
      expect(result.oldest).toBeNull();
    }
  });
});

type Doc = Record<string, unknown> & { id: number; updatedAt: string };

function fakePayload(docs: Record<string, Doc[]>, showLocalFacts = true) {
  const calls: Array<{ collection: string; where: unknown; overrideAccess: unknown }> = [];
  return {
    calls,
    payload: {
      find: vi.fn(async ({ collection, overrideAccess, where }) => {
        calls.push({ collection, overrideAccess, where });
        const since = where.and[0].updatedAt.greater_than;
        const skipReview = where.and.some((clause: Record<string, unknown>) => 'needsReview' in clause);
        return {
          docs: (docs[collection] || []).filter(
            (doc) =>
              doc.updatedAt > since && doc.published === true && (!skipReview || doc.needsReview !== true),
          ),
        };
      }),
      findGlobal: vi.fn(async () => ({ showLocalFacts })),
      logger: { error: vi.fn() },
    },
  };
}

const asOf = {
  eu: new Date('2026-12-01T09:00:00.000Z'),
  oldest: new Date('2026-12-01T09:00:00.000Z'),
  us: new Date('2026-12-01T10:00:00.000Z'),
};
const owner = { collection: 'users', id: 1, role: 'admin' };

describe('changesWaitingToGoLive', () => {
  const docs: Record<string, Doc[]> = {
    'location-details': [
      { id: 1, locationSlug: 'manassas', published: true, updatedAt: '2026-12-01T09:30:00.000Z' },
      { id: 2, locationSlug: 'dallas', needsReview: true, published: true, updatedAt: '2026-12-01T09:40:00.000Z' },
      { id: 3, locationSlug: 'houston', published: true, updatedAt: '2026-12-01T08:00:00.000Z' },
    ],
    'announcement-banners': [
      { id: 7, published: false, title: 'Draft banner', updatedAt: '2026-12-01T09:50:00.000Z' },
    ],
    'blog-posts': [{ id: 9, published: true, title: 'Boston opening', updatedAt: '2026-12-01T11:00:00.000Z' }],
    'site-pages': [{ id: 4, path: '/missions', published: true, title: 'Missions', updatedAt: '2026-12-01T10:30:00.000Z' }],
  };

  it('lists approved changes saved after the older live stamp, newest first', async () => {
    const { calls, payload } = fakePayload(docs);
    const result = await changesWaitingToGoLive(payload as never, owner, { asOf });
    expect(result?.map((change) => `${change.collection}:${change.id}`)).toEqual([
      'blog-posts:9',
      'site-pages:4',
      'location-details:1',
    ]);
    expect(result?.[2].title).toBe('Manassas');
    expect(calls.map((call) => call.collection).sort()).toEqual([...LIVE_CONTENT_COLLECTIONS].sort());
    expect(calls.every((call) => call.overrideAccess === false)).toBe(true);
  });

  it('limits venue managers to the content they can change', async () => {
    const { calls, payload } = fakePayload(docs);
    await changesWaitingToGoLive(payload as never, { ...owner, role: 'venue_manager', venues: ['manassas'] }, { asOf });
    expect(calls.map((call) => call.collection).sort()).toEqual(['announcement-banners', 'blog-posts', 'local-facts', 'local-group-pages', 'location-details']);
  });

  it('leaves hidden local facts out of the list', async () => {
    const { calls, payload } = fakePayload(docs, false);
    await changesWaitingToGoLive(payload as never, owner, { asOf });
    expect(calls.map((call) => call.collection)).not.toContain('local-facts');
  });

  it('returns null when the live content time is unknown', async () => {
    const { payload } = fakePayload(docs);
    const result = await changesWaitingToGoLive(payload as never, owner, { asOf: { eu: null, oldest: null, us: null } });
    expect(result).toBeNull();
    expect(payload.find).not.toHaveBeenCalled();
  });

  it('links each change to the page that edits it', () => {
    expect(waitingChangeHref({ collection: 'blog-posts', id: 9 })).toBe('/blog/9');
    expect(waitingChangeHref({ collection: 'landings', id: 3 })).toBe('/landings/3');
    expect(waitingChangeHref({ collection: 'location-details', id: 1 })).toBe('/locations/bulk');
    expect(waitingChangeHref({ collection: 'announcement-banners', id: 7 })).toBe('/announcements');
    expect(waitingChangeHref({ collection: 'site-pages', id: 4 })).toBe('/search');
    expect(waitingChangeHref({ collection: 'local-facts', id: 5 })).toBe('/locations/facts');
  });
});

describe('approveAndDeploy', () => {
  function setup(triggerStatus: Record<string, unknown>, failUpdate = false) {
    const update = vi.fn(async () => {
      if (failUpdate) throw new Error('validation');
      return {};
    });
    const trigger = vi.fn(async () => triggerStatus as { status: string });
    return { payload: { logger: { error: vi.fn() }, update } as never, trigger, update };
  }

  it('approves and publishes, then starts a deploy', async () => {
    const { payload, trigger, update } = setup({ status: 'triggered' });
    const result = await approveAndDeploy({ collection: 'blog-posts', id: 9, payload, publish: true, trigger, user: owner });
    expect(result.status).toBe('approved-deployed');
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { needsReview: false, published: true }, id: 9, overrideAccess: false }),
    );
    expect(trigger).toHaveBeenCalledWith(expect.objectContaining({ reason: 'review-approve-deploy' }));
  });

  it('never publishes venue details from the review step', async () => {
    const { payload, trigger, update } = setup({ status: 'triggered' });
    await approveAndDeploy({ collection: 'location-details', id: 1, payload, publish: true, trigger, user: owner });
    expect(update).toHaveBeenCalledWith(expect.objectContaining({ data: { needsReview: false } }));
  });

  it('reports why the deploy did not start after approving', async () => {
    const cases: Array<[Record<string, unknown>, string]> = [
      [{ status: 'pending-review' }, 'approved-deploy-waits-review'],
      [{ retryAt: '2026-12-01T10:10:00.000Z', status: 'cooldown' }, 'approved-deploy-cooldown'],
      [{ status: 'forbidden' }, 'approved-deploy-forbidden'],
      [{ status: 'failed' }, 'approved-deploy-failed'],
      [{ status: 'log-failed' }, 'approved-deploy-failed'],
    ];
    for (const [triggerResult, expected] of cases) {
      const { payload, trigger } = setup(triggerResult);
      const result = await approveAndDeploy({ collection: 'blog-posts', id: 9, payload, publish: false, trigger, user: owner });
      expect(result.status).toBe(expected);
    }
  });

  it('does not deploy when the approval fails', async () => {
    const { payload, trigger } = setup({ status: 'triggered' }, true);
    const result = await approveAndDeploy({ collection: 'blog-posts', id: 9, payload, publish: true, trigger, user: owner });
    expect(result.status).toBe('approve-failed');
    expect(trigger).not.toHaveBeenCalled();
  });
});

describe('build content stamp', () => {
  it('records when the build reads CMS content in the site profile', () => {
    const build = fs.readFileSync(path.join(root, 'scripts/build-site-output.mjs'), 'utf8');
    const finalize = fs.readFileSync(path.join(root, 'scripts/finalize-site-profile.mjs'), 'utf8');
    const check = fs.readFileSync(path.join(root, 'scripts/check-site-profile-output.mjs'), 'utf8');
    // The stamp is set before the first build step, which is the first to read the CMS.
    expect(build.indexOf('process.env.TM_CONTENT_AS_OF = cmsContentAsOf()')).toBeGreaterThan(-1);
    expect(build.indexOf('process.env.TM_CONTENT_AS_OF = cmsContentAsOf()')).toBeLessThan(build.indexOf('const steps = ['));
    expect(finalize).toContain("contentAsOf: String(process.env.TM_CONTENT_AS_OF || '').trim() || null");
    expect(check).toContain('contentAsOf must be null or an ISO timestamp');
  });
});
