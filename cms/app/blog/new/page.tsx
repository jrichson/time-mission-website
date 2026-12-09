import BlogAuthoringForm from '../../../components/BlogAuthoringForm';
import { CmsTopbar, PageIntro } from '../../../components/CmsChrome';
import type { BlogMediaOption } from '../../../components/BlogHeroPicker';
import { requireCmsUser, requireVenueArea } from '../../../lib/cms-auth';
import { LOCATION_DETAIL_OPTIONS } from '../../../lib/location-details-options.js';
import { isVenueManager, managedVenues } from '../../../lib/venue-scope.js';
import styles from '../blog.module.css';

export const dynamic = 'force-dynamic';

type PageProps = {
  searchParams: Promise<{
    error?: string;
  }>;
};

export const metadata = {
  title: 'New blog post - Time Mission CMS',
};

export default async function NewBlogPostPage({ searchParams }: PageProps) {
  const { payload, user } = await requireCmsUser('/blog/new');
  requireVenueArea(user, 'blog');
  const [params, mediaResult] = await Promise.all([
    searchParams,
    payload.find({
      collection: 'media' as never,
      depth: 0,
      limit: 30,
      overrideAccess: false,
      sort: '-createdAt',
      user,
    }),
  ]);

  return (
    <main className={styles.shell}>
      <CmsTopbar
        crumbs={[{ href: '/blog', label: 'Blog posts' }, { label: 'New post' }]}
        user={user}
      />

      <PageIntro title="New blog post">
        Write it, then save and preview to see it in the website&apos;s blog design.
      </PageIntro>

      <section className={styles.workspace}>
        <BlogAuthoringForm
          error={params.error}
          locations={
            isVenueManager(user)
              ? LOCATION_DETAIL_OPTIONS.filter((option) => managedVenues(user).includes(option.value))
              : LOCATION_DETAIL_OPTIONS
          }
          venueManager={isVenueManager(user)}
          media={mediaResult.docs as unknown as BlogMediaOption[]}
        />
      </section>
    </main>
  );
}
