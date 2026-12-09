'use server';

import { redirect } from 'next/navigation';

import { requireCmsUser } from '../../lib/cms-auth';
import { notifyReviewDecision } from '../../lib/cms-notify.js';
import { isReviewCollection, isVenueRecordCollection, type ReviewCollection } from '../../lib/review-diff';
import { approveAndDeploy } from '../../lib/review-deploy';
import { canReview } from '../../lib/review-queue';

function formString(formData: FormData, key: string, maxLength = 128): string {
  const value = formData.get(key);
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : '';
}

function recordId(value: string): number | string | null {
  if (/^\d+$/.test(value)) return Number.parseInt(value, 10);
  return /^[a-zA-Z0-9_-]{1,128}$/.test(value) ? value : null;
}

async function reviewer(path: string) {
  const session = await requireCmsUser(path);
  if (!canReview(session.user)) redirect('/');
  return session;
}

function target(formData: FormData): { collection: ReviewCollection; id: number | string } {
  const collection = formString(formData, 'collection', 40);
  const id = recordId(formString(formData, 'id'));
  if (!isReviewCollection(collection) || id == null) redirect('/review?status=invalid');
  return { collection, id };
}

// Put a saved version back by saving its values as an ordinary edit, so field
// permissions still apply (fields an editor cannot change keep their current
// value). The result is a new version, and the review flag is cleared.
async function restoreSnapshot(
  payload: Awaited<ReturnType<typeof reviewer>>['payload'],
  user: Awaited<ReturnType<typeof reviewer>>['user'],
  collection: ReviewCollection,
  id: number | string,
  versionId: number | string,
) {
  const saved = await payload.findVersionByID({ collection, depth: 0, id: String(versionId), overrideAccess: false, user });
  if (String(saved.parent && typeof saved.parent === 'object' ? (saved.parent as { id: unknown }).id : saved.parent) !== String(id)) {
    throw new Error('That version belongs to another record.');
  }
  const { createdAt, id: _id, lastEditedBy, updatedAt, ...values } = saved.version as unknown as Record<string, unknown>;
  void createdAt;
  void _id;
  void lastEditedBy;
  void updatedAt;
  await payload.update({
    collection,
    data: { ...values, needsReview: false } as never,
    id,
    overrideAccess: false,
    user,
  });
}

type ReviewedDoc = { id: number | string; lastEditedBy?: unknown; published?: boolean | null };

// The record before a decision, so its venue manager can be told about it.
async function beforeDecision(
  payload: Awaited<ReturnType<typeof reviewer>>['payload'],
  collection: ReviewCollection,
  id: number | string,
): Promise<ReviewedDoc | null> {
  try {
    return (await payload.findByID({ collection, depth: 0, disableErrors: true, id, overrideAccess: true })) as ReviewedDoc | null;
  } catch {
    return null;
  }
}

async function attempt(operation: () => Promise<unknown>, failure: string) {
  try {
    await operation();
  } catch (error) {
    console.error('[review] action failed', error);
    redirect(failure);
  }
}

// Approve: clear the review flag. Announcements and blog posts can be
// published in the same step; location details keep their published state.
export async function approveChange(formData: FormData) {
  const { payload, user } = await reviewer('/review');
  const { collection, id } = target(formData);
  const publish = !isVenueRecordCollection(collection) && formData.get('publish') === 'on';
  const before = await beforeDecision(payload, collection, id);

  await attempt(
    () =>
      payload.update({
        collection,
        data: { needsReview: false, ...(publish ? { published: true } : {}) } as never,
        id,
        overrideAccess: false,
        user,
      }),
    '/review?status=approve-failed',
  );
  if (before) {
    await notifyReviewDecision(payload, {
      collection,
      decision: 'approved',
      doc: before,
      goesLive: publish || before.published === true,
    });
  }
  redirect('/review?status=approved');
}

// Revert: restore the last approved version. A record a venue manager created
// has no approved version, so reverting deletes it (it was never published).
export async function revertChange(formData: FormData) {
  const { payload, user } = await reviewer('/review');
  const { collection, id } = target(formData);
  const versionId = recordId(formString(formData, 'versionId'));
  const before = await beforeDecision(payload, collection, id);

  await attempt(async () => {
    if (versionId == null) {
      // Only an unpublished draft with no approved version is deleted.
      const doc = (await payload.findByID({ collection, depth: 0, id, overrideAccess: false, user })) as {
        published?: boolean | null;
      };
      if (isVenueRecordCollection(collection) || doc.published === true) throw new Error('No approved version to revert to.');
      await payload.delete({ collection, id, overrideAccess: false, user });
      return;
    }
    await restoreSnapshot(payload, user, collection, id, versionId);
  }, '/review?status=revert-failed');
  if (before) {
    await notifyReviewDecision(payload, { collection, decision: 'reverted', doc: before, removed: versionId == null });
  }
  redirect('/review?status=reverted');
}

// Roll a record back to any saved version from its history page.
export async function restoreFromHistory(formData: FormData) {
  const { collection, id } = target(formData);
  const historyPath = `/review/history/${collection}/${id}`;
  const { payload, user } = await reviewer(historyPath);
  const versionId = recordId(formString(formData, 'versionId'));
  if (versionId == null) redirect(`${historyPath}?status=invalid`);

  await attempt(async () => {
    await restoreSnapshot(payload, user, collection, id, versionId);
  }, `${historyPath}?status=restore-failed`);
  redirect(`${historyPath}?status=restored`);
}

// Approve, then start a site deploy. The deploy keeps its usual checks, so the
// status says whether it started or why it waits.
export async function approveAndDeployChange(formData: FormData) {
  const { payload, user } = await reviewer('/review');
  const { collection, id } = target(formData);
  const publish = !isVenueRecordCollection(collection) && formData.get('publish') === 'on';
  const before = await beforeDecision(payload, collection, id);
  const result = await approveAndDeploy({ collection, id, payload, publish, user });
  if (before && result.status !== 'approve-failed') {
    await notifyReviewDecision(payload, {
      collection,
      decision: 'approved',
      doc: before,
      goesLive: publish || before.published === true,
    });
  }
  const wait = result.retryAt
    ? `&wait=${Math.max(1, Math.ceil((new Date(result.retryAt).getTime() - Date.now()) / 60_000))}`
    : '';
  redirect(`/review?status=${result.status}${wait}`);
}
