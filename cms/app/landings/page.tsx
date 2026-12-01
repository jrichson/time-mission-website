import Link from 'next/link';

import { CmsTopbar, PageIntro, primaryActionClass } from '../../components/CmsChrome';
import type { Landing } from '../../payload-types';
import { requireCmsUser } from '../../lib/cms-auth';
import styles from '../blog/blog.module.css';

export const dynamic = 'force-dynamic';

function templateLabel(value: Landing['template']): string {
  const labels: Record<string, string> = {
    campaign: 'Campaign',
    coming_soon: 'Coming soon',
    general: 'General',
    group_event: 'Group event',
    location_promo: 'Location promotion',
    local_venue_city: 'Local venue',
    paid_social_campaign: 'Paid / social',
  };
  return labels[value] || value.replaceAll('_', ' ');
}

export const metadata = {
  title: 'Landing pages - Time Mission CMS',
};

export default async function LandingWorkspacePage() {
  const { payload, user } = await requireCmsUser('/landings');
  const result = await payload.find({
    collection: 'landings',
    depth: 0,
    limit: 250,
    overrideAccess: false,
    sort: '-updatedAt',
    user,
  });
  const landings = result.docs as Landing[];

  return (
    <main className={styles.shell}>
      <CmsTopbar
        action={
          <Link className={primaryActionClass} href="/landings/new">
            New landing page
          </Link>
        }
        crumbs={[{ label: 'Landing pages' }]}
        user={user}
      />

      <PageIntro fact={{ label: 'Saved pages', value: landings.length }} title="Landing pages">
        Campaign pages for ads, events and openings. Open one to edit it or preview it.
      </PageIntro>

      <section className={styles.workspace} aria-labelledby="saved-landings-title">
        <div className={styles.listHeader}>
          <div>
            <h2 id="saved-landings-title">Saved landing pages</h2>
            <p>Approved pages go live at the next deploy. Drafts stay hidden.</p>
          </div>
        </div>

        {landings.length ? (
          <div className={styles.postList}>
            {landings.map((landing) => (
              <Link className={styles.postRow} href={`/landings/${landing.id}`} key={landing.id}>
                <div className={styles.postTitle}>
                  <span>{templateLabel(landing.template)}</span>
                  <strong>{landing.title}</strong>
                  <p>/c/{landing.slug}</p>
                </div>
                <div className={styles.postMeta}>
                  <span>Button</span>
                  <strong>{landing.content?.primaryCtaLabel || 'No button text'}</strong>
                </div>
                <div className={styles.postMeta}>
                  <span>Last edited</span>
                  <strong>
                    {new Intl.DateTimeFormat('en-US', { dateStyle: 'medium' }).format(
                      new Date(landing.updatedAt),
                    )}
                  </strong>
                </div>
                <span className={`${styles.status} ${landing.published ? styles.published : ''}`}>
                  {landing.published ? 'Approved' : 'Draft'}
                </span>
              </Link>
            ))}
          </div>
        ) : (
          <div className={styles.empty}>
            <div>
              <strong>No landing pages yet</strong>
              <p>Pick a starting template and fill in a few fields.</p>
              <Link href="/landings/new">Create a landing page</Link>
            </div>
          </div>
        )}
      </section>
    </main>
  );
}
