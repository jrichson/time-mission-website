import Link from 'next/link';

import { CmsTopbar, PageIntro, primaryActionClass } from '../../components/CmsChrome';
import { requireCmsUser, requireVenueArea } from '../../lib/cms-auth';
import styles from './blog.module.css';

export const dynamic = 'force-dynamic';

type BlogListDocument = {
  id: number | string;
  locationSlug?: string | null;
  postType?: string | null;
  publishDate?: string | null;
  published?: boolean | null;
  slug?: string | null;
  title?: string | null;
  updatedAt?: string | null;
};

function dateLabel(value: unknown): string {
  if (typeof value !== 'string') return 'Date needed';
  const date = new Date(value);
  return Number.isFinite(date.getTime())
    ? new Intl.DateTimeFormat('en-US', { dateStyle: 'medium' }).format(date)
    : 'Date needed';
}

function locationLabel(value: unknown): string {
  // Posts without a venue run in the company-wide feed and the Press Room.
  if (typeof value !== 'string' || !value) return 'Company-wide';
  return value
    .split('-')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export const metadata = {
  title: 'Blog posts - Time Mission CMS',
};

export default async function BlogWorkspacePage() {
  const { payload, user } = await requireCmsUser('/blog');
  requireVenueArea(user, 'blog');
  const result = await payload.find({
    collection: 'blog-posts' as never,
    depth: 0,
    limit: 250,
    overrideAccess: false,
    sort: '-publishDate',
    user,
  });
  const posts = result.docs as unknown as BlogListDocument[];

  return (
    <main className={styles.shell}>
      <CmsTopbar
        action={
          <Link className={primaryActionClass} href="/blog/new">
            New post
          </Link>
        }
        crumbs={[{ label: 'Blog posts' }]}
        user={user}
      />

      <PageIntro fact={{ label: 'Posts', value: posts.length }} title="Blog posts">
        Write articles or share news coverage. Approved posts go live at the next deploy.
      </PageIntro>

      <section className={styles.workspace} aria-labelledby="saved-posts-title">
        <h2 className={styles.visuallyHidden} id="saved-posts-title">
          All posts
        </h2>

        {posts.length ? (
          <div className={styles.postList}>
            {posts.map((post) => (
              <Link className={`${styles.postRow} ${styles.compactRow}`} href={`/blog/${post.id}`} key={post.id}>
                <div className={styles.postTitle}>
                  <strong>{post.title || 'Untitled post'}</strong>
                  <p>
                    {post.postType === 'external' ? 'Shared link' : 'Article'} · {locationLabel(post.locationSlug)} ·{' '}
                    {dateLabel(post.publishDate)}
                  </p>
                </div>
                <span className={`${styles.status} ${post.published ? styles.published : ''}`}>
                  {post.published ? 'Approved' : 'Draft'}
                </span>
              </Link>
            ))}
          </div>
        ) : (
          <div className={styles.empty}>
            <div>
              <strong>No blog posts yet</strong>
              <p>Create the first article or shared press link.</p>
              <Link href="/blog/new">Create a post</Link>
            </div>
          </div>
        )}
      </section>
    </main>
  );
}
