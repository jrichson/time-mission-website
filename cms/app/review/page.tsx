import Link from 'next/link';
import { redirect } from 'next/navigation';

import { HOURS_COPY_FORMATS } from '../../lib/hours-copy-check';
import { requireCmsUser } from '../../lib/cms-auth';
import { REVIEW_COLLECTION_LABELS, type FieldChange } from '../../lib/review-diff';
import { canReview, loadPendingChanges, loadRecentChanges, type PendingChange } from '../../lib/review-queue';
import workspaceStyles from '../blog/blog.module.css';
import { approveChange, revertChange } from './actions';
import styles from './page.module.css';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Review venue changes - Time Mission CMS',
  robots: { follow: false, index: false },
};

type PageProps = {
  searchParams: Promise<{ status?: string }>;
};

const statusMessages: Record<string, { error?: boolean; text: string }> = {
  approved: { text: 'Change approved. It goes live with the next deploy if it is published.' },
  'approve-failed': { error: true, text: 'The CMS could not approve that change. Open it and check its fields.' },
  invalid: { error: true, text: 'That change could not be found.' },
  reverted: { text: 'Change reverted to the last approved version.' },
  'revert-failed': { error: true, text: 'The CMS could not revert that change.' },
};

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

function PendingCard({ change }: { change: PendingChange }) {
  const isNew = change.baselineVersionId == null;
  const canPublish = change.collection !== 'location-details';

  return (
    <article className={styles.card}>
      <header className={styles.cardHeader}>
        <div>
          <span className={styles.eyebrow}>
            {REVIEW_COLLECTION_LABELS[change.collection]}
            {isNew ? ' · new' : ''}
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

      {change.englishOnly.length ? (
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

  const [pending, recent] = await Promise.all([loadPendingChanges(payload, user), loadRecentChanges(payload, user)]);
  const message = query.status ? statusMessages[query.status] : null;
  const pendingLocations = pending.filter((change) => change.collection === 'location-details').length;

  return (
    <main className={workspaceStyles.shell}>
      <nav className={workspaceStyles.topbar} aria-label="CMS shortcuts">
        <Link className={workspaceStyles.brand} href="/">
          <span>Time Mission</span>
          <strong>CMS</strong>
        </Link>
        <nav aria-label="Review actions">
          <Link href="/deploy">Deploy</Link>
        </nav>
      </nav>

      <nav className={workspaceStyles.breadcrumb} aria-label="Breadcrumb">
        <Link href="/">Mission Control</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">Review changes</span>
      </nav>

      <header className={workspaceStyles.header}>
        <div>
          <p className={workspaceStyles.kicker}>Venue manager changes</p>
          <h1>Review before anything goes live.</h1>
          <p>
            Each card shows who changed what since the last approval and which live pages it touches. Approve it, or
            revert it to the last approved version. Deploy is blocked while venue hours wait for review.
          </p>
        </div>
        <div className={workspaceStyles.headerFact}>
          <span>Waiting for review</span>
          <strong>{pending.length}</strong>
        </div>
      </header>

      <section className={workspaceStyles.workspace}>
        {message ? (
          <p className={message.error ? styles.error : styles.notice} role={message.error ? 'alert' : 'status'}>
            {message.text}
          </p>
        ) : null}
        {pendingLocations ? (
          <p className={styles.error} role="status">
            {pendingLocations} venue {pendingLocations === 1 ? 'record has' : 'records have'} unreviewed hours changes.
            Deploys are blocked until they are approved or reverted.
          </p>
        ) : null}

        {pending.length ? (
          pending.map((change) => <PendingCard change={change} key={`${change.collection}:${change.id}`} />)
        ) : (
          <p className={styles.notice}>Nothing is waiting for review.</p>
        )}

        <section className={styles.card} aria-labelledby="recent-title">
          <div>
            <span className={styles.eyebrow}>Edit history</span>
            <h2 id="recent-title">Recently changed</h2>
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
