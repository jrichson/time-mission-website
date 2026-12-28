import { isAdminOrEditor } from './Users.js';
import { markCmsDeployNeeded } from '../lib/cms-deploy-gate.js';
import { LOCATION_DETAIL_OPTIONS, LOCATION_HOUR_DAYS, LOCATION_MISSION_OPTIONS } from '../lib/location-details-options.js';
import {
  NEEDS_REVIEW_FIELD,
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

const TIME_24_HOUR_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;
const GROUP_FORM_KEY_PATTERN = /^[a-z0-9-]+$/;
const INTERNAL_PUBLIC_PATH_PATTERN = /^\/[a-z0-9-]+(?:\/[a-z0-9-]+)*$/;
const CALENDAR_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function isCmsAdmin(user) {
  return user?.collection === 'users' && user?.role === 'admin';
}

function canManageLocationDetails({ req: { user } }) {
  if (!user || user.collection !== 'users') return false;

  return isAdminOrEditor(user);
}

function canOpenLocationDetails({ req }) {
  return canManageLocationDetails({ req }) || isVenueManager(req.user);
}

// Venue managers read and update only the venues assigned to them.
function readLocationDetails({ req }) {
  if (canManageLocationDetails({ req })) return true;
  if (isVenueManager(req.user)) return venueWhere(req.user, 'locationSlug');

  return { published: { equals: true } };
}

function updateLocationDetails({ req }) {
  if (canManageLocationDetails({ req })) return true;
  if (venueManagerCan(req.user, 'hours') || venueManagerCan(req.user, 'bookingLinks')) {
    return venueWhere(req.user, 'locationSlug');
  }

  return false;
}

// Hours: everyone who can update the record, except venue managers the owner
// switched off. Payload keeps the stored value for a field the user can't write.
function canWriteHours({ req }) {
  return !isVenueManager(req.user) || venueManagerCan(req.user, 'hours');
}

// Booking and visitor links: admins, and venue managers the owner allowed.
function canWriteBookingLinks({ req: { user } }) {
  return isCmsAdmin(user) || venueManagerCan(user, 'bookingLinks');
}

// Backstop for the where clause above: a venue manager save must stay on one
// of their venues, and it is flagged so the owner reviews it before deploy.
// Published stays as it was (venue managers cannot change it), so the owner's
// deploy is the approval step for hours.
function guardVenueManagerLocationSave({ data, operation, originalDoc, req }) {
  if (!isVenueManager(req.user)) return data;

  const stored = operation === 'update' ? originalDoc : null;
  if (!stored || !managesAllVenues(req.user, [stored.locationSlug])) {
    throw venueScopeError('You can only change the venues assigned to you.');
  }

  return { ...data, needsReview: true };
}

function canCreateOrDeleteLocationDetails({ req: { user } }) {
  return isCmsAdmin(user);
}

function validateOptionalTime(value) {
  if (value == null || value === '') return true;
  if (typeof value !== 'string') return 'Use 24-hour HH:mm, for example 09:00 or 23:30.';

  return TIME_24_HOUR_PATTERN.test(value.trim()) || 'Use 24-hour HH:mm, for example 09:00 or 23:30.';
}

function validateCalendarDate(value) {
  const cleaned = typeof value === 'string' ? value.trim() : '';
  if (!CALENDAR_DATE_PATTERN.test(cleaned)) return 'Use YYYY-MM-DD, for example 2026-09-07.';

  const parsed = new Date(`${cleaned}T00:00:00.000Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === cleaned
    ? true
    : 'Use a real calendar date in YYYY-MM-DD format.';
}

function validateSpecialSource(value) {
  if (value == null || value === '') return true;
  return value === 'cms' || value === 'yext' || 'Use cms or yext.';
}

function validateYextEntityId(value, { siblingData } = {}) {
  const cleaned = typeof value === 'string' ? value.trim() : '';
  if (siblingData?.syncHours && !cleaned) return 'Add the Yext location ID, or turn off Take hours from Yext.';
  if (/[\u0000-\u001f]/.test(cleaned)) return 'Use the ID exactly as Yext shows it.';
  return true;
}

function validateOptionalHttpsUrl(value) {
  if (value == null || value === '') return true;
  if (typeof value !== 'string') return 'Use a credential-free https:// URL.';

  const cleaned = value.trim();
  if (!cleaned) return true;
  if (cleaned.length > 2048 || /[<>"'\\\s]/.test(cleaned)) return 'Use a credential-free https:// URL.';

  let url;
  try {
    url = new URL(cleaned);
  } catch {
    return 'Use a credential-free https:// URL.';
  }

  if (url.protocol !== 'https:') return 'External links must use https://.';
  if (url.username || url.password) return 'External links must not include credentials.';

  return true;
}

function validateRequiredGroupFormUrl(value) {
  if (value == null || String(value).trim() === '') {
    return 'Add a same-site /path or credential-free https:// URL.';
  }

  const cleaned = String(value).trim();
  if (INTERNAL_PUBLIC_PATH_PATTERN.test(cleaned)) return true;

  const result = validateOptionalHttpsUrl(cleaned);
  return result === true ? true : 'Use a same-site /path or credential-free https:// URL.';
}

function validateGroupFormKey(value) {
  const cleaned = typeof value === 'string' ? value.trim() : '';
  if (!cleaned) return 'Add the group form key, such as default or bachelor-ette.';

  return GROUP_FORM_KEY_PATTERN.test(cleaned) || 'Use lowercase kebab-case, such as bachelor-ette.';
}

function validateHoursLabel(value, { siblingData } = {}) {
  const label = typeof value === 'string' ? value.trim() : '';
  const hasTime = Boolean(String(siblingData?.open ?? '').trim() || String(siblingData?.close ?? '').trim());
  if (hasTime && !label) return 'Add display text when open or close times are set.';

  return true;
}

function dayHoursField(day) {
  return {
    name: day.name,
    type: 'group',
    label: day.label,
    admin: {
      description: 'Display text is public. Open and close times use 24-hour HH:mm for open-now calculations.',
    },
    fields: [
      {
        name: 'label',
        type: 'text',
        maxLength: 80,
        admin: {
          description: 'Public display text. Examples: 12pm - 9pm, Temporarily closed, or Closed.',
        },
        validate: validateHoursLabel,
      },
      {
        type: 'row',
        fields: [
          {
            name: 'open',
            type: 'text',
            maxLength: 5,
            admin: { description: 'Optional 24-hour opening time, such as 12:00.' },
            validate: validateOptionalTime,
          },
          {
            name: 'close',
            type: 'text',
            maxLength: 5,
            admin: { description: 'Optional 24-hour closing time, such as 21:00 or 00:00.' },
            validate: validateOptionalTime,
          },
        ],
      },
    ],
  };
}

export const LocationDetails = {
  slug: 'location-details',
  labels: {
    singular: 'Location',
    plural: 'Locations',
  },
  admin: {
    group: 'Website Content',
    useAsTitle: 'title',
    defaultColumns: ['title', 'locationSlug', 'published', 'updatedAt'],
    components: {
      beforeList: ['/components/AdminCollectionGuides.tsx#LocationDetailsGuide'],
    },
    description:
      'Public address, hours, booking links, and mission availability for existing locations.',
  },
  versions: VERSION_HISTORY,
  access: {
    readVersions: canReadHistory,
    admin: canOpenLocationDetails,
    read: readLocationDetails,
    create: canCreateOrDeleteLocationDetails,
    update: updateLocationDetails,
    delete: canCreateOrDeleteLocationDetails,
  },
  fields: [
    {
      type: 'row',
      fields: [
        {
          name: 'title',
          type: 'text',
          required: true,
          maxLength: 120,
          access: { update: notVenueManager },
          admin: { description: 'Editor label only. Visitors will not see this title.' },
        },
        {
          name: 'locationSlug',
          type: 'select',
          required: true,
          unique: true,
          label: 'Existing location',
          options: LOCATION_DETAIL_OPTIONS,
          access: {
            update: ({ req: { user } }) => isCmsAdmin(user),
          },
          admin: {
            description:
              'The public location this information belongs to. Only an administrator can change it.',
          },
        },
      ],
    },
    {
      name: 'published',
      type: 'checkbox',
      defaultValue: true,
      label: 'Approved',
      access: { update: notVenueManager },
      admin: {
        position: 'sidebar',
        components: {
          Cell: '/components/AdminListCells.tsx#PublishedStatusCell',
        },
        description:
          'Approved changes go live at the next deploy, when the public site rebuilds.',
      },
    },
    NEEDS_REVIEW_FIELD,
    EDITED_BY_FIELD,
    {
      type: 'tabs',
      tabs: [
        {
          label: 'Address',
          description: 'Update the public address. The directions link is created from these fields.',
          fields: [
            {
              name: 'address',
              type: 'group',
              label: 'Public address',
              access: { update: notVenueManager },
              admin: {
                description: 'Booking and inquiry destinations are under the Booking & forms tab.',
              },
              fields: [
                {
                  type: 'row',
                  fields: [
                    {
                      name: 'line1',
                      type: 'text',
                      maxLength: 160,
                      label: 'Address line 1',
                    },
                    {
                      name: 'line2',
                      type: 'text',
                      maxLength: 120,
                      label: 'Address line 2',
                    },
                  ],
                },
                {
                  type: 'row',
                  fields: [
                    {
                      name: 'city',
                      type: 'text',
                      required: true,
                      maxLength: 120,
                    },
                    {
                      name: 'state',
                      type: 'text',
                      maxLength: 80,
                      label: 'State / province',
                    },
                    {
                      name: 'zip',
                      type: 'text',
                      maxLength: 32,
                      label: 'ZIP / postal code',
                    },
                    {
                      name: 'country',
                      type: 'text',
                      required: true,
                      maxLength: 80,
                    },
                  ],
                },
              ],
            },
          ],
        },
        {
          label: 'Hours',
          description: 'Update the text visitors see for each day.',
          fields: [
            {
              name: 'hours',
              type: 'group',
              label: 'Public hours',
              access: { update: canWriteHours },
              admin: {
                description:
                  'Leave a day blank only when this location does not have public hours yet.',
              },
              fields: LOCATION_HOUR_DAYS.map(dayHoursField),
            },
            {
              name: 'specialHours',
              type: 'array',
              label: 'Holiday and special hours',
              access: { update: canWriteHours },
              labels: {
                singular: 'Special-hours date',
                plural: 'Special-hours dates',
              },
              maxRows: 32,
              admin: {
                description:
                  'Add a dated holiday or one-off exception. It appears before weekly hours and expires automatically after the venue-local date.',
              },
              fields: [
                {
                  type: 'row',
                  fields: [
                    {
                      name: 'date',
                      type: 'text',
                      required: true,
                      maxLength: 10,
                      label: 'Date (YYYY-MM-DD)',
                      validate: validateCalendarDate,
                    },
                    {
                      name: 'name',
                      type: 'text',
                      required: true,
                      maxLength: 80,
                      label: 'Public name',
                      admin: {
                        description:
                          'Example: Labor Day, or Mon, Dec 21. Dates and common holiday names are translated automatically; other text shows in English on translated pages.',
                      },
                    },
                  ],
                },
                {
                  name: 'label',
                  type: 'text',
                  required: true,
                  maxLength: 80,
                  label: 'Public hours text',
                  admin: {
                    description:
                      'Example: 10am - 10pm, Noon - Midnight, or Closed. These formats are translated automatically.',
                  },
                  validate: validateHoursLabel,
                },
                {
                  type: 'row',
                  fields: [
                    {
                      name: 'open',
                      type: 'text',
                      maxLength: 5,
                      label: 'Opening time',
                      admin: { description: 'Optional 24-hour time, such as 10:00.' },
                      validate: validateOptionalTime,
                    },
                    {
                      name: 'close',
                      type: 'text',
                      maxLength: 5,
                      label: 'Closing time',
                      admin: { description: 'Optional 24-hour time, such as 22:00.' },
                      validate: validateOptionalTime,
                    },
                  ],
                },
                {
                  name: 'source',
                  type: 'text',
                  defaultValue: 'cms',
                  maxLength: 8,
                  label: 'Added by',
                  admin: {
                    description: 'cms: typed in the CMS. yext: copied from Yext. At venues that take hours from Yext, the next sync removes any upcoming date Yext does not list.',
                    readOnly: true,
                  },
                  validate: validateSpecialSource,
                },
              ],
            },
            {
              name: 'yext',
              type: 'group',
              label: 'Hours from Yext',
              access: {
                read: ({ req: { user } }) => user?.collection === 'users',
                update: ({ req: { user } }) => isCmsAdmin(user),
              },
              admin: {
                description:
                  'Only administrators can change this. When on, Yext is the only source for weekly hours and upcoming holiday dates. They are copied here every few hours, dates Yext does not list are removed, and the site redeploys when they change.',
              },
              fields: [
                {
                  type: 'row',
                  fields: [
                    {
                      name: 'syncHours',
                      type: 'checkbox',
                      defaultValue: false,
                      label: 'Take hours from Yext',
                    },
                    {
                      name: 'entityId',
                      type: 'text',
                      maxLength: 120,
                      label: 'Yext location ID',
                      admin: { description: 'The entity ID in Yext, such as Orland Park TM.' },
                      validate: validateYextEntityId,
                    },
                  ],
                },
              ],
            },
          ],
        },
        {
          label: 'Booking & forms',
          description: 'Administrative settings for public booking, gift card, waiver, and group inquiry links.',
          fields: [
            {
              name: 'externalLinks',
              type: 'group',
              label: 'Booking and visitor links',
              access: {
                update: canWriteBookingLinks,
              },
              admin: {
                description:
                  'Only administrators, and venue managers the owner allows, can change these destinations. A venue manager change waits for review.',
              },
              fields: [
                {
                  type: 'row',
                  fields: [
                    {
                      name: 'bookingUrl',
                      type: 'text',
                      maxLength: 2048,
                      label: 'Ticket booking URL',
                      admin: {
                        description:
                          'Primary ticket checkout. For Roller locations, this is also used when the Roller override is blank.',
                      },
                      validate: validateOptionalHttpsUrl,
                    },
                    {
                      name: 'rollerCheckoutUrl',
                      type: 'text',
                      maxLength: 2048,
                      label: 'Roller checkout override',
                      admin: {
                        description: 'Optional. Leave blank when it should match the ticket booking URL.',
                      },
                      validate: validateOptionalHttpsUrl,
                    },
                  ],
                },
                {
                  type: 'row',
                  fields: [
                    {
                      name: 'giftCardUrl',
                      type: 'text',
                      maxLength: 2048,
                      label: 'Gift card URL',
                      validate: validateOptionalHttpsUrl,
                    },
                    {
                      name: 'waiverUrl',
                      type: 'text',
                      maxLength: 2048,
                      label: 'Waiver URL',
                      validate: validateOptionalHttpsUrl,
                    },
                  ],
                },
                {
                  name: 'externalUrl',
                  type: 'text',
                  maxLength: 2048,
                  label: 'External location page URL',
                  admin: {
                    description:
                      'Use only when this location sends visitors to another public website, such as timemission.eu.',
                  },
                  validate: validateOptionalHttpsUrl,
                },
              ],
            },
            {
              name: 'groupFormUrls',
              type: 'array',
              maxRows: 20,
              labels: { singular: 'Group inquiry destination', plural: 'Group inquiry destinations' },
              access: {
                update: ({ req: { user } }) => isCmsAdmin(user),
              },
              admin: {
                description:
                  'Only administrators can change these destinations. Use a group type such as default, birthdays, corporate, or field-trips.',
              },
              fields: [
                {
                  name: 'formKey',
                  type: 'text',
                  required: true,
                  maxLength: 80,
                  label: 'Group type',
                  admin: {
                    description: 'Lowercase words with hyphens, such as field-trips.',
                  },
                  validate: validateGroupFormKey,
                },
                {
                  name: 'url',
                  type: 'text',
                  required: true,
                  maxLength: 2048,
                  label: 'Form destination',
                  validate: validateRequiredGroupFormUrl,
                },
              ],
            },
          ],
        },
        {
          label: 'Mission availability',
          description: 'Hide mission portals that are not available at this location.',
          fields: [
            {
              name: 'hiddenMissionIds',
              type: 'array',
              access: { update: notVenueManager },
              maxRows: LOCATION_MISSION_OPTIONS.length,
              label: 'Unavailable missions',
              labels: { singular: 'Unavailable mission', plural: 'Unavailable missions' },
              admin: {
                description:
                  'Selected missions are hidden from this location after deploy. Leave empty to show every mission.',
              },
              fields: [
                {
                  name: 'missionId',
                  type: 'select',
                  required: true,
                  label: 'Mission',
                  options: LOCATION_MISSION_OPTIONS,
                },
              ],
            },
          ],
        },
      ],
    },
  ],
  hooks: {
    beforeChange: [ensureBaselineVersion('location-details'), stampEditor, guardVenueManagerLocationSave],
    afterChange: [
      ({ doc, previousDoc, req }) =>
        markCmsDeployNeeded({ action: 'change', collection: 'location-details', doc, previousDoc, req }),
      notifyReviewNeeded('location-details'),
    ],
    afterDelete: [
      ({ doc, req }) => markCmsDeployNeeded({ action: 'delete', collection: 'location-details', doc, req }),
    ],
  },
};
