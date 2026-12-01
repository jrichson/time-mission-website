// The public hours text is written from the opening and closing times, so
// venue managers enter hours once. Safe to import in the browser.
//
// House style (matches the existing venue data and the es/nl/fr translator):
//   12:00 -> "12pm", 00:00 -> "Midnight", 09:30 -> "9:30am", 21:00 -> "9pm"
//   a range is "<open> - <close>", e.g. "11am - 9pm", "12pm - Midnight".

const TIME = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function isTime(value: string): boolean {
  return TIME.test(value);
}

function clean(value: unknown): string {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';
}

/** "21:00" -> "9pm"; "" for anything that is not HH:mm. */
export function formatTimeLabel(value: string): string {
  const match = TIME.exec(clean(value));
  if (!match) return '';
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour === 0 && minute === 0) return 'Midnight';
  const hour12 = hour % 12 || 12;
  return `${hour12}${minute ? `:${match[2]}` : ''}${hour < 12 ? 'am' : 'pm'}`;
}

/** The label the times produce, or "" when either time is missing or invalid. */
export function labelFromTimes(open: unknown, close: unknown): string {
  const opens = formatTimeLabel(clean(open));
  const closes = formatTimeLabel(clean(close));
  return opens && closes ? `${opens} - ${closes}` : '';
}

/** "9pm" / "21:00" / "Noon" / "Midnight" -> "HH:mm", or null. Mirrors hours-copy-i18n. */
export function parseTimeLabel(token: string): string | null {
  const text = clean(token).toLowerCase();
  if (text === 'noon' || text === '12 noon' || text === 'midday') return '12:00';
  if (text === 'midnight' || text === '12 midnight') return '00:00';
  const twelve = /^(\d{1,2})(?::(\d{2}))?\s*(a|p)\.?\s*m\.?$/.exec(text);
  if (twelve) {
    const hour = Number(twelve[1]);
    const minute = twelve[2] ? Number(twelve[2]) : 0;
    if (hour < 1 || hour > 12 || minute > 59) return null;
    const hour24 = (hour % 12) + (twelve[3] === 'p' ? 12 : 0);
    return `${String(hour24).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
  }
  const twentyFour = /^(\d{1,2})[:.h](\d{2})$/.exec(text);
  if (twentyFour) {
    const hour = Number(twentyFour[1]);
    const minute = Number(twentyFour[2]);
    if (hour > 24 || minute > 59) return null;
    return `${String(hour % 24).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
  }
  return null;
}

/** The times a label states ("11am - 9pm" -> 11:00 / 21:00), or null if it states none. */
export function timesInLabel(label: unknown): { close: string; open: string } | null {
  const range = /^(.+?)\s*(?:[-–—]|\bto\b)\s*(.+)$/i.exec(clean(label));
  if (!range) return null;
  const open = parseTimeLabel(range[1]);
  const close = parseTimeLabel(range[2]);
  return open && close ? { close, open } : null;
}

export function isClosedLabel(label: unknown): boolean {
  return /^closed\.?$/i.test(clean(label));
}

/** True when the label is exactly what the times would generate (so it is not custom). */
export function isAutomaticLabel(label: unknown, open: unknown, close: unknown): boolean {
  const generated = labelFromTimes(open, close);
  return Boolean(generated) && clean(label).toLowerCase() === generated.toLowerCase();
}

export type HoursInput = { close: string; label: string; open: string };

export type HoursResolution = { error: { field: 'close' | 'label' | 'open'; message: string } | null; label: string };

/**
 * Decide the label to save for one day or date.
 * - blank label: generated from the times (or left blank when there are no times)
 * - label that was automatic for the previous times: regenerated from the new times
 * - custom label: kept, unless it states times that contradict Opens/Closes
 */
export function resolveHoursLabel(submitted: HoursInput, previous?: HoursInput | null): HoursResolution {
  const label = clean(submitted.label);
  const open = clean(submitted.open);
  const close = clean(submitted.close);
  const generated = labelFromTimes(open, close);

  // Rows nobody touched keep what was saved, so old data never blocks a save.
  if (previous && open === clean(previous.open) && close === clean(previous.close)) {
    // The page shows automatic labels as a blank box, so blank-and-untouched means "use the times".
    if (label === clean(previous.label)) return { error: null, label: label || generated };
    if (!label && isAutomaticLabel(previous.label, open, close)) return { error: null, label: clean(previous.label) };
  }

  if (open && !isTime(open)) return { error: { field: 'open', message: 'Use a 24-hour time like 11:00.' }, label };
  if (close && !isTime(close)) return { error: { field: 'close', message: 'Use a 24-hour time like 21:00.' }, label };
  if (Boolean(open) !== Boolean(close)) {
    return {
      error: { field: open ? 'close' : 'open', message: 'Enter both an opening and a closing time, or leave both blank.' },
      label,
    };
  }

  if (!label) return { error: null, label: generated };
  if (previous && isAutomaticLabel(label, previous.open, previous.close)) {
    return { error: null, label: generated };
  }
  if (isClosedLabel(label) && open) {
    return { error: { field: 'label', message: 'A closed day needs Opens and Closes left blank.' }, label };
  }
  const stated = timesInLabel(label);
  if (stated && open && (stated.open !== open || stated.close !== close)) {
    return {
      error: {
        field: 'label',
        message: `This says ${label} but the times are ${generated}. Clear this box to use the times, or fix one of them.`,
      },
      label,
    };
  }
  return { error: null, label };
}

const DAY_NAME = new Intl.DateTimeFormat('en-US', { day: 'numeric', month: 'short', timeZone: 'UTC', weekday: 'short' });

/** "2026-12-21" -> "Mon, Dec 21", a holiday-row name the translated sites understand. */
export function dayNameFromDate(date: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return '';
  const parsed = new Date(`${date}T00:00:00.000Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date ? DAY_NAME.format(parsed) : '';
}
