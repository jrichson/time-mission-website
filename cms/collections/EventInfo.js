import { EDITED_BY_FIELD, stampEditor } from '../lib/change-tracking.js';
import {
  EVENT_FIELD,
  VENUE_FIELD,
  canOpenEventInfo,
  deleteEventInfo,
  guardEventInfoVenue,
  ownVenueEventInfo,
} from '../lib/event-info-access.js';
import { EVENT_INFO_COLLECTION, answersProblem, eventInfoKey } from '../lib/event-info.js';

function withKey({ data, originalDoc }) {
  return {
    ...data,
    key: eventInfoKey(data?.locationSlug ?? originalDoc?.locationSlug, data?.page ?? originalDoc?.page),
  };
}

// One record per venue and event type. Private notes for Time Mission: not on the
// website, so there is no Approved box, review or deploy.
export const EventInfo = {
  slug: EVENT_INFO_COLLECTION,
  labels: { singular: 'Event info', plural: 'Event info' },
  admin: {
    group: 'Venue information',
    useAsTitle: 'key',
    description: 'What each venue tells Time Mission about its events. Private, and never shown on the website.',
  },
  access: {
    admin: canOpenEventInfo,
    create: canOpenEventInfo,
    delete: deleteEventInfo,
    read: ownVenueEventInfo,
    update: ownVenueEventInfo,
  },
  fields: [
    VENUE_FIELD,
    EVENT_FIELD,
    { name: 'key', type: 'text', unique: true, index: true, admin: { hidden: true } },
    EDITED_BY_FIELD,
    { name: 'answers', type: 'json', label: 'Answers', validate: (value) => answersProblem(value) ?? true },
  ],
  hooks: { beforeChange: [stampEditor, guardEventInfoVenue, withKey] },
};
