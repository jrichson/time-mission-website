import Link from 'next/link';
import { redirect } from 'next/navigation';

import { canTriggerCmsDeploy, isOwner } from '../../collections/Users.js';
import { requireCmsUser } from '../../lib/cms-auth';
import {
  DEPLOY_COOLDOWN_MS,
  deployOutcome,
  deployRunOutcomes,
  pendingReviewCount,
  recentDeploys,
  triggerCmsDeploy,
} from '../../lib/cms-deploy-gate.js';
import { isVenueManager } from '../../lib/venue-scope.js';
import styles from '../home.module.css';
import deployStyles from './page.module.css';

export const dynamic = 'force-dynamic';

type PageProps = {
  searchParams: Promise<{
    status?: string;
    wait?: string;
  }>;
};

type DeployLogEntry = {
  createdAt: string;
  email?: string | null;
  id: number | string;
  liveCommits?: string | null;
  message?: string | null;
  requestedBy?: number | string | null;
  role?: string | null;
  status: string;
};

const COOLDOWN_MINUTES = Math.round(DEPLOY_COOLDOWN_MS / 60_000);

function formatTime(value: string) {
  return `${new Intl.DateTimeFormat('en-US', {
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    month: 'short',
    timeZone: 'America/New_York',
  }).format(new Date(value))} ET`;
}

type DeployStatusMessage = {
  body: string;
  title: string;
  tone: 'statusNoticeError' | 'statusNoticeSuccess' | 'statusNoticeWarning';
};

async function triggerDeployAction() {
  'use server';

  const { payload, user } = await requireCmsUser('/deploy');
  const result = await triggerCmsDeploy({
    reason: isVenueManager(user) ? 'venue-cms-deploy' : 'manual-cms-deploy',
    req: { payload, user },
  });
  const wait =
    result.status === 'cooldown' && 'retryAt' in result && typeof result.retryAt === 'string'
      ? `&wait=${Math.max(1, Math.ceil((new Date(result.retryAt).getTime() - Date.now()) / 60_000))}`
      : '';

  redirect(`/deploy?status=${encodeURIComponent(result.status)}${wait}`);
}

function statusCopy(status: string | undefined, wait?: string): DeployStatusMessage | null {
  const minutes = Number.parseInt(wait || '', 10);
  const messages: Record<string, DeployStatusMessage> = {
    cooldown: {
      body: `A deploy started less than ${COOLDOWN_MINUTES} minutes ago and is still building. It includes everything approved before it started. ${
        minutes > 0 ? `You can start another in about ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}.` : 'Try again in a few minutes.'
      }`,
      title: 'Deploy already running',
      tone: 'statusNoticeWarning',
    },
    'log-failed': {
      body: 'The CMS could not record this deploy in the deploy log, so it did not start. Try again in a moment.',
      title: 'Deploy not started',
      tone: 'statusNoticeError',
    },
    failed: {
      body: 'The CMS could not reach the deploy hook. Check the deploy service logs before trying again.',
      title: 'Deploy request failed',
      tone: 'statusNoticeError',
    },
    forbidden: {
      body: 'Your account does not have CMS Deploy Permission. Ask the CMS owner to grant deploy access.',
      title: 'Deploy blocked',
      tone: 'statusNoticeWarning',
    },
    not_configured: {
      body: 'The deploy trigger is not configured. Keep using the manual deploy path until the hook is connected.',
      title: 'Deploy not connected',
      tone: 'statusNoticeWarning',
    },
    'pending-review': {
      body: 'Venue hours changed by a venue manager are waiting for review. Approve or revert them on Review changes, then deploy.',
      title: 'Deploy waiting for review',
      tone: 'statusNoticeWarning',
    },
    'review-check-failed': {
      body: 'The CMS could not check for unreviewed changes, so it did not deploy. Try again in a moment.',
      title: 'Deploy not started',
      tone: 'statusNoticeError',
    },
    triggered: {
      body: 'The deploy runner is rebuilding both sites from the code that is already live, with the current CMS content. Each site updates only if its checks pass, usually within 15 minutes. Follow it under Recent deploys.',
      title: 'Deploy request sent',
      tone: 'statusNoticeSuccess',
    },
  };

  return status ? messages[status] || null : null;
}

export const metadata = {
  title: 'Deploy gate - Time Mission CMS',
  robots: {
    follow: false,
    index: false,
  },
};

export default async function DeployPage({ searchParams }: PageProps) {
  const { payload, user } = await requireCmsUser('/deploy');
  const params = await searchParams;
  const canDeploy = await canTriggerCmsDeploy({ req: { payload, user } });
  const owner = await isOwner({ req: { payload, user } });
  const venueManager = isVenueManager(user);
  const pendingReview = await pendingReviewCount({ payload }).catch(() => 0);
  const message = statusCopy(params.status, params.wait) || (pendingReview ? statusCopy('pending-review') : null);
  const [deploys, runs] = await Promise.all([
    recentDeploys({ payload }).catch(() => [] as DeployLogEntry[]) as Promise<DeployLogEntry[]>,
    deployRunOutcomes(),
  ]);
  // Venue managers see their own deploys by email and everyone else's as Time Mission.
  const startedBy = (entry: DeployLogEntry) => {
    if (!venueManager) return entry.email || 'Unknown';
    return String(entry.requestedBy) === String(user.id) ? 'You' : 'Time Mission';
  };
  const publicSiteOrigin = process.env.PAYLOAD_PUBLIC_SITE_ORIGIN?.trim().replace(/\/+$/, '') || 'https://www.timemission.com';

  return (
    <main className={styles.shell}>
      <nav className={styles.topbar} aria-label="CMS shortcuts">
        <Link className={styles.brandMark} href="/">
          <span>Time Mission</span>
          <strong>CMS</strong>
        </Link>
        <div className={styles.topbarActions}>
          <Link href="/">Back to Mission Control</Link>
        </div>
      </nav>

      <nav className={styles.breadcrumb} aria-label="Breadcrumb">
        <Link href="/">Mission Control</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">Deploy</span>
      </nav>

      {message ? (
        <section className={`${styles.statusNotice} ${styles[message.tone]}`} role="status" aria-live="polite">
          <div>
            <span>Deploy status</span>
            <strong>{message.title}</strong>
          </div>
          <p>{message.body}</p>
        </section>
      ) : null}

      <section className={styles.hero} aria-labelledby="deploy-title">
        <div className={styles.heroCopy}>
          <p className={styles.kicker}>Release control</p>
          <h1 id="deploy-title">Publish approved CMS changes deliberately</h1>
          <p className={styles.lede}>
            A deploy rebuilds both sites from the code that is already live, with the current CMS content. It publishes
            only approved changes and never ships new code. Each site updates only if its checks pass.
          </p>
          <div className={styles.actions}>
            <form action={triggerDeployAction}>
              <button className={styles.primaryAction} disabled={!canDeploy || pendingReview > 0} type="submit">
                Trigger site deploy
              </button>
            </form>
            {pendingReview > 0 ? (
              <Link className={styles.secondaryAction} href="/review">
                Review {pendingReview} {pendingReview === 1 ? 'change' : 'changes'}
              </Link>
            ) : null}
            <a className={styles.secondaryAction} href={publicSiteOrigin} rel="noreferrer" target="_blank">
              Open public site
            </a>
          </div>
        </div>

        <aside className={styles.publishPanel} aria-label="Deploy permission status">
          <p className={styles.panelLabel}>Deploy access</p>
          <ol className={styles.stepList}>
            <li>Published in CMS</li>
            <li>Deploy permission checked</li>
            <li>Remote deploy triggered</li>
            <li>Live after deploy</li>
          </ol>
          <p className={styles.panelNote}>
            {message?.body ||
              (canDeploy
                ? owner
                  ? 'You can trigger deploys from this account.'
                  : `You can trigger deploys from this account, one every ${COOLDOWN_MINUTES} minutes.`
                : 'Ask the CMS owner to grant deploy permission.')}
          </p>
        </aside>
      </section>

      <section className={styles.statGrid} aria-label="Deploy safeguards">
        <article className={styles.statCard}>
          <span>Current account</span>
          <strong>{canDeploy ? 'Ready' : 'Locked'}</strong>
          <p>{canDeploy ? 'This user can trigger the remote deploy runner.' : 'Owner approval is required before deploy.'}</p>
        </article>
        <article className={styles.statCard}>
          <span>Release state</span>
          <strong>Content only</strong>
          <p>Deploys rebuild the code already live. New code still goes out only through a full release.</p>
        </article>
        <article className={styles.statCard}>
          <span>Remote runner</span>
          <strong>Checked before upload</strong>
          <p>Both sites are built and tested first. A site that fails its checks keeps its current version.</p>
        </article>
        <article className={styles.statCard}>
          <span>Final check</span>
          <strong>Open the site</strong>
          <p>After the runner finishes, open the public site and confirm the published change is visible.</p>
        </article>
      </section>

      <section className={deployStyles.history} aria-labelledby="deploy-history-title">
        <p className={styles.panelLabel}>Deploy log</p>
        <h2 id="deploy-history-title">Recent deploys</h2>
        {deploys.length ? (
          <table className={deployStyles.table}>
            <thead>
              <tr>
                <th scope="col">Started</th>
                <th scope="col">By</th>
                <th scope="col">Outcome</th>
                <th scope="col">Released code rebuilt</th>
              </tr>
            </thead>
            <tbody>
              {deploys.map((entry) => {
                const run = runs.get(String(entry.id));
                const outcome = deployOutcome(entry, run);
                return (
                  <tr key={entry.id}>
                    <td>{formatTime(entry.createdAt)}</td>
                    <td>{startedBy(entry)}</td>
                    <td>
                      <span className={`${deployStyles.badge} ${deployStyles[outcome.tone]}`}>{outcome.label}</span>{' '}
                      <span className={deployStyles.meta}>
                        {outcome.detail}
                        {run?.url && !venueManager ? (
                          <>
                            {' '}
                            <a href={run.url} rel="noreferrer" target="_blank">
                              Open run
                            </a>
                          </>
                        ) : null}
                      </span>
                    </td>
                    <td className={deployStyles.meta}>{entry.liveCommits || 'Unknown'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : (
          <p className={deployStyles.meta}>No deploys have been started from the CMS yet.</p>
        )}
      </section>
    </main>
  );
}
