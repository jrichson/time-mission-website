import { isAdminOrEditor } from './Users.js';
import { markCmsDeployNeeded } from '../lib/cms-deploy-gate.js';
import { notifyReviewNeeded } from '../lib/cms-notify.js';
import {
  EDITED_BY_FIELD,
  VERSION_HISTORY,
  canReadHistory,
  ensureBaselineVersion,
  stampEditor,
} from '../lib/change-tracking.js';
import { GROUP_PAGE_PHOTO_OPTIONS } from '../lib/group-page-photos.js';
import { LOCATION_DETAIL_OPTIONS } from '../lib/location-details-options.js';
import {
  GROUP_PAGE_TYPES,
  LOCAL_GROUP_PAGES_COLLECTION,
  NOTE_MAX_LENGTH,
  PAGE_LANGUAGES,
  pageKey,
  plainTextProblem,
  translatedMaxLength,
} from '../lib/local-group-pages.js';
import {
  NEEDS_REVIEW_FIELD,
  isVenueManager,
  managesAllVenues,
  notVenueManager,
  venueManagerCan,
  venueScopeError,
  venueWhere,
} from '../lib/venue-scope.js';

function isCmsAdmin(user) {
  return user?.collection === 'users' && user?.role === 'admin';
}

function isStaff(user) {
  return Boolean(user) && user.collection === 'users' && isAdminOrEditor(user);
}

// Venue managers see their own venues; the public site build reads approved records.
function readGroupPages({ req: { user } }) {
  if (isStaff(user)) return true;
  if (isVenueManager(user)) return venueWhere(user, 'locationSlug');
  return { published: { equals: true } };
}

// Admins and editors change any venue. Venue managers change their own venues,
// and only when the owner switched on Group pages for them.
function updateGroupPages({ req: { user } }) {
  if (isStaff(user)) return true;
  if (venueManagerCan(user, 'groupPages')) return venueWhere(user, 'locationSlug');
  return false;
}

function canOpenGroupPages({ req: { user } }) {
  return isStaff(user) || venueManagerCan(user, 'groupPages');
}

// Venue managers may start a page for their own venue (it waits for review).
function createGroupPages({ req: { user } }) {
  return isStaff(user) || venueManagerCan(user, 'groupPages');
}

function deleteGroupPages({ req: { user } }) {
  return isCmsAdmin(user);
}

// The unique key keeps one record per venue and page. A venue manager save must
// stay on their venue and always waits for review; Approved stays as stored.
function guardGroupPageSave({ data, operation, originalDoc, req }) {
  const slug = data?.locationSlug ?? originalDoc?.locationSlug;
  const page = data?.page ?? originalDoc?.page;
  const next = { ...data, key: pageKey(slug, page) };
  if (!isVenueManager(req.user)) return next;

  const venues = operation === 'update' ? [originalDoc?.locationSlug, slug] : [slug];
  if (!managesAllVenues(req.user, venues)) {
    throw venueScopeError('You can only change group pages for the venues assigned to you.');
  }
  return { ...next, needsReview: true, ...(operation === 'create' ? { published: false } : {}) };
}

function validator(maxLength) {
  return (value) => {
    if (value == null || value === '') return true;
    if (typeof value !== 'string') return 'Use plain text.';
    return plainTextProblem(value, maxLength) ?? true;
  };
}

function textBox({ name, label, maxLength, description }) {
  return {
    name,
    type: 'group',
    label,
    admin: description ? { description } : undefined,
    fields: [
      { name: 'text', type: 'text', label: 'English', maxLength, validate: validator(maxLength) },
      ...PAGE_LANGUAGES.map(({ code, label: language }) => ({
        name: code,
        type: 'text',
        label: language,
        maxLength: translatedMaxLength(maxLength),
        validate: validator(translatedMaxLength(maxLength)),
        admin: { description: `Optional. Left blank, the ${language} page shows the English.` },
      })),
    ],
  };
}

export const LocalGroupPages = {
  slug: LOCAL_GROUP_PAGES_COLLECTION,
  labels: {
    singular: 'Group page',
    plural: 'Group pages',
  },
  admin: {
    group: 'Website Content',
    useAsTitle: 'key',
    defaultColumns: ['locationSlug', 'page', 'published', 'updatedAt'],
    description:
      'A short note and hero photo for each venue\'s group pages. The rest of each page is the national page, with the venue\'s local facts answering its "varies by location" lines.',
  },
  versions: VERSION_HISTORY,
  access: {
    admin: canOpenGroupPages,
    create: createGroupPages,
    delete: deleteGroupPages,
    read: readGroupPages,
    readVersions: canReadHistory,
    update: updateGroupPages,
  },
  fields: [
    {
      name: 'locationSlug',
      type: 'select',
      required: true,
      label: 'Venue',
      options: LOCATION_DETAIL_OPTIONS,
      access: { update: ({ req: { user } }) => isCmsAdmin(user) },
    },
    {
      name: 'page',
      type: 'select',
      required: true,
      label: 'Page',
      options: GROUP_PAGE_TYPES.map(({ label, value }) => ({ label, value })),
      access: { update: ({ req: { user } }) => isCmsAdmin(user) },
    },
    {
      name: 'key',
      type: 'text',
      unique: true,
      index: true,
      admin: { hidden: true },
    },
    {
      name: 'published',
      type: 'checkbox',
      defaultValue: false,
      label: 'Approved',
      access: { create: notVenueManager, update: notVenueManager },
      admin: {
        position: 'sidebar',
        description: 'An approved note goes live at the next deploy.',
      },
    },
    NEEDS_REVIEW_FIELD,
    EDITED_BY_FIELD,
    textBox({
      name: 'note',
      label: 'Note',
      maxLength: NOTE_MAX_LENGTH,
      description:
        `Optional. One or two sentences, up to ${NOTE_MAX_LENGTH} characters, true of this event at this venue that the local facts and the national page do not already say.`,
    }),
    {
      name: 'heroPhoto',
      type: 'text',
      label: 'Hero photo',
      // Stored as text and checked against the approved list, so adding a photo
      // to cms/lib/group-page-photos.js needs no database change.
      validate: (value) =>
        value == null || value === '' || GROUP_PAGE_PHOTO_OPTIONS.some((option) => option.value === value)
          ? true
          : 'Choose one of the approved photos.',
      admin: {
        description: 'Optional. The large photo at the top of the page, from the approved set. Left blank, the page keeps its usual photo. The All groups page keeps its video.',
      },
    },
  ],
  hooks: {
    beforeChange: [ensureBaselineVersion(LOCAL_GROUP_PAGES_COLLECTION), stampEditor, guardGroupPageSave],
    afterChange: [
      ({ doc, previousDoc, req }) =>
        markCmsDeployNeeded({ action: 'change', collection: LOCAL_GROUP_PAGES_COLLECTION, doc, previousDoc, req }),
      notifyReviewNeeded(LOCAL_GROUP_PAGES_COLLECTION),
    ],
    afterDelete: [
      ({ doc, req }) => markCmsDeployNeeded({ action: 'delete', collection: LOCAL_GROUP_PAGES_COLLECTION, doc, req }),
    ],
  },
};
