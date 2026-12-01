// Data for the review queue and edit history pages. A record is pending when a
// venue manager save set needsReview. Its "before" is the newest saved version
// that was not pending, i.e. the last state someone approved.
import type { Payload } from 'payload';

import { affectedPages, type AffectedPages } from './affected-pages';
import { untranslatedHoursCopy } from './hours-copy-check';
import {
  REVIEW_COLLECTIONS,
  diffDocs,
  docTitle,
  type FieldChange,
  type ReviewCollection,
} from './review-diff';

type CmsUser = { collection?: string; id: number | string; role?: string | null };
type AnyDoc = Record<string, unknown> & { id: number | string; updatedAt?: string };
type VersionDoc = { id: number | string; updatedAt?: string; version: AnyDoc };

const HISTORY_LIMIT = 50;

export function canReview(user: CmsUser | null | undefined): boolean {
  return user?.collection === 'users' && (user.role === 'admin' || user.role === 'editor');
}

function editorId(doc: AnyDoc | undefined): string | null {
  const value = doc?.lastEditedBy;
  if (value && typeof value === 'object') return String((value as { id: unknown }).id);
  return value == null ? null : String(value);
}

// Emails for display. Editors cannot read other user records, so this lookup
// bypasses access and returns only id -> email.
async function editorEmails(payload: Payload, ids: Array<string | null>): Promise<Map<string, string>> {
  const unique = [...new Set(ids.filter((id): id is string => Boolean(id)))];
  if (!unique.length) return new Map();
  const result = await payload.find({
    collection: 'users',
    depth: 0,
    limit: unique.length,
    overrideAccess: true,
    pagination: false,
    select: { email: true },
    where: { id: { in: unique } },
  });
  return new Map(result.docs.map((doc) => [String(doc.id), String(doc.email)]));
}

async function versionsOf(payload: Payload, user: CmsUser, collection: ReviewCollection, id: number | string) {
  const result = await payload.findVersions({
    collection,
    depth: 0,
    limit: HISTORY_LIMIT,
    overrideAccess: false,
    sort: '-updatedAt',
    user,
    where: { parent: { equals: id } },
  });
  return result.docs as unknown as VersionDoc[];
}

export type PendingChange = {
  affected: AffectedPages;
  /** Venue hours text the translated pages will show in English. */
  englishOnly: string[];
  baselineVersionId: number | string | null;
  changes: FieldChange[];
  collection: ReviewCollection;
  doc: AnyDoc;
  editors: string[];
  id: number | string;
  title: string;
  updatedAt?: string;
};

export async function loadPendingChanges(payload: Payload, user: CmsUser): Promise<PendingChange[]> {
  const pending = (
    await Promise.all(
      REVIEW_COLLECTIONS.map(async (collection) => {
        const result = await payload.find({
          collection,
          depth: 0,
          limit: 100,
          overrideAccess: false,
          sort: '-updatedAt',
          user,
          where: { needsReview: { equals: true } },
        });
        return (result.docs as unknown as AnyDoc[]).map((doc) => ({ collection, doc }));
      }),
    )
  ).flat();

  const withVersions = await Promise.all(
    pending.map(async ({ collection, doc }) => {
      const versions = await versionsOf(payload, user, collection, doc.id);
      const baselineIndex = versions.findIndex((entry) => entry.version.needsReview !== true);
      const baseline = baselineIndex >= 0 ? versions[baselineIndex] : null;
      const sinceBaseline = baselineIndex >= 0 ? versions.slice(0, baselineIndex) : versions;
      return { baseline, collection, doc, editorIds: sinceBaseline.map((entry) => editorId(entry.version)) };
    }),
  );
  const emails = await editorEmails(payload, withVersions.flatMap((entry) => entry.editorIds));

  const changes = await Promise.all(
    withVersions.map(async ({ baseline, collection, doc, editorIds }) => ({
      affected: await affectedPages(collection, doc),
      englishOnly: collection === 'location-details' ? untranslatedHoursCopy(doc) : [],
      baselineVersionId: baseline?.id ?? null,
      changes: diffDocs(collection, baseline?.version ?? null, doc),
      collection,
      doc,
      editors: [...new Set(editorIds.map((id) => (id && emails.get(id)) || 'Unknown account'))],
      id: doc.id,
      title: docTitle(collection, doc),
      updatedAt: doc.updatedAt,
    })),
  );

  return changes.sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
}

export type HistoryEntry = {
  changes: FieldChange[];
  editor: string;
  id: number | string;
  isCurrent: boolean;
  pending: boolean;
  updatedAt?: string;
};

export async function loadHistory(
  payload: Payload,
  user: CmsUser,
  collection: ReviewCollection,
  id: number | string,
): Promise<{ doc: AnyDoc; entries: HistoryEntry[]; title: string } | null> {
  const doc = (await payload
    .findByID({ collection, depth: 0, id, overrideAccess: false, user })
    .catch(() => null)) as AnyDoc | null;
  if (!doc) return null;

  const versions = await versionsOf(payload, user, collection, id);
  const emails = await editorEmails(payload, versions.map((entry) => editorId(entry.version)));
  const entries = versions.map((entry, index) => {
    const previous = versions[index + 1]?.version ?? null;
    const editor = editorId(entry.version);
    return {
      changes: diffDocs(collection, previous, entry.version),
      editor: (editor && emails.get(editor)) || 'Unknown account',
      id: entry.id,
      isCurrent: index === 0,
      pending: entry.version.needsReview === true,
      updatedAt: entry.updatedAt,
    };
  });

  return { doc, entries, title: docTitle(collection, doc) };
}

// Recently saved records across the reviewed collections, for the history index.
export async function loadRecentChanges(payload: Payload, user: CmsUser) {
  const lists = await Promise.all(
    REVIEW_COLLECTIONS.map(async (collection) => {
      const result = await payload.find({
        collection,
        depth: 0,
        limit: 10,
        overrideAccess: false,
        sort: '-updatedAt',
        user,
      });
      return (result.docs as unknown as AnyDoc[]).map((doc) => ({
        collection,
        id: doc.id,
        title: docTitle(collection, doc),
        updatedAt: doc.updatedAt,
      }));
    }),
  );
  return lists
    .flat()
    .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)))
    .slice(0, 15);
}

// Published location records with unreviewed venue manager changes. These are
// the only pending changes a deploy would publish (pending announcements and
// blog posts are saved unpublished).
export async function pendingLiveChangeCount(payload: Payload): Promise<number> {
  const result = await payload.count({
    collection: 'location-details',
    overrideAccess: true,
    where: { and: [{ needsReview: { equals: true } }, { published: { equals: true } }] },
  });
  return result.totalDocs;
}
