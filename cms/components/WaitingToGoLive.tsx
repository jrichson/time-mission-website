import Link from 'next/link';

import {
  WAITING_COLLECTION_LABELS,
  waitingChangeHref,
  type WaitingChange,
} from '../lib/live-content';
import styles from './WaitingToGoLive.module.css';

const SHOWN = 6;

function changedAt(value: string): string {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return '';
  return `${new Intl.DateTimeFormat('en-US', {
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    month: 'short',
    timeZone: 'America/New_York',
  }).format(date)} ET`;
}

/**
 * Approved changes the live websites do not have yet. `changes` is null when
 * the CMS cannot tell what is live (the sites were built before they recorded
 * it, or could not be reached).
 */
export function WaitingToGoLive({
  action,
  changes,
}: {
  action?: { href: string; label: string } | null;
  changes: WaitingChange[] | null;
}) {
  if (changes === null) {
    return (
      <section className={styles.panel} aria-labelledby="waiting-title">
        <h2 id="waiting-title">Waiting to go live</h2>
        <p className={styles.note}>
          The CMS can&apos;t check what is live yet. This list starts working after the next deploy.
        </p>
      </section>
    );
  }

  const shown = changes.slice(0, SHOWN);
  const more = changes.length - shown.length;

  return (
    <section className={styles.panel} aria-labelledby="waiting-title">
      <div className={styles.header}>
        <h2 id="waiting-title">
          Waiting to go live{changes.length ? ` (${changes.length})` : ''}
        </h2>
        {changes.length && action ? (
          <Link className={styles.action} href={action.href}>
            {action.label}
          </Link>
        ) : null}
      </div>
      {changes.length ? (
        <>
          <p className={styles.note}>Approved, but not on the websites yet. The next deploy publishes them.</p>
          <ul className={styles.list}>
            {shown.map((change) => (
              <li key={`${change.collection}:${change.id}`}>
                <Link href={waitingChangeHref(change)}>
                  <strong>{change.title}</strong>
                  <span>
                    {WAITING_COLLECTION_LABELS[change.collection]} · {changedAt(change.updatedAt)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          {more > 0 ? <p className={styles.note}>And {more} more.</p> : null}
        </>
      ) : (
        <p className={styles.note}>Everything approved is live.</p>
      )}
    </section>
  );
}
