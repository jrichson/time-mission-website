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
  ANSWER_MAX_LENGTH,
  GROUP_PAGE_TYPES,
  INTRO_MAX_LENGTH,
  LOCAL_GROUP_PAGES_COLLECTION,
  MAX_GROUP_SIZE_LIMIT,
  MAX_POINTS,
  MAX_QUESTIONS,
  PAGE_LANGUAGES,
  POINT_MAX_LENGTH,
  QUESTION_MAX_LENGTH,
  pageKey,
  plainTextProblem,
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
        maxLength,
        validate: validator(maxLength),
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
      'Local text for each venue\'s group pages: an intro, why groups pick the venue, and local questions.',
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
        description: 'Approved pages with an intro and at least two questions go live at the next deploy.',
      },
    },
    NEEDS_REVIEW_FIELD,
    EDITED_BY_FIELD,
    textBox({
      name: 'intro',
      label: 'Intro',
      maxLength: INTRO_MAX_LENGTH,
      description: 'Two or three sentences on what this kind of event is like at this venue.',
    }),
    {
      name: 'points',
      type: 'array',
      label: 'Why groups pick this venue',
      maxRows: MAX_POINTS,
      labels: { singular: 'Point', plural: 'Points' },
      fields: [textBox({ name: 'point', label: 'Point', maxLength: POINT_MAX_LENGTH })],
    },
    {
      name: 'questions',
      type: 'array',
      label: 'Local questions',
      maxRows: MAX_QUESTIONS,
      labels: { singular: 'Question', plural: 'Questions' },
      fields: [
        textBox({ name: 'question', label: 'Question', maxLength: QUESTION_MAX_LENGTH }),
        textBox({ name: 'answer', label: 'Answer', maxLength: ANSWER_MAX_LENGTH }),
      ],
    },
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
    {
      name: 'maxGroupSize',
      type: 'number',
      label: 'Largest group',
      min: 1,
      max: MAX_GROUP_SIZE_LIMIT,
      admin: { description: 'Optional. The most guests this venue hosts for this kind of event.' },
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
