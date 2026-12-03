// Reads one group page from the /locations/groups form and checks it.
// Kept apart from the page so the rules can be tested.
import {
  ANSWER_MAX_LENGTH,
  INTRO_MAX_LENGTH,
  MAX_GROUP_SIZE_LIMIT,
  MAX_POINTS,
  MAX_QUESTIONS,
  PAGE_LANGUAGES,
  POINT_MAX_LENGTH,
  QUESTION_MAX_LENGTH,
  pageLanguagesFor,
  plainTextProblem,
} from './local-group-pages.js';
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
    const problem = plainTextProblem(translated, maxLength);
    if (problem) return { field: `${field}.${code}`, message: `${label} (${language}): ${problem}`, ok: false };
    if (translated && !english) {
      return { field: `${field}.text`, message: `${label}: add the English too, or clear the ${language}.`, ok: false };
    }
    group[code] = translated;
  }
  return { group, ok: true };
}

/**
 * The data to save for one page. Empty points and questions are dropped, so a
 * cleared row disappears. A question needs its answer and the other way round.
 * `canApprove` is false for venue managers, who never change Approved.
 */
export function groupPageDataFromForm(
  formData: FormData,
  id: string,
  slug: string,
  { canApprove }: { canApprove: boolean },
): GroupPageFormResult {
  const intro = readBox(formData, id, slug, { field: 'intro', label: 'Intro', maxLength: INTRO_MAX_LENGTH });
  if (!intro.ok) return intro;

  const points: Array<{ point: Record<string, string> }> = [];
  for (let index = 0; index < MAX_POINTS; index += 1) {
    const point = readBox(formData, id, slug, {
      field: `points.${index}`,
      label: `Point ${index + 1}`,
      maxLength: POINT_MAX_LENGTH,
    });
    if (!point.ok) return point;
    if (point.group.text) points.push({ point: point.group });
  }

  const questions: Array<{ answer: Record<string, string>; question: Record<string, string> }> = [];
  for (let index = 0; index < MAX_QUESTIONS; index += 1) {
    const question = readBox(formData, id, slug, {
      field: `questions.${index}.question`,
      label: `Question ${index + 1}`,
      maxLength: QUESTION_MAX_LENGTH,
    });
    if (!question.ok) return question;
    const answer = readBox(formData, id, slug, {
      field: `questions.${index}.answer`,
      label: `Answer ${index + 1}`,
      maxLength: ANSWER_MAX_LENGTH,
    });
    if (!answer.ok) return answer;
    if (question.group.text && !answer.group.text) {
      return { field: `questions.${index}.answer.text`, message: `Question ${index + 1}: add an answer, or clear the question.`, ok: false };
    }
    if (answer.group.text && !question.group.text) {
      return { field: `questions.${index}.question.text`, message: `Answer ${index + 1}: add the question, or clear the answer.`, ok: false };
    }
    if (question.group.text) questions.push({ answer: answer.group, question: question.group });
  }

  const sizeRaw = value(formData, id, 'maxGroupSize');
  let maxGroupSize: number | null = null;
  if (sizeRaw) {
    const size = Number(sizeRaw);
    if (!Number.isInteger(size) || size < 1 || size > MAX_GROUP_SIZE_LIMIT) {
      return { field: 'maxGroupSize', message: `Largest group: use a whole number from 1 to ${MAX_GROUP_SIZE_LIMIT}.`, ok: false };
    }
    maxGroupSize = size;
  }

  const photoRaw = value(formData, id, 'heroPhoto');
  if (photoRaw && !groupPagePhoto(photoRaw)) {
    return { field: 'heroPhoto', message: 'Hero photo: choose one of the approved photos.', ok: false };
  }

  const data: Record<string, unknown> = { heroPhoto: photoRaw || null, intro: intro.group, maxGroupSize, points, questions };
  if (canApprove) data.published = formData.has(groupKey(id, 'published'));
  return { data, ok: true };
}

/** Whether the form has anything typed in, so an untouched new page is not created. */
export function groupPageHasContent(data: Record<string, unknown>): boolean {
  const intro = data.intro as Record<string, string> | undefined;
  return Boolean(
    intro?.text ||
      (data.points as unknown[])?.length ||
      (data.questions as unknown[])?.length ||
      data.maxGroupSize ||
      data.heroPhoto,
  );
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
  const rows = (input: unknown) => (Array.isArray(input) ? (input as Stored[]) : []);
  const hasText = (group: unknown) => Boolean(group && typeof group === 'object' && String((group as Stored).text ?? '').trim());
  // Empty rows are never saved from the form, so a stored empty row is not a difference.
  const points = rows(doc.points).filter((row) => hasText(row.point));
  const questions = rows(doc.questions).filter((row) => hasText(row.question));
  return JSON.stringify({
    answers: questions.map((row) => boxText(keep(row.answer))),
    heroPhoto: doc.heroPhoto || null,
    intro: boxText(keep(doc.intro)),
    maxGroupSize: Number(doc.maxGroupSize) || null,
    points: points.map((row) => boxText(keep(row.point))),
    published: 'published' in doc ? Boolean(doc.published) : undefined,
    questions: questions.map((row) => boxText(keep(row.question))),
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
