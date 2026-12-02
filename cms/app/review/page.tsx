import Link from 'next/link';
import { redirect } from 'next/navigation';

import { CmsTopbar, PageIntro } from '../../components/CmsChrome';
import { HOURS_COPY_FORMATS } from '../../lib/hours-copy-check';
import { canTriggerCmsDeploy } from '../../collections/Users.js';
import { requireCmsUser } from '../../lib/cms-auth';
import { localFactsShown } from '../../lib/site-settings.js';
import { REVIEW_COLLECTION_LABELS, isVenueRecordCollection, type FieldChange } from '../../lib/review-diff';
import { canReview, loadPendingChanges, loadRecentChanges, type PendingChange } from '../../lib/review-queue';
import workspaceStyles from '../blog/blog.module.css';
import { approveAndDeployChange, approveChange, revertChange } from './actions';
import styles from './page.module.css';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Review venue changes - Time Mission CMS',
  robots: { follow: false, index: false },
};

type PageProps = {
  searchParams: Promise<{ status?: string; wait?: string }>;
};

const statusMessages: Record<string, { error?: boolean; text: string }> = {
  approved: { text: 'Change approved. It goes live with the next deploy if it is published.' },
  'approve-failed': { error: true, text: 'The CMS could not approve that change. Open it and check its fields.' },
  invalid: { error: true, text: 'That change could not be found.' },
  reverted: { text: 'Change reverted to the last approved version.' },
  'revert-failed': { error: true, text: 'The CMS could not revert that change.' },
  'approved-deployed': {
    text: 'Change approved and deploy started. Both websites update in about 15 minutes. Follow it on Deploy.',
  },
  'approved-deploy-waits-review': {
    text: 'Change approved. The deploy did not start because other venue hours still need review. Review them, then deploy.',
  },
  'approved-deploy-forbidden': {
    error: true,
    text: 'Change approved, but your account cannot deploy. Ask the CMS owner to deploy it.',
  },
  'approved-deploy-failed': {
    error: true,
    text: 'Change approved, but the deploy did not start. Try again from Deploy.',
  },
};

function statusMessage(status?: string, wait?: string): { error?: boolean; text: string } | null {
  if (status === 'approved-deploy-cooldown') {
    const minutes = Number.parseInt(wait || '', 10);
    return {
      text: `Change approved. A deploy started a few minutes ago, before this approval, so it does not include this change. ${
        minutes > 0 ? `Deploy again in about ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}.` : 'Deploy again in a few minutes.'
      }`,
    };
  }
  return status ? statusMessages[status] || null : null;
}

function formatTime(value?: string): string {
  if (!value) return '';
  const date = new Date(value);
  return Number.isFinite(date.getTime())
    ? date.toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/New_York' })
    : '';
}

function DiffTable({ changes }: { changes: FieldChange[] }) {
  if (!changes.length) return <p className={styles.meta}>No visible field changes since the last approval.</p>;

  return (
    <table className={styles.diff}>
      <thead>
        <tr>
          <th scope="col">Field</th>
          <th scope="col">Before</th>
          <th scope="col">After</th>
        </tr>
      </thead>
      <tbody>
        {changes.map((change) => (
          <tr key={change.label}>
            <th scope="row">{change.label}</th>
            <td className={change.before ? styles.before : styles.empty}>{change.before || 'empty'}</td>
            <td className={change.after ? styles.after : styles.empty}>{change.after || 'empty'}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function PendingCard({ canDeploy, change, factsShown }: { canDeploy: boolean; change: PendingChange; factsShown: boolean }) {
  const isNew = change.baselineVersionId == null;
  const isLive = change.doc.published === true;
  // An unapproved announcement or blog post can be approved and published in one step.
  const canPublish = !isVenueRecordCollection(change.collection) && !isLive;

  return (
    <article className={styles.card}>
      <header className={styles.cardHeader}>
        <div>
          <span className={styles.eyebrow}>
            {REVIEW_COLLECTION_LABELS[change.collection]}
            {isNew ? ' · new' : ''}
            {isLive ? ' · live version stays up until you approve' : ''}
          </span>
          <h2>{change.title}</h2>
        </div>
        <p className={styles.meta}>
          Changed by {change.editors.join(', ')} · {formatTime(change.updatedAt)}
        </p>
      </header>

      <DiffTable changes={change.changes} />

      <section className={styles.pages} aria-label="Pages this change affects">
        <strong>Pages this affects</strong>
        {change.affected.urls.length ? (
          <ul>
            {change.affected.urls.map((url) => (
              <li key={url}>
                <a href={url} rel="noreferrer" target="_blank">
                  {url.replace(/^https:\/\/(www\.)?/, '')}
                </a>
              </li>
            ))}
          </ul>
        ) : null}
        {change.affected.note ? <span className={styles.meta}>{change.affected.note}</span> : null}
      </section>

      {change.collection === 'local-facts' && !factsShown ? (
        <p className={styles.notice} role="note">
          Local facts are hidden on the website until an admin turns them on, so approving this doesn&apos;t change any page yet.
        </p>
      ) : null}
      {change.englishOnly.length && change.collection === 'local-facts' ? (
        <p className={styles.notice} role="note">
          No translation typed yet: {change.englishOnly.join(', ')}. Time Mission translates these before the next release.
        </p>
      ) : change.englishOnly.length ? (
        <p className={styles.notice} role="note">
          Translated pages will show this hours text in English:{' '}
          {change.englishOnly.map((value) => `"${value}"`).join(', ')}. {HOURS_COPY_FORMATS}
        </p>
      ) : null}

      <div className={styles.actions}>
        <form action={approveChange}>
          <input name="collection" type="hidden" value={change.collection} />
          <input name="id" type="hidden" value={String(change.id)} />
          {canPublish ? (
            <label>
              <input defaultChecked name="publish" type="checkbox" />
              <span>Publish when approved</span>
            </label>
          ) : null}
          <button className={styles.approve} type="submit">
            Approve
          </button>
          {canDeploy ? (
            <button className={styles.approveDeploy} formAction={approveAndDeployChange} type="submit">
              Approve and deploy
            </button>
          ) : null}
        </form>
        <form action={revertChange}>
          <input name="collection" type="hidden" value={change.collection} />
          <input name="id" type="hidden" value={String(change.id)} />
          <input name="versionId" type="hidden" value={change.baselineVersionId == null ? '' : String(change.baselineVersionId)} />
          <button type="submit">{isNew ? 'Delete draft' : 'Revert to last approved'}</button>
        </form>
        <Link className={styles.historyLink} href={`/review/history/${change.collection}/${change.id}`}>
          Full history
        </Link>
      </div>
    </article>
  );
}

export default async function ReviewPage({ searchParams }: PageProps) {
  const [{ payload, user }, query] = await Promise.all([requireCmsUser('/review'), searchParams]);
  if (!canReview(user)) redirect('/');

  const [pending, recent, canDeploy, factsShown] = await Promise.all([
    loadPendingChanges(payload, user),
    loadRecentChanges(payload, user),
    canTriggerCmsDeploy({ req: { payload, user } }),
    localFactsShown(payload),
  ]);
  const message = statusMessage(query.status, query.wait);
  // Hidden local facts don't hold up deploys (cms-deploy-gate pendingReviewCount).
  const pendingLive = pending.filter(
    (change) => change.doc.published === true && (factsShown || change.collection !== 'local-facts'),
  ).length;

  return (
    <main className={workspaceStyles.shell}>
      <CmsTopbar crumbs={[{ label: 'Review changes' }]} current="review" user={user} />

      <PageIntro fact={{ label: 'Waiting for review', value: pending.length }} title="Review changes">
        Approve or undo what venue managers changed. Deploys wait while a live item has a change to review.
      </PageIntro>

      <section className={workspaceStyles.workspace}>
        {message ? (
          <p className={message.error ? styles.error : styles.notice} role={message.error ? 'alert' : 'status'}>
            {message.text}
          </p>
        ) : null}
        {pendingLive ? (
          <p className={styles.error} role="status">
            {pendingLive} live {pendingLive === 1 ? 'item has a change' : 'items have changes'} to review. The website
            keeps the current version, and deploys wait until each change is approved or reverted.
          </p>
        ) : null}

        {pending.length ? (
          pending.map((change) => <PendingCard canDeploy={canDeploy} change={change} factsShown={factsShown} key={`${change.collection}:${change.id}`} />)
        ) : (
          <p className={styles.notice}>Nothing is waiting for review.</p>
        )}

        <section className={styles.card} aria-labelledby="recent-title">
          <div>
            <h2 id="recent-title">Recently changed</h2>
            <p className={styles.meta}>Open one to see its saved versions and restore an earlier one.</p>
          </div>
          <ul className={styles.recent}>
            {recent.map((item) => (
              <li key={`${item.collection}:${item.id}`}>
                <Link href={`/review/history/${item.collection}/${item.id}`}>
                  <strong>{item.title}</strong>
                  <span className={styles.meta}>
                    {REVIEW_COLLECTION_LABELS[item.collection]} · {formatTime(item.updatedAt)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </section>
    </main>
  );
}
