import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { parse } from 'yaml';

import { CmsChangeNotices } from '../cms/collections/CmsChangeNotices.js';
import {
  CHANGE_NOTICE_COLLECTION,
  REVIEW_NOTICE_DEBOUNCE_MS,
  checkLiveNotices,
  notifyReviewDecision,
  notifyReviewNeeded,
  reviewRecipients,
} from '../cms/lib/cms-notify.js';
import { requestPasswordReset, resetPasswordRequestsForTests } from '../cms/lib/password-reset.ts';

// A tiny in-memory Payload: enough of find/findByID/create/update/sendEmail
// for the notification code, with the where operators it uses.
function matches(doc, where) {
  if (!where) return true;
  if (where.and) return where.and.every((part) => matches(doc, part));
  return Object.entries(where).every(([field, condition]) => {
    const value = doc[field];
    if ('equals' in condition) return String(value) === String(condition.equals);
    if ('in' in condition) return condition.in.includes(value);
    if ('exists' in condition) return condition.exists ? value != null : value == null;
    if ('less_than_equal' in condition) return value != null && value <= condition.less_than_equal;
    throw new Error(`unsupported where ${JSON.stringify(condition)}`);
  });
}

function fakePayload({ users = [], failEmail = false } = {}) {
  const tables = { users: users.map((user) => ({ ...user })), [CHANGE_NOTICE_COLLECTION]: [] };
  const emails = [];
  const payload = {
    config: { serverURL: 'https://cms.example.com' },
    emails,
    logger: { error: vi.fn(), info: vi.fn() },
    tables,
    async create({ collection, data }) {
      const row = { id: tables[collection].length + 1, updatedAt: new Date().toISOString(), ...data };
      tables[collection].push(row);
      return row;
    },
    async find({ collection, depth = 0, limit = 10, where }) {
      const all = tables[collection].filter((row) => matches(row, where));
      const docs = all.slice(0, limit).map((row) =>
        depth > 0 && row.user != null ? { ...row, user: tables.users.find((user) => user.id === row.user) ?? row.user } : row,
      );
      return { docs, totalDocs: all.length };
    },
    async findByID({ collection, id }) {
      return tables[collection].find((row) => String(row.id) === String(id)) ?? null;
    },
    async update({ collection, data, id }) {
      return Object.assign(tables[collection].find((row) => String(row.id) === String(id)), data);
    },
    async sendEmail(message) {
      if (failEmail) throw new Error('SMTP down');
      emails.push(message);
    },
  };
  return payload;
}

const owner = { id: 1, email: 'owner@example.com', role: 'admin' };
const editor = { id: 2, email: 'editor@example.com', role: 'editor' };
const manager = { id: 3, email: 'vm@example.com', role: 'venue_manager', venues: ['manassas'] };
const people = [owner, editor, manager];
const asUser = (user) => ({ ...user, collection: 'users' });

const originalRecipients = process.env.CMS_REVIEW_NOTIFY_EMAILS;
beforeEach(() => {
  delete process.env.CMS_REVIEW_NOTIFY_EMAILS;
});
afterEach(() => {
  if (originalRecipients === undefined) delete process.env.CMS_REVIEW_NOTIFY_EMAILS;
  else process.env.CMS_REVIEW_NOTIFY_EMAILS = originalRecipients;
  vi.useRealTimers();
});

describe('review recipients', () => {
  it('emails every admin and editor by default, minus the person who saved', async () => {
    const payload = fakePayload({ users: people });
    expect(await reviewRecipients(payload, { exclude: ['Owner@example.com'] })).toEqual(['editor@example.com']);
  });

  it('uses CMS_REVIEW_NOTIFY_EMAILS when it is set', async () => {
    process.env.CMS_REVIEW_NOTIFY_EMAILS = ' Ops@Example.com, ops@example.com ,owner@example.com';
    const payload = fakePayload({ users: people });
    expect(await reviewRecipients(payload)).toEqual(['ops@example.com', 'owner@example.com']);
  });
});

describe('"needs review" emails', () => {
  const hook = notifyReviewNeeded('location-details');
  const saved = { id: 7, locationSlug: 'manassas', needsReview: true };

  it('tells reviewers when a venue manager saves a change', async () => {
    const payload = fakePayload({ users: people });
    await hook({ doc: saved, req: { payload, user: asUser(manager) } });
    expect(payload.emails).toHaveLength(1);
    expect(payload.emails[0].to).toBe('owner@example.com, editor@example.com');
    expect(payload.emails[0].subject).toBe('Change to review: Manassas');
    expect(payload.emails[0].text).toContain('https://cms.example.com/review');
  });

  it('sends at most one email per record every 30 minutes', async () => {
    vi.useFakeTimers({ now: new Date('2026-12-02T15:00:00Z') });
    const payload = fakePayload({ users: people });
    const req = { payload, user: asUser(manager) };
    await hook({ doc: saved, req });
    vi.setSystemTime(new Date(Date.now() + 10 * 60_000));
    await hook({ doc: saved, req });
    expect(payload.emails).toHaveLength(1);
    vi.setSystemTime(new Date(Date.now() + REVIEW_NOTICE_DEBOUNCE_MS));
    await hook({ doc: saved, req });
    expect(payload.emails).toHaveLength(2);
    expect(payload.tables[CHANGE_NOTICE_COLLECTION]).toHaveLength(1);
  });

  it('says the live version stays up when an approved item was changed', async () => {
    const payload = fakePayload({ users: people });
    const liveBanner = notifyReviewNeeded('announcement-banners');
    await liveBanner({ doc: { ...saved, id: 9, published: true, title: 'Late night special' }, req: { payload, user: asUser(manager) } });
    await hook({ doc: { ...saved, id: 10, published: false }, req: { payload, user: asUser(manager) } });
    expect(payload.emails[0].text).toContain('The website keeps the current version until you approve the change.');
    expect(payload.emails[1].text).toContain('It stays off the website until you approve it.');
  });

  it('ignores saves by reviewers and records that need no review', async () => {
    const payload = fakePayload({ users: people });
    await hook({ doc: saved, req: { payload, user: asUser(editor) } });
    await hook({ doc: { ...saved, needsReview: false }, req: { payload, user: asUser(manager) } });
    expect(payload.emails).toHaveLength(0);
  });

  it('never blocks the save when email fails', async () => {
    const payload = fakePayload({ users: people, failEmail: true });
    await expect(hook({ doc: saved, req: { payload, user: asUser(manager) } })).resolves.toBe(saved);
    expect(payload.logger.error).toHaveBeenCalled();
  });
});

describe('approve and revert emails', () => {
  const banner = { id: 11, title: 'Late night special', lastEditedBy: manager.id, published: false };

  it('tells the venue manager it was approved and queues a "now live" email', async () => {
    const payload = fakePayload({ users: people });
    const now = new Date('2026-12-02T16:00:00Z');
    await notifyReviewDecision(payload, { collection: 'announcement-banners', decision: 'approved', doc: banner, goesLive: true, now });
    expect(payload.emails).toEqual([expect.objectContaining({ to: 'vm@example.com', subject: 'Approved: Late night special' })]);
    expect(payload.emails[0].text).toContain('We will email you when it is live.');
    expect(payload.emails[0].text).toContain('https://cms.example.com/announcements');
    expect(payload.tables[CHANGE_NOTICE_COLLECTION]).toEqual([
      expect.objectContaining({ approvedAt: now.toISOString(), docId: '11', kind: 'live', user: manager.id }),
    ]);
  });

  it('queues nothing when the approved change is not published', async () => {
    const payload = fakePayload({ users: people });
    await notifyReviewDecision(payload, { collection: 'blog-posts', decision: 'approved', doc: { ...banner, id: 5 } });
    expect(payload.emails[0].text).toContain('not published on the website yet');
    expect(payload.tables[CHANGE_NOTICE_COLLECTION]).toHaveLength(0);
  });

  it('tells the venue manager when a change is put back or a draft removed', async () => {
    const payload = fakePayload({ users: people });
    await notifyReviewDecision(payload, { collection: 'announcement-banners', decision: 'reverted', doc: banner });
    await notifyReviewDecision(payload, { collection: 'blog-posts', decision: 'reverted', doc: { ...banner, id: 5 }, removed: true });
    expect(payload.emails.map((email) => [email.to, email.subject])).toEqual([
      ['vm@example.com', 'Not approved: Late night special'],
      ['vm@example.com', 'Not approved: Late night special'],
    ]);
    expect(payload.emails[0].text).toContain('put back to the last approved version');
    expect(payload.emails[1].text).toContain('The draft was removed');
  });

  it('emails nobody when the change was made by an editor', async () => {
    const payload = fakePayload({ users: people });
    await notifyReviewDecision(payload, { collection: 'announcement-banners', decision: 'approved', doc: { ...banner, lastEditedBy: editor.id } });
    expect(payload.emails).toHaveLength(0);
  });
});

describe('"now live" emails', () => {
  async function approved(payload, approvedAt) {
    await notifyReviewDecision(payload, {
      collection: 'location-details',
      decision: 'approved',
      doc: { id: 7, locationSlug: 'manassas', lastEditedBy: manager.id, published: true },
      goesLive: true,
      now: new Date(approvedAt),
    });
    payload.emails.length = 0;
  }
  // Mirrors the SQL claim: only the first caller marks a notice.
  const claim = async (payload, id, now) => {
    const row = payload.tables[CHANGE_NOTICE_COLLECTION].find((notice) => notice.id === id);
    if (row.liveNotifiedAt) return false;
    row.liveNotifiedAt = now.toISOString();
    return true;
  };

  it('waits until both live sites were built after the approval', async () => {
    const payload = fakePayload({ users: people });
    await approved(payload, '2026-12-02T16:00:00Z');

    const before = await checkLiveNotices(payload, {
      claim,
      contentAsOf: async () => ({ eu: new Date('2026-12-02T15:00:00Z'), oldest: new Date('2026-12-02T15:00:00Z'), us: new Date('2026-12-02T17:00:00Z') }),
    });
    expect(before.sent).toBe(0);
    expect(payload.emails).toHaveLength(0);

    const unknown = await checkLiveNotices(payload, { claim, contentAsOf: async () => ({ eu: null, oldest: null, us: null }) });
    expect(unknown.sent).toBe(0);

    const after = await checkLiveNotices(payload, {
      claim,
      contentAsOf: async () => ({ eu: new Date('2026-12-02T16:05:00Z'), oldest: new Date('2026-12-02T16:05:00Z'), us: new Date('2026-12-02T16:10:00Z') }),
    });
    expect(after.sent).toBe(1);
    expect(payload.emails).toEqual([
      expect.objectContaining({ to: 'vm@example.com', subject: 'Live on the website: Manassas' }),
    ]);
  });

  it('sends each "now live" email once, even when checks overlap', async () => {
    const payload = fakePayload({ users: people });
    await approved(payload, '2026-12-02T16:00:00Z');
    const live = async () => ({ eu: new Date('2026-12-02T17:00:00Z'), oldest: new Date('2026-12-02T17:00:00Z'), us: new Date('2026-12-02T17:00:00Z') });
    const results = await Promise.all([
      checkLiveNotices(payload, { claim, contentAsOf: live }),
      checkLiveNotices(payload, { claim, contentAsOf: live }),
    ]);
    await checkLiveNotices(payload, { claim, contentAsOf: live });
    expect(results.reduce((total, result) => total + result.sent, 0)).toBe(1);
    expect(payload.emails).toHaveLength(1);
  });

  it('exposes the check as an unauthenticated, throttled POST endpoint and nothing else', async () => {
    expect(CmsChangeNotices.endpoints).toEqual([expect.objectContaining({ method: 'post', path: '/check' })]);
    for (const operation of ['read', 'create', 'update', 'delete']) expect(CmsChangeNotices.access[operation]()).toBe(false);
    expect(CmsChangeNotices.admin.hidden).toBe(true);
  });
});

describe('forgot password', () => {
  beforeEach(() => resetPasswordRequestsForTests());

  it('asks Payload for a reset whether or not the address has an account', async () => {
    const forgotPassword = vi.fn(async ({ data }) => (data.email === 'vm@example.com' ? 'token' : null));
    const payload = { forgotPassword, logger: { error: vi.fn() } };
    expect(await requestPasswordReset(payload, ' VM@example.com ')).toBe(true);
    expect(await requestPasswordReset(payload, 'nobody@example.com')).toBe(true);
    expect(forgotPassword.mock.calls.map(([args]) => args.data.email)).toEqual(['vm@example.com', 'nobody@example.com']);
  });

  it('hides errors and limits each address to one request every two minutes', async () => {
    const forgotPassword = vi.fn(async () => {
      throw new Error('No user found');
    });
    const payload = { forgotPassword, logger: { error: vi.fn() } };
    const start = Date.parse('2026-12-02T15:00:00Z');
    expect(await requestPasswordReset(payload, 'vm@example.com', start)).toBe(true);
    expect(await requestPasswordReset(payload, 'vm@example.com', start + 60_000)).toBe(false);
    expect(await requestPasswordReset(payload, 'vm@example.com', start + 3 * 60_000)).toBe(true);
    expect(await requestPasswordReset(payload, 'not-an-email', start)).toBe(false);
    expect(forgotPassword).toHaveBeenCalledTimes(2);
  });

  it('shows the same message for every address and links from sign in', () => {
    const action = readFileSync('cms/app/forgot/actions.ts', 'utf8');
    expect(action).toContain("redirect('/forgot?sent=1')");
    expect(action).not.toMatch(/if \(await requestPasswordReset/);
    expect(readFileSync('cms/app/forgot/page.tsx', 'utf8')).toContain('If that email has a CMS account');
    expect(readFileSync('cms/app/login/page.tsx', 'utf8')).toContain('href="/forgot"');
  });
});

describe('deploys ask the CMS to send "now live" emails', () => {
  it('runs a final workflow job after the site deploys that cannot fail the run', () => {
    const workflow = parse(readFileSync('.github/workflows/cms-wrangler-deploy.yml', 'utf8'));
    const job = workflow.jobs['notify-cms'];
    expect(job.needs).toEqual(['deploy-us', 'deploy-eu']);
    expect(job.if).toContain('always()');
    const run = job.steps.map((step) => step.run).join('\n');
    expect(run).toContain('-X POST "$CMS_URL/api/cms-change-notices/check" ||');
    expect(job.env.CMS_URL).toBe('https://time-mission-website-production.up.railway.app');
  });

  it('is called at the end of a release without failing it', () => {
    const release = readFileSync('scripts/release.mjs', 'utf8');
    expect(release).toContain("new URL('/api/cms-change-notices/check', CMS_PRODUCTION.origin)");
    expect(release).toMatch(/async function notifyCmsLiveChanges\(\) \{\n  try \{/);
    expect(release.indexOf('await notifyCmsLiveChanges()')).toBeLessThan(release.indexOf('if (failure) fail(failure);'));
  });
});
