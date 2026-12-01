// Venue managers are owner-invited CMS accounts tied to one or more venues.
// They can edit hours for those venues, write announcements targeted only at
// them, and draft blog posts for them. They never publish: their saves are
// left unpublished (announcements, blog posts) or flagged for review (location
// hours) so the CMS owner approves every change. The owner can also let a venue
// manager deploy, which publishes only content that is already approved.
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
