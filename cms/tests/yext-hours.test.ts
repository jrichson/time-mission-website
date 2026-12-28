import { describe, expect, it, vi } from 'vitest';

import hoursCopy from '../lib/hours-copy-i18n.js';
import {
  holidayRowName,
  hoursFromYext,
  labelStyleFor,
  mergeSpecialHours,
  normalizeWeeklyHours,
  planYextHours,
  type SpecialRow,
  type YextHours,
} from '../lib/yext-hours';
import { fetchYextEntities, hasSyncToken, runYextHoursSync } from '../lib/yext-sync';

const open = (start: string, end: string) => ({ openIntervals: [{ end, start }] });

const usWeek: YextHours = {
  friday: open('12:00', '00:00'),
  monday: open('12:00', '21:00'),
  saturday: open('10:00', '00:00'),
  sunday: open('10:00', '20:00'),
  thursday: open('12:00', '21:00'),
  tuesday: open('12:00', '21:00'),
  wednesday: open('12:00', '21:00'),
};

const savedUsHours = {
  fri: { close: '00:00', label: '12pm - Midnight', open: '12:00' },
  mon: { close: '21:00', label: '12pm - 9pm', open: '12:00' },
  sat: { close: '00:00', label: '10am - Midnight', open: '10:00' },
  sun: { close: '20:00', label: '10am - 8pm', open: '10:00' },
  thu: { close: '21:00', label: '12pm - 9pm', open: '12:00' },
  tue: { close: '21:00', label: '12pm - 9pm', open: '12:00' },
  wed: { close: '21:00', label: '12pm - 9pm', open: '12:00' },
};

const cmsRow = (date: string, name: string, label: string, openAt = '', closeAt = ''): SpecialRow => ({
  close: closeAt,
  date,
  label,
  name,
  open: openAt,
  source: 'cms',
});

describe('Yext hours in the CMS', () => {
  it('leaves hours alone when Yext says the same thing', () => {
    const plan = planYextHours({ hours: savedUsHours, specialHours: [] }, usWeek, { today: '2026-12-06' });
    expect(plan.changed).toBe(false);
    expect(plan.hours).toEqual(normalizeWeeklyHours(savedUsHours));
  });

  it('rewrites a day whose times changed, in the venue style', () => {
    const plan = planYextHours(
      { hours: { ...savedUsHours, mon: { close: '21:00', label: 'Noon - 9pm', open: '12:00' } } },
      { ...usWeek, monday: open('11:00', '22:00'), tuesday: { isClosed: true } },
      { today: '2026-12-06' },
    );
    expect(plan.changed).toBe(true);
    expect(plan.hours.mon).toEqual({ close: '22:00', label: '11am - 10pm', open: '11:00' });
    expect(plan.hours.tue).toEqual({ close: '', label: 'Closed', open: '' });
    // Unchanged days keep their saved text.
    expect(plan.hours.wed.label).toBe('12pm - 9pm');
  });

  it('writes 24-hour text for venues that use it', () => {
    const brussels = normalizeWeeklyHours({
      mon: { label: 'Closed' },
      wed: { close: '20:00', label: '14:00 – 20:00', open: '14:00' },
    });
    expect(labelStyleFor(brussels)).toBe('24h');
    const plan = planYextHours({ hours: brussels }, { monday: { isClosed: true }, wednesday: open('13:00', '20:00') }, { today: '2026-12-06' });
    expect(plan.hours.mon).toEqual({ close: '', label: 'Closed', open: '' });
    expect(plan.hours.wed).toEqual({ close: '20:00', label: '13:00 – 20:00', open: '13:00' });
  });

  it('keeps the CMS hours when Yext has none', () => {
    const specialHours = [cmsRow('2026-12-26', 'Sat, Dec 26', 'Closed')];
    const plan = planYextHours({ hours: savedUsHours, specialHours }, {}, { today: '2026-12-06' });
    expect(plan.changed).toBe(false);
    expect(plan.specialHours).toEqual(specialHours);
    expect(plan.notes[0]).toMatch(/no weekly hours/);
  });

  it('shows a day with a break as text only', () => {
    expect(hoursFromYext({ openIntervals: [{ end: '14:00', start: '11:00' }, { end: '21:00', start: '17:00' }] }, 'us')).toEqual({
      close: '',
      label: '11am - 2pm, 5pm - 9pm',
      open: '',
    });
  });

  it('names new holiday rows so the translated sites understand them', () => {
    expect(holidayRowName('2026-12-24')).toBe('Christmas Eve, Dec 24');
    expect(holidayRowName('2027-01-01')).toBe("New Year's Day, Jan 1");
    expect(holidayRowName('2026-12-21')).toBe('Mon, Dec 21');
    for (const date of ['2026-12-24', '2026-12-25', '2026-12-31', '2027-01-01', '2026-12-21']) {
      expect(hoursCopy.translate(holidayRowName(date), 'es'), date).not.toBeNull();
    }
  });

  it('takes upcoming holiday dates only from Yext and keeps past ones', () => {
    const saved: SpecialRow[] = [
      cmsRow('2026-11-26', 'Thanksgiving, Nov 26', 'Closed'),
      cmsRow('2026-12-24', 'Christmas Eve, Dec 24', '11am - 8pm', '11:00', '20:00'),
      cmsRow('2026-12-26', 'Sat, Dec 26', 'Closed'),
      { ...cmsRow('2026-12-27', 'Sun, Dec 27', '10am - 10pm', '10:00', '22:00'), source: 'yext' },
      { ...cmsRow('2026-12-01', 'Tue, Dec 1', '10am - 10pm', '10:00', '22:00'), source: 'yext' },
    ];
    const yext: YextHours = {
      holidayHours: [
        { date: '2026-12-24', ...open('11:00', '17:00') },
        { date: '2026-12-25', isClosed: true },
        { date: '2026-12-28', isRegularHours: true },
        { date: '2026-12-05', ...open('11:00', '17:00') },
      ],
    };
    const { rows } = mergeSpecialHours(yext, saved, { style: 'us', today: '2026-12-06' });
    expect(rows.map((row) => [row.date, row.name, row.label, row.source])).toEqual([
      ['2026-11-26', 'Thanksgiving, Nov 26', 'Closed', 'cms'],
      ['2026-12-01', 'Tue, Dec 1', '10am - 10pm', 'yext'],
      ['2026-12-24', 'Christmas Eve, Dec 24', '11am - 5pm', 'yext'],
      ['2026-12-25', 'Christmas Day, Dec 25', 'Closed', 'yext'],
    ]);
  });

  it('drops typed dates when Yext has weekly hours and no holidays', () => {
    const specialHours = [cmsRow('2027-01-05', 'Tue, Jan 5', '11am - 9pm', '11:00', '21:00')];
    const plan = planYextHours({ hours: savedUsHours, specialHours }, usWeek, { today: '2026-12-28' });
    expect(plan.changed).toBe(true);
    expect(plan.specialHours).toEqual([]);
  });

  it('keeps the wording of a Yext date whose times did not change', () => {
    const saved = [cmsRow('2026-12-25', 'Christmas, Dec 25', 'Noon - Midnight', '12:00', '00:00')];
    const { rows } = mergeSpecialHours({ holidayHours: [{ date: '2026-12-25', ...open('12:00', '00:00') }] }, saved, {
      style: 'us',
      today: '2026-12-06',
    });
    expect(rows).toEqual([{ ...saved[0], source: 'yext' }]);
  });

  it('drops the oldest past dates when the list is full', () => {
    const saved = Array.from({ length: 32 }, (_, index) => cmsRow(`2026-01-${String(index % 28 + 1).padStart(2, '0')}`, 'Day', 'Closed'));
    const { dropped, rows } = mergeSpecialHours({ holidayHours: [{ date: '2026-12-25', isClosed: true }] }, saved, {
      style: 'us',
      today: '2026-12-06',
    });
    expect(rows).toHaveLength(32);
    expect(dropped).toHaveLength(1);
    expect(rows.at(-1)?.date).toBe('2026-12-25');
  });
});

describe('Yext hours sync', () => {
  it('reads every page of locations and keeps the key out of errors', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ response: { entities: [{ meta: { id: 'A' } }], pageToken: 'next' } }))
      .mockResolvedValueOnce(Response.json({ response: { entities: [{ meta: { id: 'B' } }] } }));
    const entities = await fetchYextEntities('secret-key', fetchImpl as unknown as typeof fetch);
    expect([...entities.keys()]).toEqual(['A', 'B']);
    expect(String(fetchImpl.mock.calls[1][0])).toContain('pageToken=next');

    const denied = vi.fn().mockResolvedValue(
      Response.json({ meta: { errors: [{ message: 'App does not have access to this endpoint' }] } }, { status: 403 }),
    );
    await expect(fetchYextEntities('secret-key', denied as unknown as typeof fetch)).rejects.toThrow(
      'Yext returned 403: App does not have access to this endpoint',
    );
    await expect(fetchYextEntities('secret-key', denied as unknown as typeof fetch)).rejects.not.toThrow(/secret-key/);
  });

  function fakePayload(docs: Record<string, unknown>[]) {
    return {
      count: vi.fn().mockResolvedValue({ totalDocs: 0 }),
      find: vi.fn().mockResolvedValue({ docs }),
      findGlobal: vi.fn().mockResolvedValue({ showLocalFacts: false }),
      logger: { error: vi.fn(), info: vi.fn() },
      update: vi.fn().mockResolvedValue({}),
      updateGlobal: vi.fn().mockResolvedValue({}),
    };
  }

  it('saves only venues whose hours changed and records the result', async () => {
    const payload = fakePayload([
      { hours: savedUsHours, id: 1, locationSlug: 'orland-park', published: true, title: 'Orland Park', yext: { entityId: 'Orland Park TM', syncHours: true } },
      { hours: savedUsHours, id: 2, locationSlug: 'manassas', published: true, title: 'Manassas', yext: { entityId: 'Manassas TM', syncHours: true } },
      { id: 3, locationSlug: 'nashville', title: 'Nashville', yext: { entityId: 'Gone', syncHours: true } },
    ]);
    const fetchImpl = vi.fn().mockResolvedValue(
      Response.json({
        response: {
          entities: [
            { hours: { ...usWeek, holidayHours: [{ date: '2026-12-25', isClosed: true }] }, meta: { id: 'Orland Park TM' }, timezone: 'America/Chicago' },
            { hours: usWeek, meta: { id: 'Manassas TM' }, timezone: 'America/New_York' },
          ],
        },
      }),
    );

    const result = await runYextHoursSync({
      apiKey: 'key',
      fetchImpl: fetchImpl as unknown as typeof fetch,
      now: new Date('2026-12-06T15:00:00Z'),
      payload: payload as never,
    });

    expect(result.venues.map((venue) => [venue.slug, venue.status])).toEqual([
      ['orland-park', 'updated'],
      ['manassas', 'unchanged'],
      ['nashville', 'missing'],
    ]);
    expect(result.ok).toBe(true);
    expect(result.deploy).toBeNull();
    expect(payload.update).toHaveBeenCalledTimes(1);
    const saved = payload.update.mock.calls[0][0];
    expect(saved.id).toBe(1);
    expect(saved.overrideAccess).toBe(true);
    expect(saved.data.specialHours).toEqual([
      { close: null, date: '2026-12-25', label: 'Closed', name: 'Christmas Day, Dec 25', open: null, source: 'yext' },
    ]);
    expect(payload.updateGlobal.mock.calls[0][0].data.yextHoursResult).toMatch(/Updated Orland Park/);
  });

  it('does nothing without linked venues, and stops without a key', async () => {
    const none = await runYextHoursSync({ apiKey: '', payload: fakePayload([]) as never });
    expect(none).toMatchObject({ ok: true, venues: [] });

    const linked = fakePayload([{ id: 1, locationSlug: 'dallas', yext: { entityId: 'X', syncHours: true } }]);
    const noKey = await runYextHoursSync({ apiKey: '', payload: linked as never });
    expect(noKey).toMatchObject({ error: 'YEXT_API_KEY is not set.', ok: false });
  });

  it('accepts only the configured sync token', () => {
    const token = 'a'.repeat(40);
    expect(hasSyncToken(`Bearer ${token}`, token)).toBe(true);
    expect(hasSyncToken(`Bearer ${'b'.repeat(40)}`, token)).toBe(false);
    expect(hasSyncToken(null, token)).toBe(false);
    expect(hasSyncToken('Bearer short', 'short')).toBe(false);
  });
});
