import Link from 'next/link';

import { canTriggerCmsDeploy } from '../collections/Users.js';
import { signOut } from './logout/actions';
import { requireCmsUser } from '../lib/cms-auth';
import { LOCATION_DETAIL_OPTIONS } from '../lib/location-details-options.js';
import { isVenueManager, managedVenues } from '../lib/venue-scope.js';
import { REVIEW_COLLECTIONS } from '../lib/review-diff';
import { canReview } from '../lib/review-queue';
import styles from './home.module.css';

export const dynamic = 'force-dynamic';

const landingActions = [
  {
    href: '/landings/new?preset=general-ticket-booking',
    label: 'Simple ticket page',
    meta: 'Fast start',
    description: 'Use this when the goal is getting visitors to book.',
  },
  {
    href: '/landings/new?preset=general-group-inquiry',
    label: 'Group inquiry page',
    meta: 'Groups',
    description: 'Use this for parties, teams, schools, or private events.',
  },
  {
    href: '/landings/new?preset=local-venue-booking',
    label: 'Local venue page',
    meta: 'Location',
    description: 'Use this for a city or venue booking page.',
  },
  {
    href: '/landings',
    label: 'Review existing drafts',
    meta: 'Drafts',
    description: 'Open saved drafts, previews, and published pages.',
  },
];

const primaryTasks = [
  {
    href: '/landings/new?preset=general-ticket-booking',
    label: 'Create a landing page',
    meta: 'New page',
    description: 'Start from a short form. Most brief details are optional.',
    action: 'Create',
  },
  {
    href: '/locations/bulk',
    label: 'Edit locations in bulk',
    meta: 'All venues',
    description: 'Compare and update addresses, hours, mission availability, and approval state together.',
    action: 'Bulk edit',
  },
  {
    href: '/announcements',
    label: 'Add a website banner',
    meta: 'Ticker and banner',
    description: 'Show a short message at the top of the public website.',
    action: 'Edit',
  },
  {
    href: '/landings',
    label: 'Review landing drafts',
    meta: 'Campaign pages',
    description: 'Open saved campaign pages, previews, and publish settings.',
    action: 'Review',
  },
  {
    href: '/blog',
    label: 'Write a blog post',
    meta: 'Articles and links',
    description: 'Write a rich article, add inline images, or share external coverage.',
    action: 'Write',
  },
  {
    href: '/deploy',
    label: 'Make approved changes live',
    meta: 'Release',
    description: 'Use this after edits are reviewed and marked Published in CMS.',
    action: 'Deploy',
  },
];

const advancedLinks = [
  {
    href: '/search',
    label: 'Search & sharing',
    meta: 'Page previews',
    description:
      'Update search-result and social-sharing previews without changing page copy or layout.',
  },
  {
    href: '/access',
    label: 'Access & permissions',
    meta: 'Access',
    description: 'Invite editors, copy setup links, and manage owner-granted permissions.',
  },
];

const workflowSteps = ['Draft', 'Preview', 'Published in CMS', 'Live after deploy'];

const venueManagerTasks = [
  {
    href: '/locations/bulk',
    label: 'Update hours',
    meta: 'Your venues',
    description: 'Change weekly hours, or open Holiday hours to add closures and special dates.',
    action: 'Edit',
  },
  {
    href: '/announcements',
    label: 'Add a venue announcement',
    meta: 'Top-of-site message',
    description: 'Show a short message at the top of your venue pages only.',
    action: 'Edit',
  },
  {
    href: '/blog',
    label: 'Write a blog post',
    meta: 'Your venue blog',
    description: 'Draft an article for your venue. Time Mission reviews and publishes it.',
    action: 'Write',
  },
];

const venueManagerSteps = ['You save a change', 'Time Mission reviews it', 'Live after deploy'];

export default async function Home() {
  const { payload, user } = await requireCmsUser('/');

  if (isVenueManager(user)) {
    const canDeploy = await canTriggerCmsDeploy({ req: { payload, user } });
    const steps = canDeploy
      ? ['You save a change', 'Time Mission reviews it', 'You or Time Mission deploy']
      : venueManagerSteps;
    const tasks = canDeploy
      ? [
          ...venueManagerTasks,
          {
            action: 'Open deploy',
            description: 'Publish approved changes to the live site. Changes still waiting for review stay off the site.',
            href: '/deploy',
            label: 'Publish approved changes',
            meta: 'Live site',
          },
        ]
      : venueManagerTasks;
    const venues = new Set(managedVenues(user));
    const venueNames = LOCATION_DETAIL_OPTIONS.filter((option) => venues.has(option.value))
      .map((option) => option.label.replace('Time Mission ', ''))
      .join(', ');

    return (
      <main className={styles.shell}>
        <nav className={styles.topbar} aria-label="CMS shortcuts">
          <Link className={styles.brandMark} href="/">
            <span>Time Mission</span>
            <strong>CMS</strong>
          </Link>
          <div className={styles.topbarActions}>
            <form action={signOut}>
              <button type="submit">Sign out {user.email ? `· ${user.email}` : ''}</button>
            </form>
          </div>
        </nav>

        <section className={styles.header} aria-labelledby="cms-home-title">
          <div>
            <p className={styles.kicker}>{venueNames ? `Venue manager · ${venueNames}` : 'Venue manager'}</p>
            <h1 id="cms-home-title">What do you need to update?</h1>
            <p className={styles.lede}>
              {venueNames
                ? 'You can change hours, announcements, and blog drafts for your venues. Time Mission reviews every change before it goes live.'
                : 'No venues are assigned to your account yet. Ask Time Mission to add your venue.'}
            </p>
          </div>
        </section>

        <section className={styles.workspace} aria-label="CMS directory">
          <div className={styles.directoryPanel}>
            <section className={styles.directoryGroup} aria-labelledby="primary-cms-work-title">
              <div className={styles.groupHeader}>
                <h2 id="primary-cms-work-title">Your venue</h2>
                <p>Everything you can change is here.</p>
              </div>
              <div className={styles.linkList}>
                {tasks.map((item) => (
                  <Link className={styles.linkRow} href={item.href} key={item.href}>
                    <span className={styles.rowMeta}>{item.meta}</span>
                    <strong>{item.label}</strong>
                    <p>{item.description}</p>
                    <span className={styles.rowAction}>{item.action}</span>
                  </Link>
                ))}
              </div>
            </section>
          </div>

          <aside className={styles.sideRail} aria-label="How changes go live">
            <section className={styles.sideCard} aria-labelledby="publishing-flow-title">
              <p className={styles.panelLabel}>Publishing flow</p>
              <h2 id="publishing-flow-title">How changes go live</h2>
              <ol className={styles.stepList}>
                {steps.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
              <p className={styles.panelNote}>
                {canDeploy
                  ? 'Saving does not change the website right away. Once Time Mission approves a change, you can deploy it from Publish approved changes.'
                  : 'Saving does not change the website right away. Time Mission approves it and releases the site.'}
              </p>
            </section>
          </aside>
        </section>
      </main>
    );
  }

  const reviewer = canReview(user);
  const pendingReview = reviewer
    ? (
        await Promise.all(
          REVIEW_COLLECTIONS.map((collection) =>
            payload.count({ collection, overrideAccess: true, where: { needsReview: { equals: true } } }),
          ),
        )
      ).reduce((total, result) => total + result.totalDocs, 0)
    : 0;
  const tasks = reviewer
    ? [
        {
          href: '/review',
          label: pendingReview ? `Review venue changes (${pendingReview})` : 'Review venue changes',
          meta: pendingReview ? 'Waiting for you' : 'Edit history',
          description: pendingReview
            ? 'Venue managers saved changes. Approve or revert them before you deploy.'
            : 'Nothing is waiting. See recent changes and restore earlier versions.',
          action: 'Review',
        },
        ...primaryTasks,
      ]
    : primaryTasks;

  return (
    <main className={styles.shell}>
      <nav className={styles.topbar} aria-label="CMS shortcuts">
        <Link className={styles.brandMark} href="/">
          <span>Time Mission</span>
          <strong>CMS</strong>
        </Link>
        <div className={styles.topbarActions}>
          {pendingReview ? <Link href="/review">Review ({pendingReview})</Link> : null}
          <Link href="/deploy">Deploy</Link>
          <form action={signOut}>
            <button type="submit">Sign out {user.email ? `· ${user.email}` : ''}</button>
          </form>
        </div>
      </nav>

      <section className={styles.header} aria-labelledby="cms-home-title">
        <div>
          <p className={styles.kicker}>Mission Control</p>
          <h1 id="cms-home-title">What do you need to update?</h1>
          <p className={styles.lede}>
            Pick the plain-English job. If you are not sure where something lives, start here instead of hunting
            through CMS collections.
          </p>
        </div>
      </section>

      <section className={styles.workspace} aria-label="CMS directory">
        <div className={styles.directoryPanel}>
          <section className={styles.directoryGroup} aria-labelledby="primary-cms-work-title">
            <div className={styles.groupHeader}>
              <h2 id="primary-cms-work-title">Common jobs</h2>
              <p>These cover the normal editing work.</p>
            </div>

            <div className={styles.linkList}>
              {tasks.map((item) => (
                <Link className={styles.linkRow} href={item.href} key={item.href}>
                  <span className={styles.rowMeta}>{item.meta}</span>
                  <strong>{item.label}</strong>
                  <p>{item.description}</p>
                  <span className={styles.rowAction}>{item.action}</span>
                </Link>
              ))}
            </div>
          </section>

          <section className={styles.templatePanel} aria-labelledby="campaign-starters-title">
            <div>
              <p className={styles.panelLabel}>Landing pages</p>
              <h2 id="campaign-starters-title">Start with a shortcut</h2>
            </div>
            <div className={styles.templateList}>
              {landingActions.map((item) => (
                <Link href={item.href} key={item.href}>
                  <span>{item.meta}</span>
                  <strong>{item.label}</strong>
                  <p>{item.description}</p>
                </Link>
              ))}
            </div>
          </section>
        </div>

        <aside className={styles.sideRail} aria-label="Admin utilities">
          <section className={styles.sideCard} aria-labelledby="help-title">
            <p className={styles.panelLabel}>If you are unsure</p>
            <h2 id="help-title">Use the shortest path</h2>
            <div className={styles.helpList}>
              <p>Need a top message? Use Add a website banner.</p>
              <p>Need a new campaign page? Use Create a landing page.</p>
              <p>Need public changes visible? Publish first, then deploy.</p>
            </div>
          </section>

          <section className={styles.sideCard} aria-labelledby="publishing-flow-title">
            <p className={styles.panelLabel}>Publishing flow</p>
            <h2 id="publishing-flow-title">What live means</h2>
            <ol className={styles.stepList}>
              {workflowSteps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
            <p className={styles.panelNote}>
              Published in CMS means approved for release. Live after deploy means the static public site has rebuilt.
            </p>
          </section>

          <section className={styles.sideCard} aria-labelledby="admin-shortcuts-title">
            <details className={styles.advancedDetails}>
              <summary>
                <span className={styles.panelLabel}>Advanced</span>
                <strong id="admin-shortcuts-title">Less common work</strong>
              </summary>
              <div className={styles.advancedList}>
                {advancedLinks.map((item) => (
                  <Link aria-label={`${item.label}: ${item.description}`} href={item.href} key={item.href}>
                    <span>{item.meta}</span>
                    <strong>{item.label}</strong>
                  </Link>
                ))}
              </div>
            </details>
          </section>
        </aside>
      </section>
    </main>
  );
}
