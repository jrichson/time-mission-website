import { CMS_DEPLOY_COLLECTION } from '../collections/CmsDeploys.js';
import { canTriggerCmsDeploy, isOwner } from '../collections/Users.js';
import { localFactsShown } from './site-settings.js';
import { isVenueManager } from './venue-scope.js';

const CLOUDFLARE_DEPLOY_HOOK_TIMEOUT_MS = 15_000;
const GITHUB_ACTIONS_TIMEOUT_MS = 15_000;
const DEFAULT_GITHUB_DEPLOY_REPO = 'jrichson/time-mission-website';
const DEFAULT_GITHUB_DEPLOY_WORKFLOW_ID = 'cms-wrangler-deploy.yml';
// The workflow file is read from this branch. The sites are rebuilt from the
// commit each one already serves, never from this branch's tip.
const DEFAULT_GITHUB_DEPLOY_REF = 'codex/timemission-us-deployment';
const LIVE_COMMIT_TIMEOUT_MS = 10_000;
const GITHUB_RUNS_TIMEOUT_MS = 8_000;

// One deploy rebuilds both regional sites, so every venue's approved changes
// reach the site that shows them.
export const DEPLOY_TARGET = 'both';
// Anyone but the owner waits this long after a deploy starts before starting
// another, so repeated clicks do not queue builds.
export const DEPLOY_COOLDOWN_MS = 10 * 60_000;

// Public origins of the live sites. Each serves /data/site-profile.json with
// the commit it was released from.
export const LIVE_SITES = {
  us: 'https://www.timemission.com',
  eu: 'https://www.timemission.eu',
};

function logger(req) {
  return req?.payload?.logger || console;
}

function cleanString(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function deployProvider() {
  const configured = cleanString(process.env.CMS_DEPLOY_PROVIDER).toLowerCase();
  if (configured === 'github_actions' || configured === 'cloudflare_hook') return configured;
  return cleanString(process.env.GITHUB_ACTIONS_DEPLOY_TOKEN) ? 'github_actions' : 'cloudflare_hook';
}

function deployHookURL() {
  const value = process.env.CLOUDFLARE_PAGES_DEPLOY_HOOK_URL;
  if (!value) {
    return null;
  }

  let url;
  try {
    url = new URL(value);
  } catch {
    return null;
  }

  if (url.protocol !== 'https:' || url.username || url.password) {
    return null;
  }

  return url.toString();
}

function githubActionsConfig() {
  const token = cleanString(process.env.GITHUB_ACTIONS_DEPLOY_TOKEN);
  const repo = cleanString(process.env.GITHUB_ACTIONS_DEPLOY_REPO) || DEFAULT_GITHUB_DEPLOY_REPO;
  const workflowId = cleanString(process.env.GITHUB_ACTIONS_DEPLOY_WORKFLOW_ID) || DEFAULT_GITHUB_DEPLOY_WORKFLOW_ID;
  const ref = cleanString(process.env.GITHUB_ACTIONS_DEPLOY_REF) || DEFAULT_GITHUB_DEPLOY_REF;

  if (!token) return null;
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo)) return null;
  if (!/^(?:\d+|[A-Za-z0-9_.-]+\.ya?ml)$/.test(workflowId)) return null;
  if (!/^[A-Za-z0-9_./-]+$/.test(ref) || ref.includes('..')) return null;

  return { ref, repo, token, workflowId };
}

async function triggerCloudflareDeployHook({ reason, req }) {
  const url = deployHookURL();
  if (!url) {
    return {
      ok: false,
      status: 'not_configured',
      message: 'CLOUDFLARE_PAGES_DEPLOY_HOOK_URL is missing or invalid.',
    };
  }

  try {
    const res = await fetch(url, {
      method: 'POST',
      signal: AbortSignal.timeout(CLOUDFLARE_DEPLOY_HOOK_TIMEOUT_MS),
    });

    logger(req).info?.(`[cms-deploy] Cloudflare Pages hook: ${reason} ${res.status}`);
    return {
      ok: res.ok,
      provider: 'cloudflare_hook',
      status: res.ok ? 'triggered' : 'failed',
      statusCode: res.status,
      message: res.ok ? 'Deploy triggered.' : `Deploy hook returned ${res.status}.`,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    logger(req).error?.(`[cms-deploy] Cloudflare Pages hook failed: ${message}`);
    return {
      ok: false,
      provider: 'cloudflare_hook',
      status: 'failed',
      message,
    };
  }
}

async function triggerGithubActionsDeploy({ reason, req }) {
  const config = githubActionsConfig();
  if (!config) {
    return {
      ok: false,
      provider: 'github_actions',
      status: 'not_configured',
      message: 'GitHub Actions deploy trigger is missing or invalid.',
    };
  }

  const url = `https://api.github.com/repos/${config.repo}/actions/workflows/${encodeURIComponent(config.workflowId)}/dispatches`;
  const body = {
    ref: config.ref,
    inputs: {
      reason: cleanString(reason) || 'manual-cms-deploy',
      target: DEPLOY_TARGET,
    },
  };

  try {
    const res = await fetch(url, {
      body: JSON.stringify(body),
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${config.token}`,
        'Content-Type': 'application/json',
        'X-GitHub-Api-Version': '2022-11-28',
      },
      method: 'POST',
      signal: AbortSignal.timeout(GITHUB_ACTIONS_TIMEOUT_MS),
    });

    logger(req).info?.(`[cms-deploy] GitHub Actions workflow_dispatch: ${config.repo}/${config.workflowId}@${config.ref} ${res.status}`);
    return {
      ok: res.status === 204,
      provider: 'github_actions',
      status: res.status === 204 ? 'triggered' : 'failed',
      statusCode: res.status,
      message: res.status === 204 ? 'Deploy workflow triggered.' : `GitHub Actions returned ${res.status}.`,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    logger(req).error?.(`[cms-deploy] GitHub Actions workflow_dispatch failed: ${message}`);
    return {
      ok: false,
      provider: 'github_actions',
      status: 'failed',
      message,
    };
  }
}

export function publishedContentChanged({ doc, previousDoc }) {
  return Boolean(doc?.published || previousDoc?.published);
}

export function publishedContentDeleted({ doc }) {
  return Boolean(doc?.published);
}

export function markCmsDeployNeeded({ action, collection, doc, previousDoc, req }) {
  const needsDeploy =
    action === 'delete'
      ? publishedContentDeleted({ doc })
      : publishedContentChanged({ doc, previousDoc });

  if (needsDeploy) {
    logger(req).info?.(`[cms-deploy] ${collection} ${action} is approved; it goes live at the next deploy.`);
  }

  // Payload collection hooks must return the document, not the deploy-needed flag.
  return doc;
}

// Collections where a venue manager's edit to an approved (published) record
// waits for review. Their live version stays up, but a deploy would publish the
// edit, so deploys wait until it is approved or reverted. Unapproved drafts
// with changes do not block: a deploy leaves them off the website.
export const REVIEW_BLOCKING_COLLECTIONS = [
  'location-details',
  'local-facts',
  'local-group-pages',
  'announcement-banners',
  'blog-posts',
];

export async function pendingReviewCount(req) {
  if (typeof req?.payload?.count !== 'function') return 0;

  // Hidden local facts never reach the website, so their edits don't hold up deploys.
  const showFacts = await localFactsShown(req.payload);
  const collections = REVIEW_BLOCKING_COLLECTIONS.filter((collection) => showFacts || collection !== 'local-facts');
  const counts = await Promise.all(
    collections.map((collection) =>
      req.payload.count({
        collection,
        overrideAccess: true,
        where: { and: [{ needsReview: { equals: true } }, { published: { equals: true } }] },
      }),
    ),
  );
  return counts.reduce((total, result) => total + (result?.totalDocs ?? 0), 0);
}

// "us 1d55514 · eu 1d55514": the released commit each live site serves now.
// The deploy rebuilds those commits; this is recorded in the deploy log.
export async function liveCommitsSummary() {
  const parts = await Promise.all(
    Object.entries(LIVE_SITES).map(async ([profile, origin]) => {
      try {
        const res = await fetch(`${origin}/data/site-profile.json?ts=${Date.now()}`, {
          signal: AbortSignal.timeout(LIVE_COMMIT_TIMEOUT_MS),
        });
        const commit = res.ok ? cleanString((await res.json())?.commit) : '';
        return `${profile} ${/^[0-9a-f]{40}$/.test(commit) ? commit.slice(0, 7) : 'unknown'}`;
      } catch {
        return `${profile} unknown`;
      }
    }),
  );
  return parts.join(' · ');
}

// The newest deploy that reached the deploy runner since `since`, or null.
export async function lastTriggeredDeploy(req, since) {
  const result = await req.payload.find({
    collection: CMS_DEPLOY_COLLECTION,
    depth: 0,
    limit: 1,
    overrideAccess: true,
    sort: '-createdAt',
    where: {
      and: [{ status: { equals: 'triggered' } }, { createdAt: { greater_than: new Date(since).toISOString() } }],
    },
  });
  return result?.docs?.[0] || null;
}

export async function recentDeploys(req, limit = 8) {
  const result = await req.payload.find({
    collection: CMS_DEPLOY_COLLECTION,
    depth: 0,
    limit,
    overrideAccess: true,
    sort: '-createdAt',
  });
  return result?.docs || [];
}

function deployRole(user, owner) {
  if (owner) return 'owner';
  return cleanString(user?.role) || 'unknown';
}

export function deployReason(reason, id) {
  return `${cleanString(reason) || 'manual-cms-deploy'} #${id}`;
}

export async function triggerCmsDeploy({ reason = 'manual-cms-deploy', req, now = Date.now() }) {
  if (!(await canTriggerCmsDeploy({ req }))) {
    return {
      ok: false,
      status: 'forbidden',
      message: 'Your CMS account does not have deploy permission.',
    };
  }

  let pending;
  try {
    pending = await pendingReviewCount(req);
  } catch (err) {
    logger(req).error?.(`[cms-deploy] review check failed: ${err instanceof Error ? err.message : String(err)}`);
    return { ok: false, status: 'review-check-failed', message: 'Could not check for unreviewed changes.' };
  }
  if (pending > 0) {
    return {
      ok: false,
      status: 'pending-review',
      message: `${pending} approved ${pending === 1 ? 'item has' : 'items have'} unreviewed changes.`,
    };
  }

  const provider = deployProvider();
  // A Cloudflare Pages hook builds the branch tip, which can include merged but
  // unreleased code. Only the GitHub Actions deploy rebuilds the released commit,
  // so venue managers can deploy only through it.
  if (provider !== 'github_actions' && isVenueManager(req.user)) {
    return {
      ok: false,
      status: 'not_configured',
      message: 'Venue deploys need the GitHub Actions deploy runner.',
    };
  }

  const owner = await isOwner({ req });
  if (!owner) {
    let recent;
    try {
      recent = await lastTriggeredDeploy(req, now - DEPLOY_COOLDOWN_MS);
    } catch (err) {
      logger(req).error?.(`[cms-deploy] deploy log check failed: ${err instanceof Error ? err.message : String(err)}`);
      return { ok: false, status: 'log-failed', message: 'Could not check the deploy log.' };
    }
    if (recent) {
      const retryAt = new Date(new Date(recent.createdAt).getTime() + DEPLOY_COOLDOWN_MS);
      return {
        ok: false,
        status: 'cooldown',
        retryAt: retryAt.toISOString(),
        message: `A deploy started at ${recent.createdAt}. Try again after ${retryAt.toISOString()}.`,
      };
    }
  }

  return logAndDispatchDeploy({
    entryData: {
      email: cleanString(req.user.email) || `user ${req.user.id}`,
      liveCommits: provider === 'github_actions' ? await liveCommitsSummary() : 'branch build (Cloudflare hook)',
      requestedBy: req.user.id,
      role: deployRole(req.user, owner),
    },
    provider,
    reason,
    req,
  });
}

// Records the deploy in the log, starts it, and records whether it started.
async function logAndDispatchDeploy({ entryData, provider, reason, req }) {
  let entry;
  try {
    entry = await req.payload.create({
      collection: CMS_DEPLOY_COLLECTION,
      data: { ...entryData, status: 'requested', target: DEPLOY_TARGET },
      depth: 0,
      overrideAccess: true,
    });
  } catch (err) {
    logger(req).error?.(`[cms-deploy] deploy log write failed: ${err instanceof Error ? err.message : String(err)}`);
    return { ok: false, status: 'log-failed', message: 'Could not record the deploy, so it did not start.' };
  }

  const dispatchReason = deployReason(reason, entry.id);
  const result = provider === 'github_actions'
    ? await triggerGithubActionsDeploy({ reason: dispatchReason, req })
    : await triggerCloudflareDeployHook({ reason: dispatchReason, req });

  try {
    await req.payload.update({
      collection: CMS_DEPLOY_COLLECTION,
      data: { message: result.message, status: result.status },
      depth: 0,
      id: entry.id,
      overrideAccess: true,
    });
  } catch (err) {
    logger(req).error?.(`[cms-deploy] deploy log update failed: ${err instanceof Error ? err.message : String(err)}`);
  }

  return { ...result, deployId: entry.id };
}

// A deploy the CMS starts on its own, such as after the Yext hours sync. It
// follows the same rules as a person's deploy: nothing waits for review, and
// only the GitHub Actions runner, which rebuilds the released commit, is used.
export async function triggerSystemDeploy({ actor, reason, req }) {
  let pending;
  try {
    pending = await pendingReviewCount(req);
  } catch (err) {
    logger(req).error?.(`[cms-deploy] review check failed: ${err instanceof Error ? err.message : String(err)}`);
    return { ok: false, status: 'review-check-failed', message: 'Could not check for unreviewed changes.' };
  }
  if (pending > 0) {
    return {
      ok: false,
      status: 'pending-review',
      message: `${pending} approved ${pending === 1 ? 'item has' : 'items have'} unreviewed changes, so the site was not deployed.`,
    };
  }

  const provider = deployProvider();
  if (provider !== 'github_actions') {
    return { ok: false, status: 'not_configured', message: 'Automatic deploys need the GitHub Actions deploy runner.' };
  }

  return logAndDispatchDeploy({
    entryData: { email: actor, liveCommits: await liveCommitsSummary(), role: 'system' },
    provider,
    reason,
    req,
  });
}

// Outcome of each logged deploy's GitHub Actions run, keyed by deploy log id.
// The run name carries "#<id>" (see run-name in cms-wrangler-deploy.yml).
// Returns an empty map when runs cannot be read; the page then shows the
// request status only.
export async function deployRunOutcomes(perPage = 30) {
  const config = githubActionsConfig();
  if (!config || deployProvider() !== 'github_actions') return new Map();

  try {
    const url = `https://api.github.com/repos/${config.repo}/actions/workflows/${encodeURIComponent(config.workflowId)}/runs?event=workflow_dispatch&per_page=${perPage}`;
    const res = await fetch(url, {
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${config.token}`,
        'X-GitHub-Api-Version': '2022-11-28',
      },
      signal: AbortSignal.timeout(GITHUB_RUNS_TIMEOUT_MS),
    });
    if (!res.ok) return new Map();
    const body = await res.json();
    return runOutcomesById(body?.workflow_runs);
  } catch {
    return new Map();
  }
}

export function runOutcomesById(runs) {
  const outcomes = new Map();
  for (const run of Array.isArray(runs) ? runs : []) {
    const match = /#(\d+)\)?\s*$/.exec(cleanString(run?.display_title));
    if (!match || outcomes.has(match[1])) continue;
    outcomes.set(match[1], {
      conclusion: run.conclusion || null,
      status: run.status || null,
      url: typeof run.html_url === 'string' ? run.html_url : null,
    });
  }
  return outcomes;
}

// What a person should read for one deploy log entry.
export function deployOutcome(entry, run, now = Date.now()) {
  if (entry?.status !== 'triggered') {
    return { label: 'Not started', tone: 'muted', detail: 'The deploy did not start. Try again, or ask Time Mission if it keeps failing.' };
  }
  if (!run) {
    const age = now - new Date(entry.createdAt).getTime();
    return age > 60 * 60_000
      ? { label: 'Sent', tone: 'muted', detail: 'The deploy started. Its result is no longer listed.' }
      : { label: 'Sent', tone: 'pending', detail: 'Waiting to start.' };
  }
  if (run.status !== 'completed') return { label: 'Building', tone: 'pending', detail: 'Building and checking both sites.' };
  if (run.conclusion === 'success') return { label: 'Live', tone: 'success', detail: 'Both sites passed their checks and were updated.' };
  if (run.conclusion === 'cancelled') return { label: 'Cancelled', tone: 'muted', detail: 'The run was cancelled.' };
  return {
    label: 'Failed',
    tone: 'error',
    detail: 'A site that failed its checks kept its previous version.',
  };
}
