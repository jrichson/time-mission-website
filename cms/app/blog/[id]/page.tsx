import Link from 'next/link';
import { notFound } from 'next/navigation';

import BlogAuthoringForm, {
  type BlogEditorDocument,
} from '../../../components/BlogAuthoringForm';
import type { BlogMediaOption } from '../../../components/BlogHeroPicker';
import { CmsTopbar, PageIntro } from '../../../components/CmsChrome';
import { lexicalPlainText } from '../../../lib/blog-authoring';
import { requireCmsUser, requireVenueArea } from '../../../lib/cms-auth';
import { LOCATION_DETAIL_OPTIONS } from '../../../lib/location-details-options.js';
import { isVenueManager, managedVenues } from '../../../lib/venue-scope.js';
import styles from '../blog.module.css';

export const dynamic = 'force-dynamic';

type PageProps = {
  params: Promise<{
    id: string;
  }>;
  searchParams: Promise<{
    error?: string;
    status?: string;
  }>;
};

type StoredBlogDocument = BlogEditorDocument & {
  excerpt?: unknown;
};

export const metadata = {
  title: 'Edit blog post - Time Mission CMS',
};

export default async function EditBlogPostPage({ params, searchParams }: PageProps) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const { payload, user } = await requireCmsUser(`/blog/${id}`);
  requireVenueArea(user, 'blog');
  const [post, mediaResult] = await Promise.all([
    payload
      .findByID({
        collection: 'blog-posts' as never,
        depth: 1,
        id,
        overrideAccess: false,
        user,
      })
      .catch(() => null),
    payload.find({
      collection: 'media' as never,
      depth: 0,
      limit: 30,
      overrideAccess: false,
      sort: '-createdAt',
      user,
    }),
  ]);

  if (!post) notFound();
  const stored = post as unknown as StoredBlogDocument;
  const document: BlogEditorDocument = {
    ...stored,
    excerptText: lexicalPlainText(stored.excerpt),
  };

  return (
    <main className={styles.shell}>
      <CmsTopbar
        action={<Link href={`/preview/blog/${id}`}>Preview</Link>}
        crumbs={[{ href: '/blog', label: 'Blog posts' }, { label: 'Edit post' }]}
        user={user}
      />

      <PageIntro
        fact={{ label: 'Status', value: document.published ? 'Approved' : 'Draft' }}
        label="Edit blog post"
        title={document.title || 'Untitled post'}
      >
        Save after your edits. Approved posts go live at the next deploy.
      </PageIntro>

      <section className={styles.workspace}>
        <BlogAuthoringForm
          document={document}
          error={query.error}
          locations={
            isVenueManager(user)
              ? LOCATION_DETAIL_OPTIONS.filter((option) => managedVenues(user).includes(option.value))
              : LOCATION_DETAIL_OPTIONS
          }
          venueManager={isVenueManager(user)}
          media={mediaResult.docs as unknown as BlogMediaOption[]}
          status={query.status}
        />
      </section>
    </main>
  );
}
