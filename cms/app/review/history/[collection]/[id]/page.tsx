import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';

import { requireCmsUser } from '../../../../../lib/cms-auth';
import { REVIEW_COLLECTION_LABELS, isReviewCollection } from '../../../../../lib/review-diff';
import { canReview, loadHistory } from '../../../../../lib/review-queue';
import workspaceStyles from '../../../../blog/blog.module.css';
import { restoreFromHistory } from '../../../actions';
import styles from '../../../page.module.css';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Edit history - Time Mission CMS',
  robots: { follow: false, index: false },
};

type PageProps = {
  params: Promise<{ collection: string; id: string }>;
  searchParams: Promise<{ status?: string }>;
};

const statusMessages: Record<string, { error?: boolean; text: string }> = {
  invalid: { error: true, text: 'That version could not be found.' },
  restored: { text: 'Version restored. Deploy to publish it if the record is published.' },
  'restore-failed': { error: true, text: 'The CMS could not restore that version.' },
};

function formatTime(value?: string): string {
  if (!value) return '';
  const date = new Date(value);
  return Number.isFinite(date.getTime())
    ? date.toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/New_York' })
    : '';
}

export default async function HistoryPage({ params, searchParams }: PageProps) {
  const [{ collection, id }, query] = await Promise.all([params, searchParams]);
  if (!isReviewCollection(collection)) notFound();

  const path = `/review/history/${collection}/${id}`;
  const { payload, user } = await requireCmsUser(path);
  if (!canReview(user)) redirect('/');

  const history = await loadHistory(payload, user, collection, id);
  if (!history) notFound();
  const message = query.status ? statusMessages[query.status] : null;

  return (
    <main className={workspaceStyles.shell}>
      <nav className={workspaceStyles.topbar} aria-label="CMS shortcuts">
        <Link className={workspaceStyles.brand} href="/">
          <span>Time Mission</span>
          <strong>CMS</strong>
        </Link>
      </nav>

      <nav className={workspaceStyles.breadcrumb} aria-label="Breadcrumb">
        <Link href="/">Mission Control</Link>
        <span aria-hidden="true">/</span>
        <Link href="/review">Review changes</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">History</span>
      </nav>

      <header className={workspaceStyles.header}>
        <div>
          <p className={workspaceStyles.kicker}>{REVIEW_COLLECTION_LABELS[collection]}</p>
          <h1>{history.title}</h1>
          <p>Every save, newest first, with what changed from the save before it. Restore any earlier version.</p>
        </div>
        <div className={workspaceStyles.headerFact}>
          <span>Saved versions</span>
          <strong>{history.entries.length}</strong>
        </div>
      </header>

      <section className={workspaceStyles.workspace}>
        {message ? (
          <p className={message.error ? styles.error : styles.notice} role={message.error ? 'alert' : 'status'}>
            {message.text}
          </p>
        ) : null}

        {history.entries.length ? null : (
          <p className={styles.notice}>No saved versions yet. History starts with the next save.</p>
        )}

        {history.entries.map((entry) => (
          <article className={styles.card} key={String(entry.id)}>
            <header className={styles.cardHeader}>
              <div>
                <span className={styles.eyebrow}>
                  {entry.isCurrent ? 'Current version' : 'Earlier version'}
                  {entry.pending ? ' · waiting for review' : ''}
                </span>
                <h2>{formatTime(entry.updatedAt)}</h2>
              </div>
              <p className={styles.meta}>Saved by {entry.editor}</p>
            </header>

            {entry.changes.length ? (
              <table className={styles.diff}>
                <thead>
                  <tr>
                    <th scope="col">Field</th>
                    <th scope="col">Before</th>
                    <th scope="col">After</th>
                  </tr>
                </thead>
                <tbody>
                  {entry.changes.map((change) => (
                    <tr key={change.label}>
                      <th scope="row">{change.label}</th>
                      <td className={change.before ? styles.before : styles.empty}>{change.before || 'empty'}</td>
                      <td className={change.after ? styles.after : styles.empty}>{change.after || 'empty'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className={styles.meta}>No visible field changes in this save.</p>
            )}

            {entry.isCurrent ? null : (
              <form action={restoreFromHistory} className={styles.actions}>
                <input name="collection" type="hidden" value={collection} />
                <input name="id" type="hidden" value={id} />
                <input name="versionId" type="hidden" value={String(entry.id)} />
                <button className={styles.restore} type="submit">
                  Restore this version
                </button>
              </form>
            )}
          </article>
        ))}
      </section>
    </main>
  );
}
