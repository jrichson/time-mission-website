// Turns a Yext location's hours into the CMS hours fields of a linked venue.
// Pure functions only; cms/lib/yext-sync.ts does the fetching and saving.
//
// Rules:
// - Weekly hours: each day Yext lists replaces the CMS day. A day whose times
//   did not change keeps its saved text, so custom wording survives.
// - Holiday hours: Yext is the only source. An upcoming date Yext does not list
//   is deleted, whoever added it, so the weekly hours apply that day. Past rows
//   are kept, as the hours page does, until the list runs out of room.
// - A Yext location with no weekly hours is treated as not filled in, and
//   nothing in the CMS changes.

import { LOCATION_HOUR_DAYS } from './location-details-options.js';
import { formatTimeLabel, isClosedLabel } from './hours-labels';

export const YEXT_API_VERSION = '20240601';
export const SPECIAL_HOURS_MAX_ROWS = 32;

const YEXT_DAY = {
  fri: 'friday',
  mon: 'monday',
  sat: 'saturday',
  sun: 'sunday',
  thu: 'thursday',
  tue: 'tuesday',
  wed: 'wednesday',
} as const;

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export type YextInterval = { end?: string; start?: string };
export type YextDayHours = { isClosed?: boolean; openIntervals?: YextInterval[] | null };
export type YextHolidayHours = YextDayHours & { date?: string; isRegularHours?: boolean };
export type YextHours = Partial<Record<(typeof YEXT_DAY)[keyof typeof YEXT_DAY], YextDayHours>> & {
  holidayHours?: YextHolidayHours[] | null;
};

export type DayHours = { close: string; label: string; open: string };
export type WeeklyHours = Record<string, DayHours>;
export type SpecialSource = 'cms' | 'yext';
export type SpecialRow = { close: string; date: string; label: string; name: string; open: string; source: SpecialSource };

/** "us" writes 12pm - 9pm; "24h" writes 14:00 – 20:00, as the EU venues do. */
export type LabelStyle = 'us' | '24h';

function clean(value: unknown): string {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';
}

export function normalizeDay(value: unknown): DayHours {
  const day = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
  return { close: clean(day.close), label: clean(day.label), open: clean(day.open) };
}

export function normalizeWeeklyHours(value: unknown): WeeklyHours {
  const hours = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
  return Object.fromEntries(LOCATION_HOUR_DAYS.map((day) => [day.name, normalizeDay(hours[day.name])]));
}

export function normalizeSpecialRow(value: unknown): SpecialRow {
  const row = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
  return {
    close: clean(row.close),
    date: clean(row.date).slice(0, 10),
    label: clean(row.label),
    name: clean(row.name),
    open: clean(row.open),
    source: row.source === 'yext' ? 'yext' : 'cms',
  };
}

/** The style the venue's saved labels already use; US style when there are none. */
export function labelStyleFor(hours: WeeklyHours, rows: SpecialRow[] = []): LabelStyle {
  const labels = [...Object.values(hours).map((day) => day.label), ...rows.map((row) => row.label)].filter(
    (label) => label && !isClosedLabel(label),
  );
  if (labels.some((label) => /\d\s*(am|pm)\b|noon|midnight/i.test(label))) return 'us';
  if (labels.some((label) => /\d{1,2}:\d{2}\s*[-–—]\s*\d{1,2}:\d{2}/.test(label))) return '24h';
  return 'us';
}

function rangeLabel(open: string, close: string, style: LabelStyle): string {
  if (style === '24h') return `${open} – ${close}`;
  const opens = formatTimeLabel(open);
  const closes = formatTimeLabel(close);
  return opens && closes ? `${opens} - ${closes}` : '';
}

/** One Yext day or date as CMS times and text, or null when Yext gives nothing usable. */
export function hoursFromYext(day: YextDayHours | null | undefined, style: LabelStyle): DayHours | null {
  if (!day || typeof day !== 'object') return null;
  if (day.isClosed === true) return { close: '', label: 'Closed', open: '' };

  const intervals = (Array.isArray(day.openIntervals) ? day.openIntervals : [])
    .map((interval) => ({ end: clean(interval?.end), start: clean(interval?.start) }))
    .filter((interval) => TIME.test(interval.start) && TIME.test(interval.end));
  if (!intervals.length) return null;

  const label = intervals.map((interval) => rangeLabel(interval.start, interval.end, style)).join(', ');
  // The site works out "open now" from one opening and one closing time, so a
  // day with a break shows its full text and is left out of that calculation.
  if (intervals.length > 1) return { close: '', label, open: '' };
  return { close: intervals[0].end, label, open: intervals[0].start };
}

// True when both say the same thing, ignoring wording: both closed, the same
// times, or (for days with a break, which carry no times) the same text.
function sameTimes(a: DayHours, b: DayHours): boolean {
  const aClosed = !a.open && isClosedLabel(a.label);
  const bClosed = !b.open && isClosedLabel(b.label);
  if (aClosed || bClosed) return aClosed && bClosed;
  if (!a.open && !b.open) return Boolean(a.label) && a.label === b.label;
  return a.open === b.open && a.close === b.close;
}

/** The weekly hours with every day Yext lists applied; days Yext leaves out keep their saved hours. */
export function weeklyHoursFromYext(yext: YextHours | null | undefined, saved: WeeklyHours, style: LabelStyle): WeeklyHours {
  const result: WeeklyHours = {};
  for (const day of LOCATION_HOUR_DAYS) {
    const current = saved[day.name] ?? { close: '', label: '', open: '' };
    const fromYext = hoursFromYext(yext?.[YEXT_DAY[day.name as keyof typeof YEXT_DAY]], style);
    result[day.name] = !fromYext || sameTimes(current, fromYext) ? current : fromYext;
  }
  return result;
}

const MONTH_DAY = new Intl.DateTimeFormat('en-US', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const WEEKDAY_MONTH_DAY = new Intl.DateTimeFormat('en-US', {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
  weekday: 'short',
});

// Fixed-date holidays the translated sites already know (cms/lib/hours-copy-i18n.js).
const FIXED_HOLIDAYS: Record<string, string> = {
  '01-01': "New Year's Day",
  '12-24': 'Christmas Eve',
  '12-25': 'Christmas Day',
  '12-31': "New Year's Eve",
};

/** "2026-12-24" -> "Christmas Eve, Dec 24"; "2026-12-21" -> "Mon, Dec 21". */
export function holidayRowName(date: string): string {
  const parsed = new Date(`${date}T00:00:00.000Z`);
  if (!DATE.test(date) || !Number.isFinite(parsed.getTime())) return '';
  const holiday = FIXED_HOLIDAYS[date.slice(5)];
  return holiday ? `${holiday}, ${MONTH_DAY.format(parsed)}` : WEEKDAY_MONTH_DAY.format(parsed);
}

function yextHolidaysByDate(yext: YextHours | null | undefined, today: string, style: LabelStyle) {
  const byDate = new Map<string, DayHours>();
  for (const holiday of Array.isArray(yext?.holidayHours) ? yext.holidayHours : []) {
    const date = clean(holiday?.date);
    // isRegularHours means "normal hours that day", which the weekly hours already show.
    if (!DATE.test(date) || date < today || holiday?.isRegularHours === true) continue;
    const hours = hoursFromYext(holiday, style);
    if (hours) byDate.set(date, hours);
  }
  return byDate;
}

export type SpecialMerge = { dropped: string[]; rows: SpecialRow[] };

export function mergeSpecialHours(
  yext: YextHours | null | undefined,
  saved: SpecialRow[],
  { style, today }: { style: LabelStyle; today: string },
): SpecialMerge {
  const fromYext = yextHolidaysByDate(yext, today, style);
  const used = new Set<string>();
  const rows: SpecialRow[] = [];

  for (const row of saved) {
    const hours = fromYext.get(row.date);
    if (hours && !used.has(row.date)) {
      used.add(row.date);
      const unchanged = sameTimes(row, hours);
      rows.push({
        ...row,
        ...(unchanged ? {} : hours),
        name: row.name || holidayRowName(row.date),
        source: 'yext',
      });
      continue;
    }
    if (hours) continue; // A second row for a date Yext already set.
    // Yext does not list this upcoming date, so the weekly hours apply.
    if (row.date >= today) continue;
    rows.push(row);
  }

  for (const [date, hours] of fromYext) {
    if (!used.has(date)) rows.push({ ...hours, date, name: holidayRowName(date), source: 'yext' });
  }
  rows.sort((left, right) => left.date.localeCompare(right.date));

  // Make room by dropping the oldest past dates.
  const dropped: string[] = [];
  while (rows.length > SPECIAL_HOURS_MAX_ROWS && rows[0].date < today) {
    dropped.push(rows.shift()!.date);
  }
  return { dropped, rows };
}

export type YextHoursPlan = {
  changed: boolean;
  hours: WeeklyHours;
  notes: string[];
  specialHours: SpecialRow[];
};

/** What the linked venue's hours become after applying Yext. */
export function planYextHours(
  doc: { hours?: unknown; specialHours?: unknown },
  yext: YextHours | null | undefined,
  { today }: { today: string },
): YextHoursPlan {
  const savedHours = normalizeWeeklyHours(doc.hours);
  const savedRows = (Array.isArray(doc.specialHours) ? doc.specialHours : []).map(normalizeSpecialRow);
  const style = labelStyleFor(savedHours, savedRows);
  const notes: string[] = [];

  const hours = weeklyHoursFromYext(yext, savedHours, style);
  if (!LOCATION_HOUR_DAYS.some((day) => hoursFromYext(yext?.[YEXT_DAY[day.name as keyof typeof YEXT_DAY]], style))) {
    notes.push('Yext has no weekly hours, so the CMS hours were kept.');
    return { changed: false, hours: savedHours, notes, specialHours: savedRows };
  }
  const merged = mergeSpecialHours(yext, savedRows, { style, today });
  if (merged.dropped.length) notes.push(`Removed ${merged.dropped.length} past holiday dates to make room.`);
  if (merged.rows.length > SPECIAL_HOURS_MAX_ROWS) {
    notes.push(`Yext lists more holiday dates than the CMS holds (${SPECIAL_HOURS_MAX_ROWS}); hours were not changed.`);
    return { changed: false, hours: savedHours, notes, specialHours: savedRows };
  }

  const changed =
    JSON.stringify(hours) !== JSON.stringify(savedHours) || JSON.stringify(merged.rows) !== JSON.stringify(savedRows);
  return { changed, hours, notes, specialHours: merged.rows };
}

/** Today's date (YYYY-MM-DD) where the venue is. */
export function venueToday(now: Date, timeZone: string | null | undefined): string {
  try {
    return now.toLocaleDateString('en-CA', { timeZone: timeZone || 'America/New_York' });
  } catch {
    return now.toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
  }
}
