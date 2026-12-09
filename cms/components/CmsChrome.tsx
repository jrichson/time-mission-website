import Link from 'next/link';
import type { ReactNode } from 'react';

import { signOut } from '../app/logout/actions';
import { canReview } from '../lib/review-queue';
import { isVenueManager, managedVenues } from '../lib/venue-scope.js';
import styles from './CmsChrome.module.css';

type CmsUser = {
  canDeploy?: boolean | null;
  collection?: string;
  email?: string | null;
  role?: string | null;
  venues?: unknown;
};

export type Crumb = { href?: string; label: string };

type Section = 'home' | 'review' | 'deploy' | 'other';

// The deploy page is open to reviewers and to venue managers the owner let deploy.
function showsDeploy(user: CmsUser): boolean {
  if (canReview(user as never)) return true;
  return isVenueManager(user) && user.canDeploy === true && managedVenues(user).length > 0;
}

/** The same top bar and breadcrumb on every CMS page. */
export function CmsTopbar({
  action,
  crumbs = [],
  current = 'other',
  user,
}: {
  action?: ReactNode;
  crumbs?: Crumb[];
  current?: Section;
  user: CmsUser;
}) {
  const links: { href: string; label: string; section: Section }[] = [
    { href: '/', label: 'Home', section: 'home' },
    ...(canReview(user as never) ? [{ href: '/review', label: 'Review', section: 'review' as const }] : []),
    ...(showsDeploy(user) ? [{ href: '/deploy', label: 'Deploy', section: 'deploy' as const }] : []),
  ];

  return (
    <>
      <header className={styles.topbar}>
        <Link className={styles.brand} href="/">
          Time Mission <span>CMS</span>
        </Link>
        <nav className={styles.nav} aria-label="CMS">
          {links.map((link) => (
            <Link aria-current={link.section === current ? 'page' : undefined} href={link.href} key={link.href}>
              {link.label}
            </Link>
          ))}
        </nav>
        <div className={styles.account}>
          {action}
          <form action={signOut}>
            <button type="submit" title={user.email ?? undefined}>
              Sign out
            </button>
          </form>
        </div>
      </header>
      {crumbs.length ? (
        <nav className={styles.breadcrumb} aria-label="Breadcrumb">
          <Link href="/">Home</Link>
          {crumbs.map((crumb) => (
            <span className={styles.crumb} key={crumb.label}>
              <span aria-hidden="true">/</span>
              {crumb.href ? <Link href={crumb.href}>{crumb.label}</Link> : <span aria-current="page">{crumb.label}</span>}
            </span>
          ))}
        </nav>
      ) : null}
    </>
  );
}

/** Page title block: one h1, one plain sentence, and an optional figure on the right. */
export function PageIntro({
  children,
  fact,
  label,
  title,
}: {
  children?: ReactNode;
  fact?: { label: string; value: ReactNode };
  label?: string;
  title: ReactNode;
}) {
  return (
    <section className={styles.intro}>
      <div>
        {label ? <p className={styles.label}>{label}</p> : null}
        <h1>{title}</h1>
        {children ? <div className={styles.lede}>{children}</div> : null}
      </div>
      {fact ? (
        <div className={styles.fact}>
          <span>{fact.label}</span>
          <strong>{fact.value}</strong>
        </div>
      ) : null}
    </section>
  );
}

export const primaryActionClass = styles.primaryAction;
