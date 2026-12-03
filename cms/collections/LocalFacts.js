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
import { LOCATION_DETAIL_OPTIONS } from '../lib/location-details-options.js';
import {
  FACT_LANGUAGES,
  factMaxLength,
  LANDMARK_MAX_LENGTH,
  LOCAL_FACTS_COLLECTION,
  MAX_NEARBY_TOWNS,
  TEXT_FACTS,
} from '../lib/local-facts.js';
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
function readLocalFacts({ req: { user } }) {
  if (isStaff(user)) return true;
  if (isVenueManager(user)) return venueWhere(user, 'locationSlug');
  return { published: { equals: true } };
}

// Admins and editors change any venue. Venue managers change their own venues,
// and only when the owner switched on Local facts for them.
function updateLocalFacts({ req: { user } }) {
  if (isStaff(user)) return true;
  if (venueManagerCan(user, 'localFacts')) return venueWhere(user, 'locationSlug');
  return false;
}

function canOpenLocalFacts({ req: { user } }) {
  return isStaff(user) || venueManagerCan(user, 'localFacts');
}

// One record per venue. Only admins add or remove them.
function createOrDeleteLocalFacts({ req: { user } }) {
  return isCmsAdmin(user);
}

// A venue manager save must stay on their venue and always waits for review.
// Approved stays as stored (they cannot change it), so the live facts stay up
// until the owner approves the change.
function guardVenueManagerFactsSave({ data, operation, originalDoc, req }) {
  if (!isVenueManager(req.user)) return data;

  const stored = operation === 'update' ? originalDoc : null;
  if (!stored || !managesAllVenues(req.user, [stored.locationSlug])) {
    throw venueScopeError('You can only change local facts for the venues assigned to you.');
  }
  return { ...data, needsReview: true };
}

function factValidator(maxLength) {
  return (value) => {
    if (value == null || value === '') return true;
    if (typeof value !== 'string') return 'Use plain text.';
    if (/[<>]/.test(value)) return 'Use plain text without < or >.';
    const length = value.trim().length;
    return length <= maxLength || `Keep it to ${maxLength} characters (it has ${length}).`;
  };
}

function textFactField({ example, label, name }) {
  return {
    name,
    type: 'group',
    label,
    admin: {
      description: `One or two short sentences, up to ${factMaxLength(name)} characters. Example: ${example} Leave blank to leave it off the page.`,
    },
    fields: [
      {
        name: 'text',
        type: 'text',
        label: 'English',
        maxLength: factMaxLength(name),
        validate: factValidator(factMaxLength(name)),
      },
      ...FACT_LANGUAGES.map(({ code, label: language }) => ({
        name: code,
        type: 'text',
        label: language,
        maxLength: factMaxLength(name, code),
        validate: factValidator(factMaxLength(name, code)),
        admin: {
          description: `Optional. Left blank, the ${language} page shows the English.`,
        },
      })),
    ],
  };
}

export const LocalFacts = {
  slug: LOCAL_FACTS_COLLECTION,
  labels: {
    singular: 'Local facts',
    plural: 'Local facts',
  },
  admin: {
    group: 'Website Content',
    useAsTitle: 'locationSlug',
    defaultColumns: ['locationSlug', 'published', 'updatedAt'],
    description:
      'Short visitor facts for each venue page: where it is, parking, getting there, who comes and a local tip.',
  },
  versions: VERSION_HISTORY,
  access: {
    admin: canOpenLocalFacts,
    create: createOrDeleteLocalFacts,
    delete: createOrDeleteLocalFacts,
    read: readLocalFacts,
    readVersions: canReadHistory,
    update: updateLocalFacts,
  },
  fields: [
    {
      name: 'locationSlug',
      type: 'select',
      required: true,
      unique: true,
      label: 'Venue',
      options: LOCATION_DETAIL_OPTIONS,
      access: {
        update: ({ req: { user } }) => isCmsAdmin(user),
      },
    },
    {
      name: 'published',
      type: 'checkbox',
      defaultValue: true,
      label: 'Approved',
      access: { create: notVenueManager, update: notVenueManager },
      admin: {
        position: 'sidebar',
        description: 'Approved changes go live at the next deploy, when the public site rebuilds.',
      },
    },
    NEEDS_REVIEW_FIELD,
    EDITED_BY_FIELD,
    {
      name: 'landmark',
      type: 'text',
      label: 'Landmark',
      maxLength: LANDMARK_MAX_LENGTH,
      validate: factValidator(LANDMARK_MAX_LENGTH),
      admin: {
        description:
          'The named place people know the venue by, such as Manassas Mall or Center City. Used in search and AI answers.',
      },
    },
    {
      name: 'landmarkIsInside',
      type: 'checkbox',
      defaultValue: false,
      label: 'The venue is inside this place',
      admin: {
        description: 'Tick for a mall or complex the venue is inside. Leave unticked for a neighbourhood or nearby place.',
      },
    },
    ...TEXT_FACTS.map(textFactField),
    {
      name: 'nearbyTowns',
      type: 'array',
      label: 'Nearby towns and areas',
      maxRows: MAX_NEARBY_TOWNS,
      labels: { singular: 'Town or area', plural: 'Towns and areas' },
      admin: {
        description: 'Places guests come from, such as Manassas Park or Prince William County. Used in search data.',
      },
      fields: [
        {
          name: 'name',
          type: 'text',
          required: true,
          maxLength: LANDMARK_MAX_LENGTH,
          validate: factValidator(LANDMARK_MAX_LENGTH),
        },
      ],
    },
  ],
  hooks: {
    beforeChange: [ensureBaselineVersion(LOCAL_FACTS_COLLECTION), stampEditor, guardVenueManagerFactsSave],
    afterChange: [
      ({ doc, previousDoc, req }) =>
        markCmsDeployNeeded({ action: 'change', collection: LOCAL_FACTS_COLLECTION, doc, previousDoc, req }),
      notifyReviewNeeded(LOCAL_FACTS_COLLECTION),
    ],
    afterDelete: [
      ({ doc, req }) => markCmsDeployNeeded({ action: 'delete', collection: LOCAL_FACTS_COLLECTION, doc, req }),
    ],
  },
};
