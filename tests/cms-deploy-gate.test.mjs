import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';

import {
  DEPLOY_COOLDOWN_MS,
  deployOutcome,
  markCmsDeployNeeded,
  runOutcomesById,
  triggerCmsDeploy,
  triggerSystemDeploy,
} from '../cms/lib/cms-deploy-gate.js';
import { CmsDeploys } from '../cms/collections/CmsDeploys.js';

const originalHook = process.env.CLOUDFLARE_PAGES_DEPLOY_HOOK_URL;
const originalProvider = process.env.CMS_DEPLOY_PROVIDER;
const originalGithubToken = process.env.GITHUB_ACTIONS_DEPLOY_TOKEN;
const originalGithubRepo = process.env.GITHUB_ACTIONS_DEPLOY_REPO;
const originalGithubWorkflow = process.env.GITHUB_ACTIONS_DEPLOY_WORKFLOW_ID;
const originalGithubRef = process.env.GITHUB_ACTIONS_DEPLOY_REF;
const originalOwnerEmail = process.env.CMS_OWNER_EMAIL;

// A fake Payload with an in-memory deploy log. Users: the first user is
// `firstUserId` (the bootstrap owner when CMS_OWNER_EMAIL is unset).
function reqFor(user, { deploys = [], pendingReview = 0, failLogWrite = false } = {}) {
  const { firstUserId = 999, ...userFields } = user;
  const log = deploys.map((entry, index) => ({ id: index + 1, ...entry }));

  return {
    log,
    payload: {
      count: async () => ({ totalDocs: pendingReview }),
      create: async ({ collection, data }) => {
        expect(collection).toBe('cms-deploys');
        if (failLogWrite) throw new Error('database unavailable');
        const entry = { id: log.length + 1, createdAt: new Date().toISOString(), ...data };
        log.push(entry);
        return entry;
      },
      find: async ({ collection, where }) => {
        if (collection !== 'cms-deploys') return { docs: [{ id: firstUserId }] };
        const since = where?.and?.[1]?.createdAt?.greater_than;
        const docs = log
          .filter((entry) => !where || (entry.status === 'triggered' && entry.createdAt > since))
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        return { docs };
      },
      update: async ({ id, data }) => Object.assign(log.find((entry) => entry.id === id), data),
      logger: {
        error: vi.fn(),
        info: vi.fn(),
      },
    },
    user: {
      collection: 'users',
      id: 1,
      email: 'admin@example.com',
      ...userFields,
    },
  };
}

const LIVE_COMMIT = '1d55514ef1f1bf224b1ff7f111adddd58d56f4ee';

// fetch for the GitHub dispatch plus both live sites' site-profile.json.
function githubFetch(status = 204) {
  return vi.fn(async (url) => {
    if (String(url).includes('/data/site-profile.json')) {
      return { ok: true, status: 200, json: async () => ({ commit: LIVE_COMMIT }) };
    }
    return { ok: status < 300, status };
  });
}

function useGithubActions() {
  process.env.CMS_DEPLOY_PROVIDER = 'github_actions';
  process.env.GITHUB_ACTIONS_DEPLOY_TOKEN = 'github-token';
  process.env.GITHUB_ACTIONS_DEPLOY_REPO = 'jrichson/time-mission-website';
  process.env.GITHUB_ACTIONS_DEPLOY_WORKFLOW_ID = 'cms-wrangler-deploy.yml';
  process.env.GITHUB_ACTIONS_DEPLOY_REF = 'codex/timemission-us-deployment';
}

function dispatchCalls(fetchSpy) {
  return fetchSpy.mock.calls.filter(([url]) => String(url).endsWith('/dispatches'));
}

const venueManager = { id: 7, email: 'vm@example.com', role: 'venue_manager', venues: ['manassas'], canDeploy: true };

beforeEach(() => {
  process.env.CMS_OWNER_EMAIL = 'owner@example.com';
});

afterEach(() => {
  vi.restoreAllMocks();
  restoreEnv('CLOUDFLARE_PAGES_DEPLOY_HOOK_URL', originalHook);
  restoreEnv('CMS_DEPLOY_PROVIDER', originalProvider);
  restoreEnv('GITHUB_ACTIONS_DEPLOY_TOKEN', originalGithubToken);
  restoreEnv('GITHUB_ACTIONS_DEPLOY_REPO', originalGithubRepo);
  restoreEnv('GITHUB_ACTIONS_DEPLOY_WORKFLOW_ID', originalGithubWorkflow);
  restoreEnv('GITHUB_ACTIONS_DEPLOY_REF', originalGithubRef);
  restoreEnv('CMS_OWNER_EMAIL', originalOwnerEmail);
});

function restoreEnv(name, value) {
  if (value == null) {
    delete process.env[name];
  } else {
    process.env[name] = value;
  }
}

describe('CMS deploy gate', () => {
  it('marks published CMS content as deploy-needed without calling the deploy hook', () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    const req = reqFor({ role: 'editor' });

    const doc = { id: 4, published: true };
    expect(markCmsDeployNeeded({
      action: 'change',
      collection: 'landings',
      doc,
      previousDoc: { published: false },
      req,
    })).toBe(doc);
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(req.payload.logger.info).toHaveBeenCalledWith(
      '[cms-deploy] landings change is approved; it goes live at the next deploy.',
    );
  });

  it('preserves saved draft and deleted document responses', () => {
    const req = reqFor({ role: 'editor' });
    const doc = { id: 4, published: false };
    for (const action of ['change', 'delete']) {
      expect(markCmsDeployNeeded({ action, collection: 'blog-posts', doc, previousDoc: doc, req })).toBe(doc);
    }
    expect(req.payload.logger.info).not.toHaveBeenCalled();
  });

  it('keeps deploy permission separate from editor and admin roles', async () => {
    process.env.CLOUDFLARE_PAGES_DEPLOY_HOOK_URL = 'https://deploy.example/hook';
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);

    await expect(triggerCmsDeploy({ req: reqFor({ role: 'editor', canDeploy: true }) }))
      .resolves.toMatchObject({ ok: false, status: 'forbidden' });
    await expect(triggerCmsDeploy({ req: reqFor({ role: 'admin', canDeploy: false }) }))
      .resolves.toMatchObject({ ok: false, status: 'forbidden' });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('triggers the deploy hook only for an admin with deploy permission', async () => {
    process.env.CLOUDFLARE_PAGES_DEPLOY_HOOK_URL = 'https://deploy.example/hook';
    const fetchSpy = vi.fn().mockResolvedValue({ ok: true, status: 200 });
    vi.stubGlobal('fetch', fetchSpy);

    await expect(triggerCmsDeploy({ req: reqFor({ role: 'admin', canDeploy: true }) }))
      .resolves.toMatchObject({ ok: true, status: 'triggered', statusCode: 200 });
    expect(fetchSpy).toHaveBeenCalledWith('https://deploy.example/hook', expect.objectContaining({ method: 'POST' }));
  });

  it('allows the bootstrap owner to trigger deploys when CMS_OWNER_EMAIL is unset', async () => {
    delete process.env.CMS_OWNER_EMAIL;
    process.env.CLOUDFLARE_PAGES_DEPLOY_HOOK_URL = 'https://deploy.example/hook';
    const fetchSpy = vi.fn().mockResolvedValue({ ok: true, status: 200 });
    vi.stubGlobal('fetch', fetchSpy);

    await expect(triggerCmsDeploy({ req: reqFor({ firstUserId: 1, role: 'editor', canDeploy: false }) }))
      .resolves.toMatchObject({ ok: true, status: 'triggered', statusCode: 200 });
    expect(fetchSpy).toHaveBeenCalledWith('https://deploy.example/hook', expect.objectContaining({ method: 'POST' }));
  });

  it('can trigger the Wrangler deploy GitHub Action for an admin with deploy permission', async () => {
    useGithubActions();
    const fetchSpy = githubFetch();
    vi.stubGlobal('fetch', fetchSpy);

    const req = reqFor({ role: 'admin', canDeploy: true });
    await expect(triggerCmsDeploy({ reason: 'cms-hours-update', req }))
      .resolves.toMatchObject({ ok: true, provider: 'github_actions', status: 'triggered', statusCode: 204, deployId: 1 });
    expect(fetchSpy).toHaveBeenCalledWith(
      'https://api.github.com/repos/jrichson/time-mission-website/actions/workflows/cms-wrangler-deploy.yml/dispatches',
      expect.objectContaining({
        body: JSON.stringify({
          ref: 'codex/timemission-us-deployment',
          inputs: {
            reason: 'cms-hours-update #1',
            target: 'both',
          },
        }),
        headers: expect.objectContaining({
          Authorization: 'Bearer github-token',
        }),
        method: 'POST',
      }),
    );
    const workflow = parse(readFileSync(new URL('../.github/workflows/cms-wrangler-deploy.yml', import.meta.url), 'utf8'));
    const declaredInputs = workflow.on.workflow_dispatch.inputs;
    const dispatchedInputs = JSON.parse(dispatchCalls(fetchSpy)[0][1].body).inputs;
    expect(Object.keys(dispatchedInputs).filter((name) => !(name in declaredInputs))).toEqual([]);
    expect(declaredInputs.target.options).toContain(dispatchedInputs.target);
  });

  it('records who deployed and which released commits were live', async () => {
    useGithubActions();
    vi.stubGlobal('fetch', githubFetch());
    const req = reqFor({ role: 'admin', canDeploy: true, email: 'Admin@Example.com' });

    await triggerCmsDeploy({ req });
    expect(req.log).toEqual([
      expect.objectContaining({
        email: 'Admin@Example.com',
        liveCommits: 'us 1d55514 · eu 1d55514',
        message: 'Deploy workflow triggered.',
        requestedBy: 1,
        role: 'admin',
        status: 'triggered',
        target: 'both',
      }),
    ]);
  });

  it('records a deploy the runner refused', async () => {
    useGithubActions();
    vi.stubGlobal('fetch', githubFetch(422));
    const req = reqFor({ role: 'admin', canDeploy: true });

    await expect(triggerCmsDeploy({ req })).resolves.toMatchObject({ ok: false, status: 'failed' });
    expect(req.log[0]).toMatchObject({ status: 'failed', message: 'GitHub Actions returned 422.' });
  });

  it('does not deploy when the deploy cannot be recorded', async () => {
    useGithubActions();
    const fetchSpy = githubFetch();
    vi.stubGlobal('fetch', fetchSpy);

    await expect(triggerCmsDeploy({ req: reqFor({ role: 'admin', canDeploy: true }, { failLogWrite: true }) }))
      .resolves.toMatchObject({ ok: false, status: 'log-failed' });
    expect(dispatchCalls(fetchSpy)).toEqual([]);
  });

  it('waits while venue changes need review', async () => {
    useGithubActions();
    const fetchSpy = githubFetch();
    vi.stubGlobal('fetch', fetchSpy);

    await expect(triggerCmsDeploy({ req: reqFor(venueManager, { pendingReview: 2 }) }))
      .resolves.toMatchObject({ ok: false, status: 'pending-review' });
    expect(dispatchCalls(fetchSpy)).toEqual([]);
  });

  it('lets a venue manager with deploy permission deploy both sites', async () => {
    useGithubActions();
    const fetchSpy = githubFetch();
    vi.stubGlobal('fetch', fetchSpy);
    const req = reqFor(venueManager);

    await expect(triggerCmsDeploy({ reason: 'venue-cms-deploy', req }))
      .resolves.toMatchObject({ ok: true, status: 'triggered' });
    expect(JSON.parse(dispatchCalls(fetchSpy)[0][1].body).inputs).toEqual({ reason: 'venue-cms-deploy #1', target: 'both' });
    expect(req.log[0]).toMatchObject({ email: 'vm@example.com', role: 'venue_manager', requestedBy: 7 });
  });

  it('refuses venue managers without the permission or without venues', async () => {
    useGithubActions();
    const fetchSpy = githubFetch();
    vi.stubGlobal('fetch', fetchSpy);

    await expect(triggerCmsDeploy({ req: reqFor({ ...venueManager, canDeploy: false }) }))
      .resolves.toMatchObject({ ok: false, status: 'forbidden' });
    await expect(triggerCmsDeploy({ req: reqFor({ ...venueManager, venues: [] }) }))
      .resolves.toMatchObject({ ok: false, status: 'forbidden' });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('keeps venue managers off the Cloudflare hook, which builds unreleased code', async () => {
    delete process.env.CMS_DEPLOY_PROVIDER;
    delete process.env.GITHUB_ACTIONS_DEPLOY_TOKEN;
    process.env.CLOUDFLARE_PAGES_DEPLOY_HOOK_URL = 'https://deploy.example/hook';
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);

    await expect(triggerCmsDeploy({ req: reqFor(venueManager) }))
      .resolves.toMatchObject({ ok: false, status: 'not_configured' });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('makes everyone but the owner wait between deploys', async () => {
    useGithubActions();
    const fetchSpy = githubFetch();
    vi.stubGlobal('fetch', fetchSpy);
    const now = Date.now();
    const minutesAgo = (minutes) => new Date(now - minutes * 60_000).toISOString();

    const recent = { deploys: [{ status: 'triggered', createdAt: minutesAgo(4) }] };
    const result = await triggerCmsDeploy({ req: reqFor(venueManager, recent), now });
    expect(result).toMatchObject({ ok: false, status: 'cooldown' });
    expect(new Date(result.retryAt).getTime()).toBe(now - 4 * 60_000 + DEPLOY_COOLDOWN_MS);
    await expect(triggerCmsDeploy({ req: reqFor({ role: 'admin', canDeploy: true }, recent), now }))
      .resolves.toMatchObject({ status: 'cooldown' });
    expect(dispatchCalls(fetchSpy)).toEqual([]);

    // A refused request does not start the wait, and the wait ends.
    const refused = { deploys: [{ status: 'failed', createdAt: minutesAgo(1) }] };
    await expect(triggerCmsDeploy({ req: reqFor(venueManager, refused), now })).resolves.toMatchObject({ status: 'triggered' });
    const old = { deploys: [{ status: 'triggered', createdAt: minutesAgo(11) }] };
    await expect(triggerCmsDeploy({ req: reqFor(venueManager, old), now })).resolves.toMatchObject({ status: 'triggered' });

    // The owner is never made to wait.
    await expect(triggerCmsDeploy({ req: reqFor({ role: 'admin', email: 'owner@example.com' }, recent), now }))
      .resolves.toMatchObject({ status: 'triggered' });
  });

  it('fails closed when the deploy hook is not configured', async () => {
    delete process.env.CLOUDFLARE_PAGES_DEPLOY_HOOK_URL;
    delete process.env.GITHUB_ACTIONS_DEPLOY_TOKEN;
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);

    await expect(triggerCmsDeploy({ req: reqFor({ role: 'admin', canDeploy: true }) }))
      .resolves.toMatchObject({ ok: false, status: 'not_configured' });
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

describe('deploys the CMS starts itself', () => {
  it('logs the deploy under the sync and rebuilds the released commits', async () => {
    useGithubActions();
    const fetchSpy = githubFetch();
    vi.stubGlobal('fetch', fetchSpy);
    const { payload, log } = reqFor({ role: 'admin' });

    await expect(triggerSystemDeploy({ actor: 'Yext hours sync', reason: 'yext-hours-sync', req: { payload } }))
      .resolves.toMatchObject({ ok: true, status: 'triggered' });
    expect(JSON.parse(dispatchCalls(fetchSpy)[0][1].body).inputs).toEqual({ reason: 'yext-hours-sync #1', target: 'both' });
    expect(log[0]).toMatchObject({ email: 'Yext hours sync', liveCommits: 'us 1d55514 · eu 1d55514', role: 'system', status: 'triggered' });
    expect(log[0].requestedBy).toBeUndefined();
  });

  it('waits for review and never uses the Cloudflare hook', async () => {
    useGithubActions();
    const fetchSpy = githubFetch();
    vi.stubGlobal('fetch', fetchSpy);
    const pending = reqFor({ role: 'admin' }, { pendingReview: 1 });
    await expect(triggerSystemDeploy({ actor: 'Yext hours sync', req: { payload: pending.payload } }))
      .resolves.toMatchObject({ ok: false, status: 'pending-review' });

    process.env.CMS_DEPLOY_PROVIDER = 'cloudflare_hook';
    process.env.CLOUDFLARE_PAGES_DEPLOY_HOOK_URL = 'https://api.cloudflare.com/hook';
    const hook = reqFor({ role: 'admin' });
    await expect(triggerSystemDeploy({ actor: 'Yext hours sync', req: { payload: hook.payload } }))
      .resolves.toMatchObject({ ok: false, status: 'not_configured' });
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(hook.log).toEqual([]);
  });
});

describe('deploy log', () => {
  it('cannot be written or changed by anyone through the API', async () => {
    for (const operation of ['create', 'update', 'delete']) {
      expect(CmsDeploys.access[operation]({ req: reqFor({ role: 'admin', canDeploy: true }) }), operation).toBe(false);
    }
    await expect(CmsDeploys.access.read({ req: reqFor({ role: 'editor' }) })).resolves.toBe(true);
    await expect(CmsDeploys.access.read({ req: reqFor(venueManager) })).resolves.toBe(false);
  });

  it('matches each GitHub run to its log entry by the id in the run name', () => {
    const runs = runOutcomesById([
      { display_title: 'CMS deploy both (venue-cms-deploy #12)', status: 'completed', conclusion: 'success', html_url: 'https://github.com/run/3' },
      { display_title: 'CMS deploy both (manual-cms-deploy #11)', status: 'in_progress', conclusion: null },
      { display_title: 'CMS deploy both (manual-cms-deploy #12)', status: 'completed', conclusion: 'failure' },
      { display_title: 'CMS Wrangler Deploy' },
    ]);
    expect([...runs.keys()]).toEqual(['12', '11']);
    expect(runs.get('12')).toEqual({ conclusion: 'success', status: 'completed', url: 'https://github.com/run/3' });
  });

  it('describes each outcome', () => {
    const now = Date.parse('2026-12-01T12:00:00Z');
    const triggered = { status: 'triggered', createdAt: '2026-12-01T11:55:00Z' };
    expect(deployOutcome({ status: 'failed', message: 'GitHub Actions returned 422.' }).label).toBe('Not started');
    expect(deployOutcome(triggered, undefined, now)).toMatchObject({ label: 'Sent', tone: 'pending' });
    expect(deployOutcome({ ...triggered, createdAt: '2026-12-01T09:00:00Z' }, undefined, now)).toMatchObject({
      label: 'Sent',
      tone: 'muted',
    });
    expect(deployOutcome(triggered, { status: 'in_progress' }).label).toBe('Building');
    expect(deployOutcome(triggered, { status: 'completed', conclusion: 'success' }).label).toBe('Live');
    expect(deployOutcome(triggered, { status: 'completed', conclusion: 'failure' })).toMatchObject({
      label: 'Failed',
      detail: expect.stringContaining('kept its previous version'),
    });
  });
});

describe('CMS deploy workflow', () => {
  const workflow = parse(readFileSync(new URL('../.github/workflows/cms-wrangler-deploy.yml', import.meta.url), 'utf8'));

  it('names each run with the reason, so the CMS can find its outcome', () => {
    expect(workflow['run-name']).toContain('inputs.reason');
  });

  for (const [job, origin] of [['deploy-us', 'https://www.timemission.com'], ['deploy-eu', 'https://www.timemission.eu']]) {
    it(`${job} rebuilds the commit live on ${origin} and re-checks it before upload`, () => {
      const steps = workflow.jobs[job].steps;
      const names = steps.map((step) => step.name);
      const live = steps.find((step) => step.id === 'live');
      expect(live.env.LIVE_ORIGIN).toBe(origin);
      expect(workflow.jobs[job].env.TM_RELEASE_COMMIT).toBeUndefined();

      const checkout = steps.find((step) => String(step.uses).startsWith('actions/checkout'));
      expect(checkout.with.ref).toBe('${{ steps.live.outputs.commit }}');
      expect(names.indexOf(live.name)).toBeLessThan(names.indexOf(checkout.name));

      const profile = job.slice('deploy-'.length);
      const build = names.findIndex((name, index) => steps[index].run === `node scripts/deploy-pages-profile.mjs ${profile} --build --no-deploy`);
      const guard = names.indexOf('Stop if a release went live during the build');
      const upload = names.findIndex((name, index) => steps[index].run === `node scripts/deploy-pages-profile.mjs ${profile}`);
      expect(build).toBeGreaterThan(-1);
      expect(guard).toBeGreaterThan(build);
      expect(upload).toBeGreaterThan(guard);
      expect(steps[guard].env).toMatchObject({ LIVE_ORIGIN: origin, BUILT_COMMIT: '${{ steps.live.outputs.commit }}' });
    });
  }

  it('never pastes the free-text reason into a shell script', () => {
    for (const job of Object.values(workflow.jobs)) {
      for (const step of job.steps) {
        expect(String(step.run || '')).not.toContain('inputs.reason');
      }
    }
  });
});
