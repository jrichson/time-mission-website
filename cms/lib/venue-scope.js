// Venue managers are owner-invited CMS accounts tied to one or more venues.
// What they may change is set per person by the owner (see VENUE_MANAGER_AREAS):
// hours, announcements targeted only at their venues, blog posts for their
// venues, and (off by default) their venues' booking and waiver links. They
// never approve: every save is flagged for review, and an approved item keeps
// its live version until the owner approves the change. The owner can also let
// a venue manager deploy, which publishes only content that is already approved.
//
// Page copy (landings, site pages, search previews) is off-limits. Venue-specific
// visitor facts (where it is, parking, getting there, nearby towns) live in the
// separate local-facts collection, scoped to a venue and off by default; open
// that, never the page collections.
import { APIError } from 'payload';

export const VENUE_MANAGER_ROLE = 'venue_manager';

export const NEEDS_REVIEW_FIELD = {
  name: 'needsReview',
  type: 'checkbox',
  defaultValue: false,
  label: 'Changed by a venue manager',
  admin: {
    position: 'sidebar',
    description:
      'Set automatically when a venue manager saves. Review the change, then clear this before you publish or deploy.',
  },
};

function isCmsUser(user) {
  return Boolean(user) && user.collection === 'users';
}

export function isVenueManager(user) {
  return isCmsUser(user) && user.role === VENUE_MANAGER_ROLE;
}

// Per-person switches the owner sets on People and access. Hours,
// announcements and blog posts default to on (a manager saved before the
// switches existed keeps today's access); booking links default to off.
export const VENUE_MANAGER_AREAS = {
  hours: { field: 'canEditHours', defaultOn: true },
  announcements: { field: 'canEditAnnouncements', defaultOn: true },
  blog: { field: 'canEditBlog', defaultOn: true },
  bookingLinks: { field: 'canEditBookingLinks', defaultOn: false },
  localFacts: { field: 'canEditLocalFacts', defaultOn: false },
  groupPages: { field: 'canEditGroupPages', defaultOn: false },
  // Private answers for Time Mission; nothing in this area reaches the website.
  eventInfo: { field: 'canEditEventInfo', defaultOn: false },
};

/** Whether a venue manager may change one area. False for anyone else. */
export function venueManagerCan(user, area) {
  if (!isVenueManager(user)) return false;
  const setting = VENUE_MANAGER_AREAS[area];
  if (!setting) return false;
  const value = user[setting.field];
  return setting.defaultOn ? value !== false : value === true;
}

export function managedVenues(user) {
  if (!isVenueManager(user) || !Array.isArray(user.venues)) return [];

  return user.venues
    .map((venue) => (typeof venue === 'string' ? venue : venue?.value))
    .filter((venue) => typeof venue === 'string' && venue.length > 0);
}

export function managesAllVenues(user, slugs) {
  const venues = new Set(managedVenues(user));
  const list = slugs.filter(Boolean);
  return list.length > 0 && list.every((slug) => venues.has(slug));
}

// Field-level access: hide a write from venue managers. Payload drops the
// submitted value and keeps the stored one, so these fields stay read-only.
export function notVenueManager({ req }) {
  return !isVenueManager(req?.user);
}

// A where clause that limits venue managers to their own venues. A manager
// with no venues assigned matches nothing, so their lists come back empty
// rather than as an error.
export function venueWhere(user, path) {
  const venues = managedVenues(user);
  if (!venues.length) return { and: [{ id: { exists: true } }, { id: { exists: false } }] };

  return { [path]: { in: venues } };
}

export function venueScopeError(message) {
  return new APIError(message, 403, null, true);
}

export async function findDocWithoutAccess(req, collection, id) {
  if (id == null || !req?.payload?.findByID) return null;

  try {
    return await req.payload.findByID({
      collection,
      depth: 0,
      disableErrors: true,
      id,
      overrideAccess: true,
      req,
    });
  } catch {
    return null;
  }
}
