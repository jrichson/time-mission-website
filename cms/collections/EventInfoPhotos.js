import path from 'path';

import {
  EVENT_FIELD,
  VENUE_FIELD,
  canOpenEventInfo,
  guardEventInfoVenue,
  ownVenueEventInfo,
} from '../lib/event-info-access.js';
import { EVENT_INFO_PHOTOS_COLLECTION, PHOTO_TYPES } from '../lib/event-info.js';

const mediaDir = process.env.PAYLOAD_MEDIA_DIR?.trim() || path.resolve(process.cwd(), 'media');

// Photos sent with event info. Kept apart from the Image Library, which anyone can
// read: these can show children, so only the venue and Time Mission can open them.
export const EventInfoPhotos = {
  slug: EVENT_INFO_PHOTOS_COLLECTION,
  labels: { singular: 'Event info photo', plural: 'Event info photos' },
  admin: {
    group: 'Venue information',
    description: 'Photos venues send with their event info. Private, and never shown on the website.',
  },
  access: {
    admin: canOpenEventInfo,
    create: canOpenEventInfo,
    // A venue can take back its own photo, for example when a parent changes their mind.
    delete: ownVenueEventInfo,
    read: ownVenueEventInfo,
    update: () => false,
  },
  upload: {
    crop: false,
    focalPoint: false,
    mimeTypes: PHOTO_TYPES,
    staticDir: path.join(mediaDir, 'event-info'),
  },
  fields: [
    VENUE_FIELD,
    EVENT_FIELD,
    { name: 'caption', type: 'text', maxLength: 240, label: 'What the photos show' },
    {
      name: 'permission',
      type: 'checkbox',
      defaultValue: false,
      label: 'Permission to use',
      validate: (value) => (value === true ? true : 'Confirm that you have permission to use these photos.'),
    },
  ],
  hooks: { beforeChange: [guardEventInfoVenue] },
};
