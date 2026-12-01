import Link from 'next/link';
import { notFound } from 'next/navigation';

import { CmsTopbar, PageIntro } from '../../../components/CmsChrome';
import type { Landing } from '../../../payload-types';
import { requireCmsUser } from '../../../lib/cms-auth';
import { saveLandingPage } from './actions';
import workspaceStyles from '../../blog/blog.module.css';
import styles from './page.module.css';

export const dynamic = 'force-dynamic';

type PageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ status?: string }>;
};

const ctaOptions = [
  ['book_panel', 'Open ticket booking'],
  ['missions', 'View missions'],
  ['groups', 'View group events'],
  ['contact', 'Contact Time Mission'],
  ['gift_cards', 'Buy gift cards'],
  ['external', 'Go to another website'],
] as const;

function message(status: string | undefined): string {
  const messages: Record<string, string> = {
    'external-url': 'Add a full web address starting with https:// for the button.',
    'required-fields': 'Fill in every required field. The social image must be a path that starts with /assets/.',
    'slug-exists': 'That public page URL is already in use.',
  };
  return status ? messages[status] || '' : '';
}

export const metadata = {
  title: 'Edit landing page - Time Mission CMS',
};

export default async function EditLandingPage({ params, searchParams }: PageProps) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const { payload, user } = await requireCmsUser(`/landings/${id}`);
  const landing = await payload
    .findByID({
      collection: 'landings',
      depth: 0,
      id,
      overrideAccess: false,
      user,
    })
    .catch(() => null) as Landing | null;
  if (!landing) notFound();

  const bullets = landing.content?.bullets?.map((item) => item.text).filter(Boolean) || [];
  const error = message(query.status);

  return (
    <main className={workspaceStyles.shell}>
      <CmsTopbar
        action={<Link href={`/preview/landings/${landing.id}`}>Preview</Link>}
        crumbs={[{ href: '/landings', label: 'Landing pages' }, { label: landing.title }]}
        user={user}
      />

      <PageIntro
        fact={{ label: 'Status', value: landing.published ? 'Approved' : 'Draft' }}
        label="Landing page"
        title={landing.title}
      >
        Edit the words and button, save, then preview how the page will look.
      </PageIntro>

      <section className={workspaceStyles.workspace}>
        <form action={saveLandingPage} className={styles.form}>
          <input name="id" type="hidden" value={String(landing.id)} />

          {query.status === 'saved' ? (
            <p className={styles.success} role="status">Landing page saved.</p>
          ) : null}
          {error ? <p className={styles.error} role="alert">{error}</p> : null}

          <section className={styles.panel}>
            <div className={styles.panelHeader}>
              <div>
                <h2>Page name and address</h2>
              </div>
              <p>The address always starts with /c/. A new address takes effect at the next deploy.</p>
            </div>
            <div className={styles.fields}>
              <label>
                <span>Page name (only you see this)</span>
                <input defaultValue={landing.title} maxLength={120} name="title" required />
              </label>
              <label>
                <span>Page address</span>
                <div className={styles.slug}>
                  <small>/c/</small>
                  <input
                    defaultValue={landing.slug}
                    maxLength={120}
                    name="slug"
                    pattern="[a-z0-9]+(?:-[a-z0-9]+)*"
                    required
                  />
                </div>
              </label>
            </div>
          </section>

          <section className={styles.panel}>
            <div className={styles.panelHeader}>
              <div>
                <h2>Words on the page</h2>
              </div>
              <p>Shown on the page exactly as written.</p>
            </div>
            <div className={styles.fields}>
              <label className={styles.full}>
                <span>Headline</span>
                <textarea defaultValue={landing.content.headline} maxLength={180} name="headline" required rows={2} />
              </label>
              <label className={styles.full}>
                <span>Subheadline</span>
                <textarea
                  defaultValue={landing.content.subheadline || ''}
                  maxLength={360}
                  name="subheadline"
                  rows={3}
                />
              </label>
              {[0, 1, 2].map((index) => (
                <label key={index}>
                  <span>Reason to book {index + 1}</span>
                  <input defaultValue={bullets[index] || ''} maxLength={180} name={`bullet${index + 1}`} />
                </label>
              ))}
            </div>
          </section>

          <section className={styles.panel}>
            <div className={styles.panelHeader}>
              <div>
                <h2>Main button</h2>
              </div>
              <p>Choose what happens when a visitor presses the button.</p>
            </div>
            <div className={styles.fields}>
              <label>
                <span>Button text</span>
                <input
                  defaultValue={landing.content.primaryCtaLabel}
                  maxLength={80}
                  name="primaryCtaLabel"
                  required
                />
              </label>
              <label>
                <span>Button opens</span>
                <select defaultValue={landing.content.ctaSurface} name="ctaSurface">
                  {ctaOptions.map(([value, label]) => (
                    <option key={value} value={value}>{label}</option>
                  ))}
                </select>
              </label>
              <label className={styles.full}>
                <span>Other website address <small>Only used with &quot;Go to another website&quot;</small></span>
                <input
                  defaultValue={landing.content.ctaExternalUrl || ''}
                  maxLength={2048}
                  name="ctaExternalUrl"
                  placeholder="https://"
                  type="url"
                />
              </label>
            </div>
          </section>

          <section className={styles.panel}>
            <div className={styles.panelHeader}>
              <div>
                <h2>Approval and search</h2>
              </div>
              <p>Approved pages go live at the next deploy.</p>
            </div>
            <div className={styles.checks}>
              <label>
                <input defaultChecked={landing.published === true} name="published" type="checkbox" />
                <span><strong>Approved</strong><small>Goes live at the next deploy.</small></span>
              </label>
              <label>
                <input
                  defaultChecked={landing.includeInSitemap !== false}
                  name="includeInSitemap"
                  type="checkbox"
                />
                <span><strong>Let search engines find it</strong><small>Adds the page to the sitemap.</small></span>
              </label>
            </div>
            <div className={styles.fields}>
              <label>
                <span>Title in search results</span>
                <input defaultValue={landing.seo.metaTitle} maxLength={90} name="metaTitle" required />
              </label>
              <label>
                <span>Search visibility</span>
                <select defaultValue={landing.seo.robots || 'index,follow'} name="robots">
                  <option value="index,follow">Show in search results</option>
                  <option value="noindex,follow">Hide from search results</option>
                </select>
              </label>
              <label className={styles.full}>
                <span>Description in search results</span>
                <textarea
                  defaultValue={landing.seo.metaDescription}
                  maxLength={220}
                  name="metaDescription"
                  required
                  rows={3}
                />
              </label>
              <label className={styles.full}>
                <span>Image when shared (path starting /assets/)</span>
                <input defaultValue={landing.seo.ogImage} maxLength={512} name="ogImage" required />
              </label>
            </div>
          </section>

          <footer className={styles.actions}>
            <div>
              <strong>Save before you leave this page</strong>
              <span>Preview shows the last saved version.</span>
            </div>
            <div>
              <button name="intent" type="submit" value="save">Save changes</button>
              <button className={styles.primary} name="intent" type="submit" value="preview">
                Save and preview
              </button>
            </div>
          </footer>
        </form>
      </section>
    </main>
  );
}
