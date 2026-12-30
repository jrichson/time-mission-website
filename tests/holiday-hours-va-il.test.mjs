import { describe, expect, it } from 'vitest';
import { allLocations } from '../src/data/locations';
import { upcomingLocationSpecialHours } from '../src/lib/location-hours';
import { locationHoursRows } from '../src/lib/location-view';
import { localBusinessNode } from '../src/lib/schema/localBusiness';
import { JANUARY_HOLIDAY_HOURS_REMOVED as removed } from '../cms/migration-data/20270101_january_holiday_hours_snapshot';
import { HOLIDAY_HOURS_VA_IL_SNAPSHOT as snapshot } from '../cms/migration-data/20261126_holiday_hours_va_il_snapshot';

describe('Manassas, Mount Prospect and Orland Park holiday hours', () => {
  // tests/cms-live-site-sync.test.ts checks that the code fallback matches this snapshot.
  it('closes on Thanksgiving and opens at noon on Christmas', () => {
    expect(snapshot.specialHours.find((row) => row.date === '2026-11-26')).toMatchObject({ label: 'Closed', open: null });
    expect(snapshot.specialHours.find((row) => row.date === '2026-12-25')).toMatchObject({ open: '12:00', close: '00:00' });
  });

  it('shows the weekly hours first, then holidays in the next 20 days, and drops past ones', () => {
    for (const slug of snapshot.locations) {
      const location = allLocations.find((candidate) => candidate.slug === slug);
      // These venues have no stored time zone, so set it here: otherwise the result depends on this computer's clock.
      const timeZone = slug === 'manassas' ? 'America/New_York' : 'America/Chicago';
      const rows = locationHoursRows({ ...location, timeZone }, new Date('2026-12-24T15:00:00Z'));
      expect(rows[0].day).toBe('Monday');
      expect(rows[0].special).toBeUndefined();
      expect(rows[6]).toEqual({ day: 'Sunday', label: '10am - 8pm' });
      expect(rows[7]).toEqual({ day: 'Christmas Eve, Dec 24', label: '11am - 8pm', special: true });
      expect(rows.slice(7).every((row) => row.special)).toBe(true);
      expect(rows.some((row) => row.day.startsWith('Black Friday'))).toBe(false);
    }
  });

  it('lists weekday-named one-off overrides after the weekly rows, but only inside the 20-day window', () => {
    const location = {
      status: 'open',
      timeZone: 'America/New_York',
      hours: { mon: { label: '12pm - 9pm' }, tue: { label: '12pm - 9pm' } },
      specialHours: [
        { date: '2026-12-31', name: "New Year's Eve, Dec 31", label: '11am - 6pm' },
        { date: '2026-12-24', name: 'Thu, Dec 24', label: 'Closed' },
        { date: '2027-01-14', name: 'Thu, Jan 14', label: '2pm - 6pm' },
        { date: '2026-12-10', name: 'Thu, Dec 10', label: 'Closed' },
        { date: '2027-01-18', name: 'Martin Luther King Jr. Day, Jan 18', label: '10am - 9pm' },
      ],
    };
    // 2026-12-15 in New York: the window runs through 2027-01-04.
    expect(locationHoursRows(location, new Date('2026-12-15T15:00:00Z'))).toEqual([
      { day: 'Monday', label: '12pm - 9pm' },
      { day: 'Tuesday', label: '12pm - 9pm' },
      { day: 'Thu, Dec 24', label: 'Closed', special: true },
      { day: "New Year's Eve, Dec 31", label: '11am - 6pm', special: true },
    ]);
    // Twenty days out is still listed; twenty-one is not.
    expect(upcomingLocationSpecialHours(location, new Date('2026-12-25T15:00:00Z')).map((hours) => hours.name))
      .toEqual(["New Year's Eve, Dec 31", 'Thu, Jan 14']);
    expect(upcomingLocationSpecialHours(location, new Date('2026-12-24T15:00:00Z')).map((hours) => hours.name))
      .toEqual(['Thu, Dec 24', "New Year's Eve, Dec 31"]);
  });

  it('publishes every upcoming special date as structured data, however far ahead', () => {
    const location = allLocations.find((candidate) => candidate.slug === 'manassas');
    const withOverrides = {
      ...location,
      specialHours: [
        { date: '2026-12-24', name: 'Thu, Dec 24', label: '11am - 4pm', open: '11:00', close: '16:00' },
        { date: '2027-03-11', name: 'Thu, Mar 11', label: '2pm - 6pm', open: '14:00', close: '18:00' },
        { date: '2027-07-04', name: 'Independence Day, Jul 4', label: '10am - 6pm', open: '10:00', close: '18:00' },
      ],
    };
    const business = localBusinessNode(withOverrides, '/manassas', new Date('2026-12-15T15:00:00Z'));
    expect((business?.specialOpeningHoursSpecification ?? []).map((spec) => spec.validFrom))
      .toEqual(['2026-12-24', '2027-03-11', '2027-07-04']);
  });

  it('publishes open holiday dates as special opening hours, skipping closed days', () => {
    const location = allLocations.find((candidate) => candidate.slug === 'manassas');
    const business = localBusinessNode(location, '/manassas', new Date('2026-11-26T15:00:00Z'));
    const specs = business?.specialOpeningHoursSpecification ?? [];
    expect(specs).toHaveLength(snapshot.specialHours.length - 1 - removed.manassas.length);
    expect(specs.at(-1)).toMatchObject({ validFrom: '2027-01-01' });
    expect(specs[0]).toMatchObject({ validFrom: '2026-11-27', opens: '11:00' });
  });
});
