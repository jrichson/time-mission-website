export const EINDHOVEN_NEW_YEAR_HOURS_SNAPSHOT = {
  // Eindhoven opens 12:00 to 18:00 on December 31 (operator request, 27 December 2026).
  // The CMS edit for it landed on the January 1 row, so that row goes back to
  // Closed, but only if it still holds the mistaken times.
  slug: 'eindhoven',
  newYearsEve: { date: '2026-12-31', label: '12:00 – 18:00', open: '12:00', close: '18:00' },
  newYearsDay: { date: '2027-01-01', label: 'Closed', mistaken: { label: '12pm - 6pm', open: '12:00', close: '18:00' } },
} as const;
