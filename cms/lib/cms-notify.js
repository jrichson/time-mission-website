// Email notices for the venue-manager review flow:
// - reviewers hear when a venue manager saves a change that needs review;
// - the venue manager hears when it is approved or put back;
// - the venue manager hears again once the approved change is on both live sites.
// Sending never blocks a save or a review: failures are logged and ignored.
import { groupPageLabel } from './local-group-pages.js';
import { localFactsShown } from './site-settings.js';
import { isVenueManager } from './venue-scope.js';

export const CHANGE_NOTICE_COLLECTION = 'cms-change-notices';
export const REVIEW_NOTICE_DEBOUNCE_MS = 30 * 60_000;
export const LIVE_CHECK_LIMIT = 50;

const REVIEW_LABELS = {
  'announcement-banners': 'announcement',
  'blog-posts': 'blog post',
  'local-facts': 'local facts',
  'local-group-pages': 'group page',
  'location-details': 'venue hours and details',
};

function log(payload) {
  return payload?.logger ?? console;
}

function normalizeEmail(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

function escapeHTML(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function idOf(value) {
  if (value && typeof value === 'object') return value.id ?? null;
  return value ?? null;
}

export function cmsServerURL(payload) {
  const url = payload?.config?.serverURL || process.env.PAYLOAD_SERVER_URL || '';
  return url.replace(/\/+$/, '');
}

function venueName(slug) {
  if (typeof slug !== 'string' || !slug) return '';
  return slug
    .split('-')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export function noticeTitle(collection, doc) {
  if (collection === 'location-details') return venueName(doc?.locationSlug) || doc?.title || 'A venue';
  if (collection === 'local-facts') return `${venueName(doc?.locationSlug) || 'A venue'} local facts`;
  if (collection === 'local-group-pages') return `${venueName(doc?.locationSlug) || 'A venue'} ${groupPageLabel(doc?.page).toLowerCase()} page`;
  return (typeof doc?.title === 'string' && doc.title.trim()) || 'Untitled';
}

// Where the venue manager sees the item in the CMS.
export function cmsPathFor(collection, docId) {
  if (collection === 'location-details') return '/locations/bulk';
  if (collection === 'local-facts') return '/locations/facts';
  if (collection === 'local-group-pages') return '/locations/groups';
  if (collection === 'announcement-banners') return '/announcements';
  if (collection === 'blog-posts') return `/blog/${encodeURIComponent(String(docId))}`;
  return '/';
}

function emailBody(lines, link) {
  const text = [...lines, '', link.url, '', 'Time Mission CMS'].join('\n');
  const html = `<!doctype html>
<html>
  <body style="font-family: Arial, sans-serif; line-height: 1.5; color: #111111;">
    ${lines.map((line) => `<p>${escapeHTML(line)}</p>`).join('\n    ')}
    <p><a href="${escapeHTML(link.url)}">${escapeHTML(link.label)}</a></p>
    <p style="color: #666666;">Time Mission CMS</p>
  </body>
</html>`;
  return { html, text };
}

export async function sendCmsEmail(payload, { html, subject, text, to }) {
  const recipients = (Array.isArray(to) ? to : [to]).map(normalizeEmail).filter(Boolean);
  if (!recipients.length || typeof payload?.sendEmail !== 'function') return false;
  try {
    await payload.sendEmail({ html, subject, text, to: recipients.join(', ') });
    return true;
  } catch (error) {
    log(payload).error?.(`[cms-notify] email "${subject}" failed: ${error instanceof Error ? error.message : String(error)}`);
    return false;
  }
}

// CMS_REVIEW_NOTIFY_EMAILS (comma separated) wins; otherwise every admin and editor.
export async function reviewRecipients(payload, { exclude = [], req } = {}) {
  const skip = new Set(exclude.map(normalizeEmail));
  const configured = String(process.env.CMS_REVIEW_NOTIFY_EMAILS || '')
    .split(',')
    .map(normalizeEmail)
    .filter(Boolean);

  let emails = configured;
  if (!emails.length) {
    const result = await payload.find({
      collection: 'users',
      depth: 0,
      limit: 100,
      overrideAccess: true,
      pagination: false,
      req,
      where: { role: { in: ['admin', 'editor'] } },
    });
    emails = (result.docs || []).map((user) => normalizeEmail(user.email)).filter(Boolean);
  }
  return [...new Set(emails)].filter((email) => !skip.has(email));
}

async function findNotice(payload, where, req) {
  const result = await payload.find({
    collection: CHANGE_NOTICE_COLLECTION,
    depth: 0,
    limit: 1,
    overrideAccess: true,
    req,
    sort: '-updatedAt',
    where,
  });
  return result.docs?.[0] ?? null;
}

// afterChange hook: a venue manager's save left the record waiting for review.
export function notifyReviewNeeded(collection) {
  return async function emailReviewers({ doc, req }) {
    const user = req?.user;
    if (!isVenueManager(user) || doc?.needsReview !== true || doc?.id == null) return doc;
    const payload = req.payload;

    try {
      const now = new Date();
      const docId = String(doc.id);
      const existing = await findNotice(
        payload,
        {
          and: [
            { kind: { equals: 'review' } },
            { targetCollection: { equals: collection } },
            { docId: { equals: docId } },
          ],
        },
        req,
      );
      const lastSent = existing?.sentAt ? new Date(existing.sentAt).getTime() : 0;
      if (lastSent && now.getTime() - lastSent < REVIEW_NOTICE_DEBOUNCE_MS) return doc;

      const title = noticeTitle(collection, doc);
      const data = { docId, kind: 'review', sentAt: now.toISOString(), targetCollection: collection, title, user: user.id };
      if (existing) {
        await payload.update({ collection: CHANGE_NOTICE_COLLECTION, data, id: existing.id, overrideAccess: true, req });
      } else {
        await payload.create({ collection: CHANGE_NOTICE_COLLECTION, data, overrideAccess: true, req });
      }

      const to = await reviewRecipients(payload, { exclude: [user.email], req });
      const label = REVIEW_LABELS[collection] || 'content';
      const { html, text } = emailBody(
        [
          `${user.email} changed the ${label} for ${title}.`,
          doc.published === true
            ? 'The website keeps the current version until you approve the change. Deploys wait until you review it.'
            : 'It stays off the website until you approve it.',
        ],
        { label: 'Review the change', url: `${cmsServerURL(payload)}/review` },
      );
      await sendCmsEmail(payload, { html, subject: `Change to review: ${title}`, text, to });
    } catch (error) {
      log(payload).error?.(
        `[cms-notify] review notice for ${collection} ${doc.id} failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
    return doc;
  };
}

// The venue manager who made the change, if a venue manager made it.
export async function changeAuthor(payload, doc) {
  const authorId = idOf(doc?.lastEditedBy);
  if (authorId == null) return null;
  try {
    const author = await payload.findByID({ collection: 'users', depth: 0, disableErrors: true, id: authorId, overrideAccess: true });
    return author && isVenueManager({ ...author, collection: 'users' }) && normalizeEmail(author.email) ? author : null;
  } catch {
    return null;
  }
}

// Called by /review after an approve or revert succeeds. `doc` is the record
// as it was before the decision (so lastEditedBy is still the venue manager).
export async function notifyReviewDecision(
  payload,
  { collection, decision, doc, goesLive = false, now = new Date(), removed = false },
) {
  try {
    const author = await changeAuthor(payload, doc);
    if (!author) return false;
    const title = noticeTitle(collection, doc);
    const label = REVIEW_LABELS[collection] || 'content';
    const link = { label: 'Open it in the CMS', url: `${cmsServerURL(payload)}${cmsPathFor(collection, doc.id)}` };

    if (decision === 'approved') {
      // Hidden local facts are approved but never go on the website, so no "live" email.
      const factsHidden = collection === 'local-facts' && !(await localFactsShown(payload));
      if (factsHidden) goesLive = false;
      if (goesLive) {
        await payload.create({
          collection: CHANGE_NOTICE_COLLECTION,
          data: {
            approvedAt: now.toISOString(),
            docId: String(doc.id),
            kind: 'live',
            targetCollection: collection,
            title,
            user: author.id,
          },
          overrideAccess: true,
        });
      }
      const { html, text } = emailBody(
        [
          `Time Mission approved your change to the ${label} for ${title}.`,
          goesLive
            ? 'It goes on the website at the next deploy. We will email you when it is live.'
            : factsHidden
              ? 'Local facts are hidden on the website until Time Mission turns them on.'
              : 'It is approved but not published on the website yet.',
        ],
        link,
      );
      return sendCmsEmail(payload, { html, subject: `Approved: ${title}`, text, to: author.email });
    }

    const { html, text } = emailBody(
      [
        `Time Mission did not approve your change to the ${label} for ${title}.`,
        removed
          ? 'The draft was removed, so the website is unchanged. Contact Time Mission if you have questions.'
          : 'It was put back to the last approved version, so the website is unchanged. Contact Time Mission if you have questions.',
      ],
      link,
    );
    return sendCmsEmail(payload, { html, subject: `Not approved: ${title}`, text, to: author.email });
  } catch (error) {
    log(payload).error?.(
      `[cms-notify] ${decision} notice for ${collection} ${doc?.id} failed: ${error instanceof Error ? error.message : String(error)}`,
    );
    return false;
  }
}

// Mark a live notice as sent only if nobody else has. Returns true for the
// caller that won, so two checks running at once send one email.
async function claimLiveNotice(payload, id, now) {
  const drizzle = payload?.db?.drizzle;
  if (drizzle?.execute) {
    const { sql } = await import('@payloadcms/db-postgres');
    const result = await drizzle.execute(
      sql`UPDATE "cms_change_notices" SET "live_notified_at" = ${now.toISOString()}, "updated_at" = ${now.toISOString()}
          WHERE "id" = ${id} AND "live_notified_at" IS NULL RETURNING "id"`,
    );
    return (result?.rows ?? result ?? []).length > 0;
  }
  const current = await payload.findByID({ collection: CHANGE_NOTICE_COLLECTION, depth: 0, id, overrideAccess: true });
  if (current?.liveNotifiedAt) return false;
  await payload.update({
    collection: CHANGE_NOTICE_COLLECTION,
    data: { liveNotifiedAt: now.toISOString() },
    id,
    overrideAccess: true,
  });
  return true;
}

async function defaultContentAsOf() {
  const { liveContentAsOf } = await import('./live-content');
  return liveContentAsOf();
}

// Email venue managers whose approved changes are now on both live sites.
export async function checkLiveNotices(
  payload,
  { claim = claimLiveNotice, contentAsOf = defaultContentAsOf, limit = LIVE_CHECK_LIMIT, now = new Date() } = {},
) {
  const { oldest } = await contentAsOf();
  if (!oldest) return { live: null, remaining: 0, sent: 0 };

  const result = await payload.find({
    collection: CHANGE_NOTICE_COLLECTION,
    depth: 1,
    limit,
    overrideAccess: true,
    sort: 'approvedAt',
    where: {
      and: [
        { kind: { equals: 'live' } },
        { liveNotifiedAt: { exists: false } },
        { approvedAt: { less_than_equal: oldest.toISOString() } },
      ],
    },
  });

  let sent = 0;
  for (const notice of result.docs || []) {
    if (!(await claim(payload, notice.id, now))) continue;
    const user = notice.user && typeof notice.user === 'object' ? notice.user : null;
    if (!user?.email) continue;
    const { html, text } = emailBody(
      [`Your approved change to ${notice.title} is now on the website.`],
      { label: 'Open it in the CMS', url: `${cmsServerURL(payload)}${cmsPathFor(notice.targetCollection, notice.docId)}` },
    );
    if (await sendCmsEmail(payload, { html, subject: `Live on the website: ${notice.title}`, text, to: user.email })) sent += 1;
  }
  return { live: oldest.toISOString(), remaining: Math.max(0, (result.totalDocs ?? 0) - (result.docs?.length ?? 0)), sent };
}
