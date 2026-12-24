// Who can see and change event info and its photos: admins and editors for every
// venue, and venue managers for their own venues once the owner switches it on.
// Nobody else, signed in or not, can read either collection.
import { isAdminOrEditor } from '../collections/Users.js';
import { isEventInfoVenue, eventInfoType } from './event-info.js';
import { isVenueManager, managesAllVenues, venueManagerCan, venueScopeError, venueWhere } from './venue-scope.js';

function isStaff(user) {
  return Boolean(user) && user.collection === 'users' && isAdminOrEditor(user);
}

export function canOpenEventInfo({ req: { user } }) {
  return isStaff(user) || venueManagerCan(user, 'eventInfo');
}

export function ownVenueEventInfo({ req: { user } }) {
  if (isStaff(user)) return true;
  if (venueManagerCan(user, 'eventInfo')) return venueWhere(user, 'locationSlug');
  return false;
}

export function deleteEventInfo({ req: { user } }) {
  return isStaff(user) && user.role === 'admin';
}

/** A venue manager's save must start and end on a venue they manage. */
export function guardEventInfoVenue({ data, operation, originalDoc, req }) {
  if (!isVenueManager(req.user)) return data;
  const slug = data?.locationSlug ?? originalDoc?.locationSlug;
  const venues = operation === 'update' ? [originalDoc?.locationSlug, slug] : [slug];
  if (!managesAllVenues(req.user, venues)) {
    throw venueScopeError('You can only change information for the venues assigned to you.');
  }
  return data;
}

// Plain text columns checked against the code lists, so a new venue or event type
// needs no migration here.
export const VENUE_FIELD = {
  name: 'locationSlug',
  type: 'text',
  required: true,
  index: true,
  label: 'Venue',
  validate: (value) => (isEventInfoVenue(value) ? true : 'Choose a venue.'),
};

export const EVENT_FIELD = {
  name: 'page',
  type: 'text',
  required: true,
  label: 'Event',
  validate: (value) => (eventInfoType(value) ? true : 'Choose an event type.'),
};
