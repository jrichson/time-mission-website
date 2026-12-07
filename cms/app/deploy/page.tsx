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
import { CmsTopbar, PageIntro } from '../../components/CmsChrome';
import { WaitingToGoLive } from '../../components/WaitingToGoLive';
import { changesWaitingToGoLive } from '../../lib/live-content';
import styles from './page.module.css';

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
  tone: 'noticeError' | 'noticeSuccess' | 'noticeWarning';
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
      tone: 'noticeWarning',
    },
    'log-failed': {
      body: 'The CMS could not record this deploy, so it did not start. Try again in a moment.',
      title: 'Deploy not started',
      tone: 'noticeError',
    },
    failed: {
      body: 'The CMS could not reach the deploy service. Try again in a few minutes, and tell Time Mission if it keeps failing.',
      title: 'Deploy did not start',
      tone: 'noticeError',
    },
    forbidden: {
      body: 'Your account cannot deploy. Ask the CMS owner to turn on deploy access for you.',
      title: 'You cannot deploy yet',
      tone: 'noticeWarning',
    },
    not_configured: {
      body: 'Deploying from the CMS is not set up yet. Ask Time Mission to publish your changes.',
      title: 'Deploy not set up',
      tone: 'noticeWarning',
    },
    'pending-review': {
      body: 'A venue manager changed something that is already on the website. Approve or revert it on Review, then deploy. The website keeps the current version until then.',
      title: 'Changes waiting for review',
      tone: 'noticeWarning',
    },
    'review-check-failed': {
      body: 'The CMS could not check for unreviewed changes, so it did not deploy. Try again in a moment.',
      title: 'Deploy not started',
      tone: 'noticeError',
    },
    triggered: {
      body: 'Both websites are rebuilding with the approved changes. This usually takes about 15 minutes. Follow it under Recent deploys.',
      title: 'Deploy request sent',
      tone: 'noticeSuccess',
    },
  };

  return status ? messages[status] || null : null;
}

export const metadata = {
  title: 'Deploy - Time Mission CMS',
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
  const [deploys, runs, waiting] = await Promise.all([
    recentDeploys({ payload }).catch(() => [] as DeployLogEntry[]) as Promise<DeployLogEntry[]>,
    deployRunOutcomes(),
    changesWaitingToGoLive(payload, user),
  ]);
  // Venue managers see their own deploys by email and everyone else's as Time Mission.
  const startedBy = (entry: DeployLogEntry) => {
    if (!venueManager) return entry.email || 'Unknown';
    return String(entry.requestedBy) === String(user.id) ? 'You' : 'Time Mission';
  };
  const publicSiteOrigin = process.env.PAYLOAD_PUBLIC_SITE_ORIGIN?.trim().replace(/\/+$/, '') || 'https://www.timemission.com';

  const note = !canDeploy
    ? 'Your account cannot deploy. Ask the CMS owner to turn on deploy access for you.'
    : owner
      ? null
      : `You can deploy once every ${COOLDOWN_MINUTES} minutes.`;

  return (
    <main className={styles.shell}>
      <CmsTopbar crumbs={[{ label: 'Deploy' }]} current="deploy" user={user} />
      <PageIntro title="Publish to the website">
        Deploy puts every approved change on timemission.com and timemission.eu. Changes not yet approved stay off.
      </PageIntro>

      <div className={styles.content}>
        {message ? (
          <section className={`${styles.notice} ${styles[message.tone]}`} role="status" aria-live="polite">
            <strong>{message.title}</strong>
            <p>{message.body}</p>
          </section>
        ) : null}

        <section className={styles.panel} aria-label="Deploy">
          <div className={styles.actions}>
            <form action={triggerDeployAction}>
              <button className={styles.primary} disabled={!canDeploy || pendingReview > 0} type="submit">
                Trigger site deploy
              </button>
            </form>
            {pendingReview > 0 ? (
              <Link className={styles.secondary} href="/review">
                Review {pendingReview} {pendingReview === 1 ? 'change' : 'changes'}
              </Link>
            ) : null}
            <a className={styles.secondary} href={publicSiteOrigin} rel="noreferrer" target="_blank">
              Open public site
            </a>
          </div>
          <p className={styles.note}>
            {note ? `${note} ` : ''}Each site is checked before it goes live. If a check fails, that site keeps its
            current version. When the deploy shows Live, open the site to confirm your change.
          </p>
        </section>

        <WaitingToGoLive changes={waiting} />

        <section className={styles.panel} aria-labelledby="deploy-history-title">
          <h2 id="deploy-history-title">Recent deploys</h2>
          {deploys.length ? (
            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th scope="col">Started</th>
                    <th scope="col">By</th>
                    <th scope="col">Outcome</th>
                    <th scope="col">Website version</th>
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
                          <span className={`${styles.badge} ${styles[outcome.tone]}`}>{outcome.label}</span>{' '}
                          <span className={styles.meta}>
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
                        <td className={styles.meta}>{entry.liveCommits || 'Unknown'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <p className={styles.meta}>No deploys have been started from the CMS yet.</p>
          )}
        </section>
      </div>
    </main>
  );
}
