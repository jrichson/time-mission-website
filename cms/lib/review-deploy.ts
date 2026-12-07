// "Approve and deploy" on the review page: approve one change, then start a
// site deploy with the same account. The deploy keeps every normal check
// (deploy permission, other changes waiting for review, the 10-minute wait),
// so the approval can succeed while the deploy does not start.
import type { Payload } from 'payload';

import { triggerCmsDeploy } from './cms-deploy-gate.js';
import { isVenueRecordCollection, type ReviewCollection } from './review-diff';

type CmsUser = { collection?: string; email?: string | null; id: number | string; role?: string | null };

export type ApproveAndDeployStatus =
  | 'approve-failed'
  | 'approved-deployed'
  | 'approved-deploy-cooldown'
  | 'approved-deploy-failed'
  | 'approved-deploy-forbidden'
  | 'approved-deploy-waits-review';

export type ApproveAndDeployResult = { retryAt?: string; status: ApproveAndDeployStatus };

type TriggerDeploy = (args: {
  reason: string;
  req: { payload: Payload; user: CmsUser };
}) => Promise<{ retryAt?: string; status: string }>;

export const APPROVE_AND_DEPLOY_REASON = 'review-approve-deploy';

export async function approveAndDeploy({
  collection,
  id,
  payload,
  publish,
  trigger = triggerCmsDeploy as unknown as TriggerDeploy,
  user,
}: {
  collection: ReviewCollection;
  id: number | string;
  payload: Payload;
  publish: boolean;
  trigger?: TriggerDeploy;
  user: CmsUser;
}): Promise<ApproveAndDeployResult> {
  try {
    await payload.update({
      collection,
      data: { needsReview: false, ...(publish && !isVenueRecordCollection(collection) ? { published: true } : {}) } as never,
      id,
      overrideAccess: false,
      user: user as never,
    });
  } catch (error) {
    payload.logger?.error?.(
      `[review] approve failed: ${error instanceof Error ? error.message : String(error)}`,
    );
    return { status: 'approve-failed' };
  }

  const result = await trigger({ reason: APPROVE_AND_DEPLOY_REASON, req: { payload, user } });
  switch (result.status) {
    case 'triggered':
      return { status: 'approved-deployed' };
    case 'pending-review':
      return { status: 'approved-deploy-waits-review' };
    case 'cooldown':
      return { retryAt: result.retryAt, status: 'approved-deploy-cooldown' };
    case 'forbidden':
    case 'not_configured':
      return { status: 'approved-deploy-forbidden' };
    default:
      return { status: 'approved-deploy-failed' };
  }
}
