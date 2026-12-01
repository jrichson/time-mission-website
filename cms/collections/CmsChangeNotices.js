import { CHANGE_NOTICE_COLLECTION, checkLiveNotices } from '../lib/cms-notify.js';
import { USER_COLLECTION } from './Users.js';

// Bookkeeping for review emails: when reviewers were last told about a record
// (kind "review") and which approved changes still owe their venue manager a
// "now live" email (kind "live"). Only the CMS reads or writes these.
const never = () => false;

export const LIVE_CHECK_MIN_INTERVAL_MS = 15_000;
let lastLiveCheck = 0;

// POST /api/cms-change-notices/check. Deploys call this when they finish.
// It needs no secret: it only compares saved approvals with what the public
// sites say they were built from, and each email is sent once.
async function checkLiveHandler(req) {
  const now = Date.now();
  if (now - lastLiveCheck < LIVE_CHECK_MIN_INTERVAL_MS) {
    return Response.json({ skipped: true }, { status: 202 });
  }
  lastLiveCheck = now;
  try {
    return Response.json(await checkLiveNotices(req.payload));
  } catch (error) {
    req.payload.logger?.error?.(
      `[cms-notify] live check failed: ${error instanceof Error ? error.message : String(error)}`,
    );
    return Response.json({ error: 'Live check failed.' }, { status: 500 });
  }
}

export const CmsChangeNotices = {
  slug: CHANGE_NOTICE_COLLECTION,
  labels: {
    singular: 'Change notice',
    plural: 'Change notices',
  },
  admin: {
    hidden: true,
    useAsTitle: 'title',
  },
  access: {
    read: never,
    create: never,
    update: never,
    delete: never,
  },
  endpoints: [
    {
      path: '/check',
      method: 'post',
      handler: checkLiveHandler,
    },
  ],
  fields: [
    { name: 'kind', type: 'text', required: true, index: true },
    { name: 'targetCollection', type: 'text', required: true },
    { name: 'docId', type: 'text', required: true, index: true },
    { name: 'title', type: 'text' },
    { name: 'user', type: 'relationship', relationTo: USER_COLLECTION },
    { name: 'sentAt', type: 'date' },
    { name: 'approvedAt', type: 'date', index: true },
    { name: 'liveNotifiedAt', type: 'date' },
  ],
};
