import { isAdminOrEditor } from './Users.js';
import { markCmsDeployNeeded } from '../lib/cms-deploy-gate.js';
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
import { notifyReviewNeeded } from '../lib/cms-notify.js';

const bannerTargetScopeOptions = [
  { label: 'All visitors', value: 'global' },
  { label: 'Regions', value: 'regions' },
  { label: 'Locations', value: 'locations' },
];
const bannerRegionOptions = [
  { label: 'United States', value: 'us' },
  { label: 'Europe', value: 'europe' },
];
const bannerLocationOptions = [
  { label: 'Time Mission Antwerp', value: 'antwerp' },
  { label: 'Time Mission Boston', value: 'boston' },
  { label: 'Time Mission Brussels', value: 'brussels' },
  { label: 'Time Mission Dallas', value: 'dallas' },
  { label: 'Time Mission Edison', value: 'edison' },
  { label: 'Time Mission Eindhoven', value: 'eindhoven' },
  { label: 'Time Mission Houston', value: 'houston' },
  { label: 'Time Mission Lincoln', value: 'lincoln' },
  { label: 'Time Mission Manassas', value: 'manassas' },
  { label: 'Time Mission Mount Prospect', value: 'mount-prospect' },
  { label: 'Time Mission Nashville', value: 'nashville' },
  { label: 'Time Mission Orland Park', value: 'orland-park' },
  { label: 'Time Mission Philadelphia', value: 'philadelphia' },
  { label: 'Time Mission West Nyack', value: 'west-nyack' },
];
const bannerTickerBehaviorOptions = [
  { label: 'Automatic (recommended)', value: 'auto' },
  { label: 'Keep centered', value: 'static' },
  { label: 'Scroll across the screen', value: 'animated' },
];

function canManageAnnouncementBanners({ req: { user } }) {
  if (!user || user.collection !== 'users') return false;

  return isAdminOrEditor(user);
}

function bannerTargetSlugs(doc) {
  if (!Array.isArray(doc?.targetLocations)) return [];

  return doc.targetLocations.map((row) => row?.locationSlug);
}

// A venue manager's banner must target only their venues: never all visitors,
// a whole region, or another venue alongside theirs.
function bannerIsWithinVenues(user, doc) {
  return doc?.targetScope === 'locations' && managesAllVenues(user, bannerTargetSlugs(doc));
}

function venueManagerBannerWhere(user) {
  const venues = venueWhere(user, 'targetLocations.locationSlug');
  if (!venues) return false;

  return { and: [{ targetScope: { equals: 'locations' } }, venues] };
}

function readAnnouncementBanners({ req }) {
  if (canManageAnnouncementBanners({ req })) return true;
  if (isVenueManager(req.user)) return venueManagerBannerWhere(req.user);

  return { published: { equals: true } };
}

function createAnnouncementBanners({ req }) {
  return canManageAnnouncementBanners({ req }) || venueManagerCan(req.user, 'announcements');
}

// With an id, check every target of the stored banner. A banner shared with a
// venue the manager does not run stays read-only to them.
async function updateAnnouncementBanners({ id, req }) {
  if (canManageAnnouncementBanners({ req })) return true;
  if (!venueManagerCan(req.user, 'announcements')) return false;
  if (id == null) return venueManagerBannerWhere(req.user);

  const stored = await findDocWithoutAccess(req, 'announcement-banners', id);
  return bannerIsWithinVenues(req.user, stored);
}

// Venue managers may delete only their own banners that are not published.
async function deleteAnnouncementBanners({ id, req }) {
  if (canManageAnnouncementBanners({ req })) return true;
  if (!venueManagerCan(req.user, 'announcements')) return false;
  if (id == null) {
    const where = venueManagerBannerWhere(req.user);
    return where ? { and: [where, { published: { not_equals: true } }] } : false;
  }

  const stored = await findDocWithoutAccess(req, 'announcement-banners', id);
  return bannerIsWithinVenues(req.user, stored) && stored.published !== true;
}

// Backstop for every venue manager save, including bulk updates: the stored
// banner and the result must both stay on their venues. The save is flagged
// for review. An approved banner stays approved, so its live version stays up,
// and deploys wait until the owner approves or reverts the change (see
// pendingReviewCount). A new banner starts unapproved.
function guardVenueManagerBannerSave({ data, operation, originalDoc, req }) {
  if (!isVenueManager(req.user)) return data;

  const stored = operation === 'update' ? originalDoc : null;
  if (stored && !bannerIsWithinVenues(req.user, stored)) {
    throw venueScopeError('You can only change announcements that target only your venues.');
  }

  const next = { ...stored, ...data };
  if (!bannerIsWithinVenues(req.user, next)) {
    throw venueScopeError('Choose Locations and target only the venues assigned to you.');
  }

  return { ...data, needsReview: true, published: stored ? stored.published === true : false };
}

async function guardVenueManagerBannerDelete({ id, req }) {
  if (!isVenueManager(req.user)) return;

  const stored = await findDocWithoutAccess(req, 'announcement-banners', id);
  if (!bannerIsWithinVenues(req.user, stored) || stored.published === true) {
    throw venueScopeError('You can only delete unpublished announcements for your venues.');
  }
}

function validateInternalOrHttpsUrl(val) {
  if (val == null || val === '') return true;
  if (typeof val !== 'string') return 'Link must be a clean internal path or an https URL';
  const s = val.trim();
  if (s.length > 2048 || /[<>"'\\\s]/.test(s)) return 'Link is invalid';

  if (/^\/$|^\/[a-z0-9]+(?:-[a-z0-9]+)*(?:\/[a-z0-9]+(?:-[a-z0-9]+)*)*$/.test(s)) return true;

  let url;
  try {
    url = new URL(s);
  } catch {
    return 'Link must be a clean internal path or an https URL';
  }

  if (url.protocol !== 'https:') return 'External links must use https';
  if (url.username || url.password) return 'External links must not include credentials';
  return true;
}

function validateEndDate(val, { siblingData } = {}) {
  if (val == null || val === '') return true;
  if (!siblingData?.startsAt) return true;

  const start = new Date(siblingData.startsAt).getTime();
  const end = new Date(val).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end)) return true;
  if (end <= start) return 'End date must be after the start date';
  return true;
}

export const AnnouncementBanners = {
  slug: 'announcement-banners',
  labels: {
    singular: 'Website Announcement',
    plural: 'Website Announcements',
  },
  admin: {
    group: 'Website Content',
    useAsTitle: 'title',
    defaultColumns: ['title', 'message', 'published', 'targetScope', 'updatedAt'],
    components: {
      beforeList: ['/components/AdminCollectionGuides.tsx#AnnouncementBannersGuide'],
    },
    description:
      'Short messages shown in the ticker at the top of the public website.',
  },
  versions: VERSION_HISTORY,
  access: {
    readVersions: canReadHistory,
    admin: createAnnouncementBanners,
    read: readAnnouncementBanners,
    create: createAnnouncementBanners,
    update: updateAnnouncementBanners,
    delete: deleteAnnouncementBanners,
  },
  fields: [
    {
      name: 'title',
      type: 'text',
      required: true,
      maxLength: 120,
      admin: { description: 'Editor label only. Visitors will not see this title.' },
    },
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
    NEEDS_REVIEW_FIELD,
    EDITED_BY_FIELD,
    {
      type: 'tabs',
      tabs: [
        {
          label: 'Message',
          description: 'Write the public message and choose how it moves.',
          fields: [
            {
              name: 'message',
              type: 'text',
              required: true,
              maxLength: 180,
              admin: {
                description: 'Public message. Keep it short enough to read at a glance.',
              },
            },
            {
              name: 'tickerBehavior',
              type: 'select',
              defaultValue: 'auto',
              required: true,
              label: 'Movement',
              options: bannerTickerBehaviorOptions,
              admin: {
                description:
                  'Automatic keeps short messages centered and scrolls longer messages.',
              },
            },
          ],
        },
        {
          label: 'Audience & schedule',
          description: 'Choose who sees the announcement and when it is eligible to appear.',
          fields: [
            {
              name: 'targetScope',
              type: 'select',
              defaultValue: 'global',
              required: true,
              label: 'Who should see it?',
              options: bannerTargetScopeOptions,
              admin: {
                components: {
                  Cell: '/components/AdminListCells.tsx#AnnouncementAudienceCell',
                },
                description: 'Use All visitors unless this message is specific to a region or location.',
              },
            },
            {
              name: 'targetRegions',
              type: 'array',
              labels: { singular: 'Target region', plural: 'Target regions' },
              admin: {
                condition: (_, siblingData) => siblingData?.targetScope === 'regions',
                description: 'The announcement appears only on pages for these regions.',
              },
              fields: [
                {
                  name: 'region',
                  type: 'select',
                  required: true,
                  options: bannerRegionOptions,
                },
              ],
            },
            {
              name: 'targetLocations',
              type: 'array',
              labels: { singular: 'Target location', plural: 'Target locations' },
              admin: {
                condition: (_, siblingData) => siblingData?.targetScope === 'locations',
                description: 'The announcement appears only on these location pages.',
              },
              fields: [
                {
                  name: 'locationSlug',
                  type: 'select',
                  required: true,
                  label: 'Location',
                  options: bannerLocationOptions,
                  // The default enum name for the version history table is
                  // longer than Postgres allows. Keep the live table's name.
                  enumName: ({ tableName }) =>
                    String(tableName).startsWith('_')
                      ? 'enum__announcement_banners_v_target_location_slug'
                      : 'enum_announcement_banners_target_locations_location_slug',
                },
              ],
            },
            {
              type: 'row',
              fields: [
                {
                  name: 'startsAt',
                  type: 'date',
                  label: 'Starts',
                  admin: {
                    date: { pickerAppearance: 'dayAndTime' },
                    description: 'Optional. Leave empty to start as soon as the site is deployed.',
                  },
                },
                {
                  name: 'endsAt',
                  type: 'date',
                  label: 'Ends',
                  admin: {
                    date: { pickerAppearance: 'dayAndTime' },
                    description: 'Optional. Leave empty for no scheduled end.',
                  },
                  validate: validateEndDate,
                },
              ],
            },
            {
              type: 'row',
              fields: [
                {
                  name: 'linkLabel',
                  type: 'text',
                  maxLength: 80,
                  label: 'Link text',
                  admin: { description: 'Optional. Example: Learn more.' },
                },
                {
                  name: 'linkUrl',
                  type: 'text',
                  maxLength: 2048,
                  label: 'Link destination',
                  admin: { description: 'Optional. Use a website path or secure https URL.' },
                  validate: validateInternalOrHttpsUrl,
                },
              ],
            },
          ],
        },
        {
          label: 'Advanced',
          description: 'Most announcements should keep the default priority.',
          fields: [
            {
              name: 'priority',
              type: 'number',
              defaultValue: 0,
              access: { create: notVenueManager, update: notVenueManager },
              label: 'Display priority',
              admin: {
                description:
                  'Higher numbers win when more than one announcement is active. Keep 0 unless an announcement must override another.',
              },
            },
          ],
        },
      ],
    },
  ],
  hooks: {
    beforeChange: [ensureBaselineVersion('announcement-banners'), stampEditor, guardVenueManagerBannerSave],
    beforeDelete: [guardVenueManagerBannerDelete],
    afterChange: [
      ({ doc, previousDoc, req }) =>
        markCmsDeployNeeded({ action: 'change', collection: 'announcement-banners', doc, previousDoc, req }),
      notifyReviewNeeded('announcement-banners'),
    ],
    afterDelete: [
      ({ doc, req }) => markCmsDeployNeeded({ action: 'delete', collection: 'announcement-banners', doc, req }),
    ],
  },
};
