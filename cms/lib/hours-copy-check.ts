// Venue hours copy that the localized sites cannot translate automatically. The site shows
// it in English on Spanish, Dutch and French pages, so the review queue points it out.
import hoursCopy from './hours-copy-i18n.js';

type HoursEntry = { label?: unknown };
type SpecialHoursEntry = { date?: unknown; label?: unknown; name?: unknown };

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function needsEnglish(value: string): boolean {
  return Boolean(value) && hoursCopy.translate(value, 'es') == null;
}

export function untranslatedHoursCopy(
  doc: object | null | undefined,
  today = new Date().toISOString().slice(0, 10),
): string[] {
  const values: string[] = [];
  const record = (doc ?? {}) as { hours?: unknown; specialHours?: unknown };
  const hours = record.hours && typeof record.hours === 'object' ? (record.hours as Record<string, HoursEntry>) : {};
  for (const day of Object.values(hours)) values.push(text(day?.label));
  for (const row of Array.isArray(record.specialHours) ? (record.specialHours as SpecialHoursEntry[]) : []) {
    if (text(row?.date) && text(row?.date) < today) continue;
    values.push(text(row?.name), text(row?.label));
  }
  return [...new Set(values.filter(needsEnglish))];
}

export const HOURS_COPY_FORMATS =
  'Spanish, Dutch and French pages translate "Closed", times like "11am - 9pm" or "Noon - Midnight", '
  + 'dates like "Mon, Dec 21", and common holiday names like "Christmas Eve" or "Labor Day, Sep 7". '
  + 'Anything else shows in English on those pages.';
