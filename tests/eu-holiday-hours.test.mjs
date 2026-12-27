import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { allLocations } from '../src/data/locations';
import { locationHoursRows } from '../src/lib/location-view';
import { localBusinessNode } from '../src/lib/schema/localBusiness';
import { hoursCopyTranslation } from '../scripts/lib/hours-copy.mjs';
import { EU_HOLIDAY_HOURS_SNAPSHOT } from '../cms/migration-data/20261224_eu_holiday_hours_snapshot';
import { EINDHOVEN_NEW_YEAR_HOURS_SNAPSHOT } from '../cms/migration-data/20261231_eindhoven_new_year_hours_snapshot';

// Eindhoven's December 31 changed from Closed to 12:00 – 18:00 after the first list.
const { newYearsEve } = EINDHOVEN_NEW_YEAR_HOURS_SNAPSHOT;
const snapshot = {
  venues: {
    ...EU_HOLIDAY_HOURS_SNAPSHOT.venues,
    eindhoven: EU_HOLIDAY_HOURS_SNAPSHOT.venues.eindhoven.map((row) => (
      row.date === newYearsEve.date ? { ...row, ...newYearsEve } : row
    )),
  },
};

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const fallback = JSON.parse(fs.readFileSync(path.join(root, 'data/locations.json'), 'utf8')).locations;
const withoutNulls = (row) => Object.fromEntries(Object.entries(row).filter(([, value]) => value != null));

describe('Eindhoven and Brussels Christmas hours', () => {
  it('lists the operator-supplied dates in the code fallback', () => {
    for (const [slug, rows] of Object.entries(snapshot.venues)) {
      const location = fallback.find((candidate) => candidate.slug === slug);
      expect(location.specialHours).toEqual(rows.map(withoutNulls));
    }
  });

  it('shows the holiday rows after the weekly hours', () => {
    const brussels = allLocations.find((candidate) => candidate.slug === 'brussels');
    const special = locationHoursRows(brussels, new Date('2026-12-21T09:00:00Z')).filter((row) => row.special);
    expect(special.map((row) => [row.day, row.label])).toEqual(
      snapshot.venues.brussels.map((row) => [row.name, row.label]),
    );
  });

  it('publishes open dates as special opening hours, skipping closed days', () => {
    const eindhoven = allLocations.find((candidate) => candidate.slug === 'eindhoven');
    const specs = localBusinessNode(eindhoven, '/nl/eindhoven', new Date('2026-12-20T09:00:00Z'))
      ?.specialOpeningHoursSpecification ?? [];
    expect(specs.map((spec) => spec.validFrom)).toEqual(['2026-12-24', '2026-12-26', '2026-12-31']);
  });

  it('translates every name and label for the Dutch and French pages', () => {
    const strings = Object.values(snapshot.venues).flatMap((rows) => rows.flatMap((row) => [row.name, row.label]));
    for (const locale of ['nl', 'fr']) {
      for (const text of strings) expect(hoursCopyTranslation(text, locale), `${locale}: ${text}`).not.toBeNull();
    }
    expect(hoursCopyTranslation('Boxing Day, Dec 26', 'nl')).toBe('Tweede Kerstdag, 26 dec.');
    expect(hoursCopyTranslation('Closed', 'fr')).toBe('Fermé');
  });
});
