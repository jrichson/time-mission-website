import { isAdminOrEditor } from './Users.js';
import {
  FixedToolbarFeature,
  UploadFeature,
  lexicalEditor,
} from '@payloadcms/richtext-lexical';
import { markCmsDeployNeeded } from '../lib/cms-deploy-gate.js';
import { LOCATION_DETAIL_OPTIONS } from '../lib/location-details-options.js';
import {
  NEEDS_REVIEW_FIELD,
  findDocWithoutAccess,
  isVenueManager,
  managesAllVenues,
  notVenueManager,
  venueManagerCan,
  venueScopeError,
  venueWhere,
} from '../lib/venue-scope.js';
import {
  EDITED_BY_FIELD,
  VERSION_HISTORY,
  canReadHistory,
  ensureBaselineVersion,
  stampEditor,
} from '../lib/change-tracking.js';
import { DEFAULT_LANDING_HERO_IMAGE, validateOptionalPublicAssetPath } from '../lib/media-library.js';
import { notifyReviewNeeded } from '../lib/cms-notify.js';

const slugRegex = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const reservedBlogSlugs = new Set(LOCATION_DETAIL_OPTIONS.map((option) => option.value));
const POST_TYPE_ARTICLE = 'article';
const POST_TYPE_EXTERNAL = 'external';

function canManageBlogPosts({ req: { user } }) {
  if (!user || user.collection !== 'users') return false;

  return isAdminOrEditor(user);
}

function canOpenBlogPosts({ req }) {
  return canManageBlogPosts({ req }) || isVenueManager(req.user);
}

// Venue managers see and edit only posts filed under their venues.
function readBlogPosts({ req }) {
  if (canManageBlogPosts({ req })) return true;
  if (isVenueManager(req.user)) return venueWhere(req.user, 'locationSlug');

  return { published: { equals: true } };
}

function createBlogPosts({ req }) {
  return canManageBlogPosts({ req }) || venueManagerCan(req.user, 'blog');
}

function updateBlogPosts({ req }) {
  if (canManageBlogPosts({ req })) return true;
  if (venueManagerCan(req.user, 'blog')) return venueWhere(req.user, 'locationSlug');

  return false;
}

// Venue managers may delete only their own drafts, never a published post.
async function deleteBlogPosts({ id, req }) {
  if (canManageBlogPosts({ req })) return true;
  if (!venueManagerCan(req.user, 'blog')) return false;

  const venues = venueWhere(req.user, 'locationSlug');
  if (!venues) return false;
  if (id == null) return { and: [venues, { published: { not_equals: true } }] };

  const stored = await findDocWithoutAccess(req, 'blog-posts', id);
  return managesAllVenues(req.user, [stored?.locationSlug]) && stored.published !== true;
}

// Backstop for every venue manager save: the post must stay on one of their
// venues, and it is flagged for review so the owner approves it before the
// change can go live.
function guardVenueManagerBlogSave({ data, operation, originalDoc, req }) {
  if (!isVenueManager(req.user)) return data;

  const stored = operation === 'update' ? originalDoc : null;
  if (stored && !managesAllVenues(req.user, [stored.locationSlug])) {
    throw venueScopeError('You can only change blog posts for the venues assigned to you.');
  }

  const locationSlug = data?.locationSlug ?? stored?.locationSlug;
  if (!managesAllVenues(req.user, [locationSlug])) {
    throw venueScopeError('Choose one of the venues assigned to you for this post.');
  }

  // An approved post stays approved, so its live version stays up and deploys
  // wait for the owner's review (see pendingReviewCount). A new post starts as
  // an unapproved draft, outside the Press Room.
  return {
    ...data,
    needsReview: true,
    published: stored ? stored.published === true : false,
    showInPressRoom: stored ? stored.showInPressRoom === true : false,
  };
}

async function guardVenueManagerBlogDelete({ id, req }) {
  if (!isVenueManager(req.user)) return;

  const stored = await findDocWithoutAccess(req, 'blog-posts', id);
  if (!managesAllVenues(req.user, [stored?.locationSlug]) || stored.published === true) {
    throw venueScopeError('You can only delete unpublished drafts for your venues.');
  }
}

function validateBlogSlug(val) {
  if (typeof val !== 'string' || !slugRegex.test(val.trim())) {
    return 'Slug must use lowercase words and hyphens, such as houston-opening-notes.';
  }
  if (reservedBlogSlugs.has(val.trim())) {
    return 'Use a non-location slug. Location blog indexes already use /blog/{location}.';
  }
  return true;
}

function validateOptionalHttpsUrl(value) {
  if (value == null || String(value).trim() === '') return true;

  const cleaned = String(value).trim();
  if (cleaned.length > 2048 || /[<>"'\\\s]/.test(cleaned)) {
    return 'Use a credential-free https:// URL.';
  }

  let url;
  try {
    url = new URL(cleaned);
  } catch {
    return 'Use a credential-free https:// URL.';
  }

  if (url.protocol !== 'https:' || url.username || url.password) {
    return 'Use a credential-free https:// URL.';
  }

  return true;
}

function validateExternalPostUrl(value, { data, siblingData } = {}) {
  const postType = data?.postType ?? siblingData?.postType;
  if (postType !== POST_TYPE_EXTERNAL) return validateOptionalHttpsUrl(value);
  const published = data?.published ?? siblingData?.published;
  if (published !== true && !String(value ?? '').trim()) return true;
  if (!String(value ?? '').trim()) return 'Add the external article or press release URL.';

  return validateOptionalHttpsUrl(value);
}

function validateBlogLocation(value, { data, siblingData } = {}) {
  const locationSlug = String(value || '').trim();
  if (reservedBlogSlugs.has(locationSlug)) return true;

  const showInPressRoom = data?.showInPressRoom ?? siblingData?.showInPressRoom;
  if (!locationSlug && showInPressRoom === true) return true;
  return 'Choose a location, or mark this as a company-wide Press Room post.';
}

function richTextHasText(value) {
  const children = value?.root?.children;
  if (!Array.isArray(children)) return false;

  const containsText = (node) => {
    if (typeof node?.text === 'string' && node.text.trim()) return true;
    return Array.isArray(node?.children) && node.children.some(containsText);
  };

  return children.some(containsText);
}

function validateArticleBody(value, { data, siblingData } = {}) {
  const postType = data?.postType ?? siblingData?.postType;
  if (postType === POST_TYPE_EXTERNAL) return true;
  const published = data?.published ?? siblingData?.published;
  if (published !== true && !richTextHasText(value)) return true;

  return richTextHasText(value) || 'Write the article body before publishing this post.';
}

const articleEditor = lexicalEditor({
  features: ({ defaultFeatures }) => [
    ...defaultFeatures,
    FixedToolbarFeature(),
    UploadFeature({
      enabledCollections: ['media'],
      maxDepth: 1,
      collections: {
        media: {
          fields: [
            {
              name: 'caption',
              type: 'text',
              maxLength: 240,
              label: 'Caption',
            },
          ],
        },
      },
    }),
  ],
});

export const BlogPosts = {
  slug: 'blog-posts',
  labels: {
    singular: 'Blog Post',
    plural: 'Blog Posts',
  },
  admin: {
    group: 'Website Content',
    useAsTitle: 'title',
    defaultColumns: ['title', 'locationSlug', 'published', 'publishDate', 'updatedAt'],
    components: {
      beforeList: ['/components/AdminCollectionGuides.tsx#BlogPostsGuide'],
    },
    preview: (data) => (data?.id ? `/preview/blog/${data.id}` : null),
    description:
      'Original Time Mission articles and Press Room shared links that go live after deploy.',
  },
  versions: VERSION_HISTORY,
  access: {
    readVersions: canReadHistory,
    admin: canOpenBlogPosts,
    read: readBlogPosts,
    create: createBlogPosts,
    update: updateBlogPosts,
    delete: deleteBlogPosts,
  },
  fields: [
    {
      name: 'published',
      type: 'checkbox',
      defaultValue: false,
      label: 'Approved',
      access: { create: notVenueManager, update: notVenueManager },
      admin: {
        position: 'sidebar',
        components: {
          Cell: '/components/AdminListCells.tsx#PublishedStatusCell',
        },
        description: 'Approved changes go live at the next deploy, when the public site rebuilds.',
      },
    },
    {
      name: 'includeInSitemap',
      type: 'checkbox',
      defaultValue: true,
      admin: {
        position: 'sidebar',
        description: 'Applies to original articles and shared links outside Press Room. In the News links are always omitted.',
      },
    },
    {
      name: 'showInPressRoom',
      type: 'checkbox',
      defaultValue: false,
      label: 'Show in Press Room',
      access: { create: notVenueManager, update: notVenueManager },
      admin: {
        position: 'sidebar',
        description:
          'If on, original articles appear under Press Releases and shared links appear under In the News after deploy.',
      },
    },
    NEEDS_REVIEW_FIELD,
    EDITED_BY_FIELD,
    {
      type: 'tabs',
      tabs: [
        {
          label: 'Write',
          description: 'Choose an original article or shared link, then add the public content.',
          fields: [
            {
              name: 'postType',
              type: 'radio',
              required: true,
              defaultValue: POST_TYPE_ARTICLE,
              label: 'Post type',
              options: [
                {
                  label: 'Original article',
                  value: POST_TYPE_ARTICLE,
                },
                {
                  label: 'Shared link',
                  value: POST_TYPE_EXTERNAL,
                },
              ],
              admin: {
                description:
                  'Original articles are published on Time Mission. Shared links shown in Press Room appear under In the News and open the source directly.',
              },
            },
            {
              type: 'row',
              fields: [
                {
                  name: 'title',
                  type: 'text',
                  required: true,
                  maxLength: 120,
                },
                {
                  name: 'slug',
                  type: 'text',
                  required: true,
                  unique: true,
                  index: true,
                  label: 'Post URL',
                  admin: {
                    description: 'The part after /blog/. Use lowercase words and hyphens.',
                  },
                  validate: validateBlogSlug,
                },
              ],
            },
            {
              type: 'row',
              fields: [
                {
                  name: 'locationSlug',
                  type: 'select',
                  label: 'Location',
                  options: LOCATION_DETAIL_OPTIONS,
                  admin: {
                    description: 'Original articles also appear on this location’s blog. Leave blank for company-wide Press Room content.',
                  },
                  validate: validateBlogLocation,
                },
                {
                  name: 'publishDate',
                  type: 'date',
                  required: true,
                  label: 'Publish date',
                  admin: {
                    date: { pickerAppearance: 'dayOnly' },
                  },
                },
              ],
            },
            {
              name: 'excerpt',
              type: 'richText',
              required: true,
              label: 'Short summary',
              admin: {
                description: 'Shown on blog lists. Keep it to one or two sentences.',
              },
            },
            {
              type: 'row',
              admin: {
                condition: (data) => data?.postType === POST_TYPE_EXTERNAL,
              },
              fields: [
                {
                  name: 'externalUrl',
                  type: 'text',
                  maxLength: 2048,
                  label: 'Article or press release URL',
                  admin: {
                    description: 'The public post will show this as a prominent embedded source card.',
                  },
                  validate: validateExternalPostUrl,
                },
                {
                  name: 'externalPublisher',
                  type: 'text',
                  maxLength: 120,
                  label: 'Publisher',
                  admin: {
                    description: 'Examples: PR Newswire, Chicago Tribune, or a partner organization.',
                  },
                },
              ],
            },
            {
              name: 'body',
              type: 'richText',
              label: 'Article',
              editor: articleEditor,
              admin: {
                condition: (data) => data?.postType !== POST_TYPE_EXTERNAL,
                description:
                  'Write and format the full article. Use the image button in the fixed toolbar to place uploaded images inside the story.',
              },
              validate: validateArticleBody,
            },
          ],
        },
        {
          label: 'Image & search',
          description: 'Keep the defaults unless this post needs a custom image or search preview.',
          fields: [
            {
              name: 'heroMedia',
              type: 'upload',
              relationTo: 'media',
              label: 'Hero image',
              admin: {
                description: 'Shown at the top of the post and on blog cards.',
              },
            },
            {
              name: 'heroImage',
              type: 'text',
              defaultValue: DEFAULT_LANDING_HERO_IMAGE,
              label: 'Legacy hero image path',
              admin: {
                description: 'Fallback for older posts. A selected hero image above takes priority.',
              },
              validate: validateOptionalPublicAssetPath,
            },
            {
              name: 'seo',
              type: 'group',
              label: 'Search and social preview',
              admin: {
                description: 'Optional overrides. Blank fields use the article title, summary, and hero image.',
              },
              fields: [
                {
                  name: 'metaTitle',
                  type: 'text',
                  maxLength: 90,
                  label: 'Search title',
                  admin: { description: 'Optional. Defaults to the post title.' },
                },
                {
                  name: 'metaDescription',
                  type: 'textarea',
                  maxLength: 220,
                  label: 'Search description',
                  admin: { description: 'Optional. Defaults to the short summary.' },
                },
                {
                  name: 'robots',
                  type: 'select',
                  defaultValue: 'index,follow',
                  access: { create: notVenueManager, update: notVenueManager },
                  label: 'Search visibility',
                  options: [
                    { label: 'Show in search results', value: 'index,follow' },
                    { label: 'Hide from search results', value: 'noindex,follow' },
                  ],
                },
                {
                  name: 'ogImage',
                  type: 'text',
                  label: 'Social image path',
                  admin: { description: 'Optional. Defaults to the hero image.' },
                  validate: validateOptionalPublicAssetPath,
                },
                {
                  name: 'twitterImage',
                  type: 'text',
                  label: 'X / Twitter image path',
                  admin: { description: 'Optional. Defaults to the social image.' },
                  validate: validateOptionalPublicAssetPath,
                },
              ],
            },
          ],
        },
      ],
    },
  ],
  hooks: {
    beforeChange: [ensureBaselineVersion('blog-posts'), stampEditor, guardVenueManagerBlogSave],
    beforeDelete: [guardVenueManagerBlogDelete],
    afterChange: [
      ({ doc, previousDoc, req }) =>
        markCmsDeployNeeded({ action: 'change', collection: 'blog-posts', doc, previousDoc, req }),
      notifyReviewNeeded('blog-posts'),
    ],
    afterDelete: [
      ({ doc, req }) => markCmsDeployNeeded({ action: 'delete', collection: 'blog-posts', doc, req }),
    ],
  },
};
