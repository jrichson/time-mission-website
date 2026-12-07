// Reads one group page from the /locations/groups form and checks it.
// Kept apart from the page so the rules can be tested.
import { NOTE_MAX_LENGTH, PAGE_LANGUAGES, pageLanguagesFor, plainTextProblem, translatedMaxLength } from './local-group-pages.js';
import { groupPagePhoto } from './group-page-photos.js';

export function groupKey(id: number | string, field: string): string {
  return `gp:${id}:${field}`;
}

function value(formData: FormData, id: string, field: string): string {
  const raw = formData.get(groupKey(id, field));
  return typeof raw === 'string' ? raw.replace(/\s+/g, ' ').trim() : '';
}

export type GroupPageFormResult =
  | { data: Record<string, unknown>; ok: true }
  | { field: string; message: string; ok: false };

type Box = { field: string; label: string; maxLength: number };

function readBox(
  formData: FormData,
  id: string,
  slug: string,
  { field, label, maxLength }: Box,
): { group: Record<string, string>; ok: true } | { field: string; message: string; ok: false } {
  const english = value(formData, id, `${field}.text`);
  const englishProblem = plainTextProblem(english, maxLength);
  if (englishProblem) return { field: `${field}.text`, message: `${label}: ${englishProblem}`, ok: false };
  const group: Record<string, string> = { text: english };
  const languages = pageLanguagesFor(slug);
  for (const { code, label: language } of PAGE_LANGUAGES) {
    if (!languages.includes(code)) continue;
    const translated = value(formData, id, `${field}.${code}`);
    const problem = plainTextProblem(translated, translatedMaxLength(maxLength));
    if (problem) return { field: `${field}.${code}`, message: `${label} (${language}): ${problem}`, ok: false };
    if (translated && !english) {
      return { field: `${field}.text`, message: `${label}: add the English too, or clear the ${language}.`, ok: false };
    }
    group[code] = translated;
  }
  return { group, ok: true };
}

/**
 * The data to save for one page: its note and hero photo. `canApprove` is false for
 * venue managers, who never change Approved.
 */
export function groupPageDataFromForm(
  formData: FormData,
  id: string,
  slug: string,
  { canApprove }: { canApprove: boolean },
): GroupPageFormResult {
  const note = readBox(formData, id, slug, { field: 'note', label: 'Note', maxLength: NOTE_MAX_LENGTH });
  if (!note.ok) return note;

  const photoRaw = value(formData, id, 'heroPhoto');
  if (photoRaw && !groupPagePhoto(photoRaw)) {
    return { field: 'heroPhoto', message: 'Hero photo: choose one of the approved photos.', ok: false };
  }

  const data: Record<string, unknown> = { heroPhoto: photoRaw || null, note: note.group };
  if (canApprove) data.published = formData.has(groupKey(id, 'published'));
  return { data, ok: true };
}

/** Whether the form has anything typed in, so an untouched new page is not created. */
export function groupPageHasContent(data: Record<string, unknown>): boolean {
  const note = data.note as Record<string, string> | undefined;
  return Boolean(note?.text || data.heroPhoto);
}

type Stored = Record<string, unknown>;

function boxText(group: unknown): string {
  if (!group || typeof group !== 'object') return '';
  const entries = Object.entries(group as Record<string, unknown>)
    .filter(([key]) => key === 'text' || PAGE_LANGUAGES.some(({ code }) => code === key))
    .map(([key, text]) => [key, typeof text === 'string' ? text.trim() : ''])
    .filter(([, text]) => text)
    .sort(([a], [b]) => String(a).localeCompare(String(b)));
  return JSON.stringify(entries);
}

function comparable(doc: Stored, languages: string[]): string {
  const keep = (group: unknown) => {
    if (!group || typeof group !== 'object') return {};
    const source = group as Record<string, unknown>;
    return Object.fromEntries(['text', ...languages].map((key) => [key, source[key]]));
  };
  return JSON.stringify({
    heroPhoto: doc.heroPhoto || null,
    note: boxText(keep(doc.note)),
    published: 'published' in doc ? Boolean(doc.published) : undefined,
  });
}

/**
 * Whether the submitted data differs from what is stored, so untouched pages are
 * not saved. Only the venue's languages are compared; other stored translations
 * are not on the form.
 */
export function groupPageChanged(stored: Stored, data: Record<string, unknown>, slug: string): boolean {
  const languages = pageLanguagesFor(slug);
  const before = { ...stored };
  if (!('published' in data)) delete before.published;
  return comparable(before, languages) !== comparable(data, languages);
}
