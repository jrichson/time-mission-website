// Venues whose hours come from Yext, by their Yext entity ID (read from the
// Yext API on 2026-12-06). Each venue's weekly hours already matched Yext.
// The other venues are not in this Yext account, so they keep CMS-only hours.
export const YEXT_HOURS_LINKS: ReadonlyArray<{ entityId: string; slug: string }> = [
  { entityId: 'Time Mission - Houston', slug: 'houston' },
  { entityId: 'Time Mission - Philadelphia, PA', slug: 'philadelphia' },
  { entityId: 'Time Mission - Dallas', slug: 'dallas' },
  { entityId: 'Orland Park TM', slug: 'orland-park' },
  { entityId: 'Mt Prospect TM', slug: 'mount-prospect' },
  { entityId: 'Manassas TM', slug: 'manassas' },
  { entityId: 'Nashville TM', slug: 'nashville' },
  { entityId: 'Time Mission - Brussels / Terminal 1', slug: 'brussels' },
];
