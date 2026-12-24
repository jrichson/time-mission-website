// The ticks on People and access that set what a venue manager may change.
// Kept apart from the page so the save rules can be tested.
import { VENUE_MANAGER_ROLE } from './venue-scope.js';

export const VENUE_AREAS = [
  { defaultOn: true, field: 'canEditHours', label: 'Hours' },
  { defaultOn: true, field: 'canEditAnnouncements', label: 'Announcements' },
  { defaultOn: true, field: 'canEditBlog', label: 'Blog posts' },
  { defaultOn: false, field: 'canEditBookingLinks', label: 'Booking & waiver links' },
  { defaultOn: false, field: 'canEditLocalFacts', label: 'Local facts' },
  { defaultOn: false, field: 'canEditGroupPages', label: 'Group pages' },
  { defaultOn: false, field: 'canEditEventInfo', label: 'Event info (private)' },
] as const;

export type VenueArea = (typeof VENUE_AREAS)[number];
export type VenueAreaField = VenueArea['field'];

export function venueAreaKey(id: number | string, field: string): string {
  return `user:${id}:${field}`;
}

export function areaIsOn(cmsUser: Partial<Record<VenueAreaField, boolean | null>>, area: VenueArea): boolean {
  const value = cmsUser[area.field];
  return area.defaultOn ? value !== false : value === true;
}

/**
 * The switches to save for one row. The ticks are only on the form for a row
 * that was already a venue manager (marked by `user:<id>:areas`); a row that
 * just became one, or any other role, is saved with the defaults.
 */
export function venueAreaValues(formData: FormData, id: string, role: string): Record<VenueAreaField, boolean> {
  const rendered = role === VENUE_MANAGER_ROLE && formData.has(venueAreaKey(id, 'areas'));
  return Object.fromEntries(
    VENUE_AREAS.map((area) => [area.field, rendered ? formData.has(venueAreaKey(id, area.field)) : area.defaultOn]),
  ) as Record<VenueAreaField, boolean>;
}
