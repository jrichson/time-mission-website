import Link from 'next/link';

import { canTriggerCmsDeploy } from '../collections/Users.js';
import { CmsTopbar, PageIntro } from '../components/CmsChrome';
import { WaitingToGoLive } from '../components/WaitingToGoLive';
import { requireCmsUser } from '../lib/cms-auth';
import { changesWaitingToGoLive } from '../lib/live-content';
import { localFactsShown } from '../lib/site-settings.js';
import { LOCATION_DETAIL_OPTIONS } from '../lib/location-details-options.js';
import { isVenueManager, managedVenues, venueManagerCan } from '../lib/venue-scope.js';
import { REVIEW_COLLECTIONS } from '../lib/review-diff';
import { canReview } from '../lib/review-queue';
import styles from './home.module.css';

export const dynamic = 'force-dynamic';

type Task = { action: string; description: string; href: string; label: string };

const primaryTasks: Task[] = [
  {
    href: '/locations/bulk',
    label: 'Venue hours and details',
    description: 'Weekly hours, holiday hours, addresses and unavailable missions for every venue.',
    action: 'Edit',
  },
  {
    href: '/locations/facts',
    label: 'Local facts',
    description: 'Where each venue is, parking, getting there and nearby towns, for its venue page.',
    action: 'Edit',
  },
  {
    href: '/locations/groups',
    label: 'Group pages',
    description: 'Local intros, reasons to visit and questions for each venue\'s birthday, corporate and other group pages.',
    action: 'Edit',
  },
  {
    href: '/locations/event-info',
    label: 'Event info from venues',
    description: 'Private answers and photos about each venue\'s parties, to write pages from. Not on the website.',
    action: 'Open',
  },
  {
    href: '/announcements',
    label: 'Website banners',
    description: 'The short message at the top of the public website.',
    action: 'Edit',
  },
  {
    href: '/blog',
    label: 'Blog posts',
    description: 'Write an article or share press coverage.',
    action: 'Open',
  },
  {
    href: '/landings',
    label: 'Campaign pages',
    description: 'Saved landing pages, their previews and publish settings.',
    action: 'Open',
  },
];

const landingStarters = [
  {
    href: '/landings/new?preset=general-ticket-booking',
    label: 'Ticket booking page',
    description: 'Gets visitors to book.',
  },
  {
    href: '/landings/new?preset=general-group-inquiry',
    label: 'Group inquiry page',
    description: 'Parties, teams, schools and private events.',
  },
  {
    href: '/landings/new?preset=local-venue-booking',
    label: 'Local venue page',
    description: 'Booking page for one city or venue.',
  },
];

const advancedLinks = [
  {
    href: '/search',
    label: 'Search & sharing',
    description: 'Search-result and social-sharing previews, without changing page copy or layout.',
  },
  {
    href: '/access',
    label: 'People and permissions',
    description: 'Invite editors and venue managers, and choose who can deploy.',
  },
];

// The three steps every change takes before it shows on the website.
const publishSteps = [
  { title: 'Save', body: 'Saving keeps your change in the CMS. The website does not change yet.' },
  { title: 'Approve', body: 'Tick Approved (or approve it on Review) when it is ready.' },
  { title: 'Deploy', body: 'Deploy rebuilds the website. Approved changes go live at the next deploy.' },
];

function TaskList({ tasks }: { tasks: Task[] }) {
  return (
    <ul className={styles.taskList}>
      {tasks.map((task) => (
        <li key={task.href}>
          <Link className={styles.task} href={task.href}>
            <span className={styles.taskText}>
              <strong>{task.label}</strong>
              <span>{task.description}</span>
            </span>
            <span className={styles.taskAction} aria-hidden="true">
              {task.action}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function PublishSteps({ steps }: { steps: { body: string; title: string }[] }) {
  return (
    <aside className={styles.aside} aria-labelledby="publish-steps-title">
      <h2 id="publish-steps-title">How changes go live</h2>
      <ol className={styles.steps}>
        {steps.map((step) => (
          <li key={step.title}>
            <strong>{step.title}</strong>
            <span>{step.body}</span>
          </li>
        ))}
      </ol>
    </aside>
  );
}

export default async function Home() {
  const { payload, user } = await requireCmsUser('/');
  const factsShown = await localFactsShown(payload);
  const factsNote = factsShown ? '' : ' Hidden on the website until an admin turns them on.';

  if (isVenueManager(user)) {
    const canDeploy = await canTriggerCmsDeploy({ req: { payload, user } });
    const waiting = canDeploy ? await changesWaitingToGoLive(payload, user) : null;
    const venues = new Set(managedVenues(user));
    const venueNames = LOCATION_DETAIL_OPTIONS.filter((option) => venues.has(option.value))
      .map((option) => option.label.replace('Time Mission ', ''))
      .join(', ');
    const canHours = venueManagerCan(user, 'hours');
    const canLinks = venueManagerCan(user, 'bookingLinks');
    // Only what the owner allows this person to change (People and access).
    const tasks: Task[] = [
      ...(canHours || canLinks
        ? [
            {
              href: '/locations/bulk',
              label: canHours && canLinks ? 'Update hours and booking links' : canHours ? 'Update hours' : 'Update booking links',
              description: canHours
                ? 'Change weekly hours, or add closures and special dates under Holiday hours.'
                : 'Change the ticket booking, gift card and waiver links for your venue.',
              action: 'Edit',
            },
          ]
        : []),
      ...(venueManagerCan(user, 'localFacts')
        ? [
            {
              href: '/locations/facts',
              label: 'Update local facts',
              description: factsShown
                ? 'Where your venue is, parking and getting there, shown on your venue page.'
                : 'Where your venue is, parking and getting there. Not on the website yet.',
              action: 'Edit',
            },
          ]
        : []),
      ...(venueManagerCan(user, 'groupPages')
        ? [
            {
              href: '/locations/groups',
              label: 'Update group pages',
              description: 'The intro, why groups pick your venue and local questions on your birthday, corporate and other group pages.',
              action: 'Edit',
            },
          ]
        : []),
      ...(venueManagerCan(user, 'eventInfo')
        ? [
            {
              href: '/locations/event-info',
              label: 'Tell us about your parties',
              description: 'Answer questions and add photos. Time Mission uses them to write your pages.',
              action: 'Open',
            },
          ]
        : []),
      ...(venueManagerCan(user, 'announcements')
        ? [
            {
              href: '/announcements',
              label: 'Add a venue announcement',
              description: 'A short message at the top of your venue pages only.',
              action: 'Edit',
            },
          ]
        : []),
      ...(venueManagerCan(user, 'blog')
        ? [
            {
              href: '/blog',
              label: 'Write a blog post',
              description: 'Draft an article for your venue. Time Mission reviews and publishes it.',
              action: 'Write',
            },
          ]
        : []),
      ...(canDeploy
        ? [
            {
              href: '/deploy',
              label: 'Publish approved changes',
              description: 'Put changes Time Mission has approved on the website. Changes still waiting stay off.',
              action: 'Deploy',
            },
          ]
        : []),
    ];
    const steps = [
      { title: 'Save', body: 'You save a change. The website does not change yet.' },
      { title: 'Review', body: 'Time Mission reviews it.' },
      {
        title: 'Deploy',
        body: canDeploy
          ? 'You or Time Mission deploy, and the approved change goes live.'
          : 'Time Mission deploys, and the approved change goes live.',
      },
    ];

    return (
      <main className={styles.shell}>
        <CmsTopbar current="home" user={user} />
        <PageIntro label={venueNames ? `Venue manager · ${venueNames}` : 'Venue manager'} title="What do you need to update?">
          {venueNames
            ? 'Time Mission reviews every change before it goes on the website.'
            : 'No venues are assigned to your account yet. Ask Time Mission to add your venue.'}
        </PageIntro>

        <div className={styles.layout}>
          <section className={styles.panel} aria-labelledby="venue-tasks-title">
            <h2 id="venue-tasks-title">Your venue</h2>
            {tasks.length ? (
              <TaskList tasks={tasks} />
            ) : (
              <p className={styles.empty}>Nothing is switched on for your account yet. Ask Time Mission what you can update.</p>
            )}
          </section>
          <div className={styles.side}>
            {canDeploy ? <WaitingToGoLive action={{ href: '/deploy', label: 'Deploy' }} changes={waiting} /> : null}
            <PublishSteps steps={steps} />
          </div>
        </div>
      </main>
    );
  }

  const reviewer = canReview(user);
  const [canDeploy, waiting] = await Promise.all([
    canTriggerCmsDeploy({ req: { payload, user } }),
    changesWaitingToGoLive(payload, user),
  ]);
  const pendingReview = reviewer
    ? (
        await Promise.all(
          REVIEW_COLLECTIONS.map((collection) =>
            payload.count({ collection, overrideAccess: true, where: { needsReview: { equals: true } } }),
          ),
        )
      ).reduce((total, result) => total + result.totalDocs, 0)
    : 0;

  return (
    <main className={styles.shell}>
      <CmsTopbar current="home" user={user} />
      <PageIntro title="What do you need to update?">Pick a task below. Nothing goes on the website until you deploy.</PageIntro>

      {pendingReview ? (
        <Link className={styles.reviewBanner} href="/review">
          <strong>
            {pendingReview} {pendingReview === 1 ? 'change is' : 'changes are'} waiting for review
          </strong>
          <span>Venue managers saved changes. Approve or revert them before you deploy.</span>
          <span className={styles.taskAction} aria-hidden="true">
            Review
          </span>
        </Link>
      ) : null}

      <div className={styles.layout}>
        <div className={styles.main}>
          <section className={styles.panel} aria-labelledby="primary-cms-work-title">
            <h2 id="primary-cms-work-title">Edit the website</h2>
            <TaskList
              tasks={primaryTasks.map((task) =>
                task.href === '/locations/facts' ? { ...task, description: `${task.description}${factsNote}` } : task,
              )}
            />
          </section>

          <section className={styles.panel} aria-labelledby="campaign-starters-title">
            <h2 id="campaign-starters-title">New campaign page</h2>
            <ul className={styles.starters}>
              {landingStarters.map((item) => (
                <li key={item.href}>
                  <Link href={item.href}>
                    <strong>{item.label}</strong>
                    <span>{item.description}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>

          <section className={styles.panel} aria-labelledby="advanced-title">
            <details className={styles.more}>
              <summary>
                <h2 id="advanced-title">Less common work</h2>
                <span>Search previews, people and permissions</span>
              </summary>
              <ul className={styles.taskList}>
                {advancedLinks.map((item) => (
                  <li key={item.href}>
                    <Link className={styles.task} href={item.href}>
                      <span className={styles.taskText}>
                        <strong>{item.label}</strong>
                        <span>{item.description}</span>
                      </span>
                      <span className={styles.taskAction} aria-hidden="true">
                        Open
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </details>
          </section>
        </div>

        <div className={styles.side}>
          <WaitingToGoLive
            action={canDeploy ? { href: '/deploy', label: 'Deploy' } : null}
            changes={waiting}
          />
          <PublishSteps steps={publishSteps} />
        </div>
      </div>
    </main>
  );
}
