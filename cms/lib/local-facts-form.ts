// Reads one venue's local facts from the /locations/facts form and checks it.
// Kept apart from the page so the rules can be tested.
import {
  FACT_LANGUAGES,
  factMaxLength,
  LANDMARK_MAX_LENGTH,
  MAX_NEARBY_TOWNS,
  TEXT_FACTS,
  factLanguagesFor,
} from './local-facts.js';

export function factKey(id: number | string, field: string): string {
  return `facts:${id}:${field}`;
}

function value(formData: FormData, id: string, field: string): string {
  const raw = formData.get(factKey(id, field));
  return typeof raw === 'string' ? raw.replace(/\s+/g, ' ').trim() : '';
}

function problem(text: string, maxLength: number): string | null {
  if (/[<>]/.test(text)) return 'Use plain text without < or >.';
  if (text.length > maxLength) return `Keep it to ${maxLength} characters (it has ${text.length}).`;
  return null;
}

/** Towns typed one per line or separated by commas, without duplicates. */
export function parseTowns(raw: string): string[] {
  const seen = new Set<string>();
  return raw
    .split(/[\n,]/)
    .map((town) => town.replace(/\s+/g, ' ').trim())
    .filter((town) => {
      const key = town.toLowerCase();
      if (!town || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

export type FactsFormResult =
  | { data: Record<string, unknown>; ok: true }
  | { field: string; message: string; ok: false };

/**
 * The data to save for one venue. Translation boxes are only on the form for
 * the venue's languages; other stored translations are left as they are.
 * `canApprove` is false for venue managers, who never change Approved.
 */
export function factsDataFromForm(
  formData: FormData,
  id: string,
  slug: string,
  { canApprove }: { canApprove: boolean },
): FactsFormResult {
  const landmark = value(formData, id, 'landmark');
  const landmarkProblem = problem(landmark, LANDMARK_MAX_LENGTH);
  if (landmarkProblem) return { field: 'landmark', message: landmarkProblem, ok: false };

  const data: Record<string, unknown> = {
    landmark,
    landmarkIsInside: Boolean(landmark) && formData.has(factKey(id, 'landmarkIsInside')),
  };

  const languages = factLanguagesFor(slug);
  for (const fact of TEXT_FACTS) {
    const english = value(formData, id, `${fact.name}.text`);
    const englishProblem = problem(english, factMaxLength(fact.name));
    if (englishProblem) return { field: `${fact.name}.text`, message: `${fact.label}: ${englishProblem}`, ok: false };
    const group: Record<string, string> = { text: english };
    for (const { code, label } of FACT_LANGUAGES) {
      if (!languages.includes(code)) continue;
      const translated = value(formData, id, `${fact.name}.${code}`);
      const translatedProblem = problem(translated, factMaxLength(fact.name, code));
      if (translatedProblem) {
        return { field: `${fact.name}.${code}`, message: `${fact.label} (${label}): ${translatedProblem}`, ok: false };
      }
      if (translated && !english) {
        return {
          field: `${fact.name}.text`,
          message: `${fact.label}: add the English too, or clear the ${label}.`,
          ok: false,
        };
      }
      group[code] = translated;
    }
    data[fact.name] = group;
  }

  const towns = parseTowns(String(formData.get(factKey(id, 'nearbyTowns')) ?? ''));
  if (towns.length > MAX_NEARBY_TOWNS) {
    return { field: 'nearbyTowns', message: `List up to ${MAX_NEARBY_TOWNS} towns and areas.`, ok: false };
  }
  for (const town of towns) {
    const townProblem = problem(town, LANDMARK_MAX_LENGTH);
    if (townProblem) return { field: 'nearbyTowns', message: `${town.slice(0, 30)}: ${townProblem}`, ok: false };
  }
  data.nearbyTowns = towns.map((name) => ({ name }));

  if (canApprove) data.published = formData.has(factKey(id, 'published'));
  return { data, ok: true };
}

type StoredFacts = Record<string, unknown> & { nearbyTowns?: Array<{ name?: string | null }> | null };

/** Whether the submitted data differs from what is stored, so untouched venues are not saved. */
export function factsChanged(stored: StoredFacts, data: Record<string, unknown>): boolean {
  const norm = (input: unknown) => (typeof input === 'string' ? input.trim() : input ?? '');
  for (const [field, next] of Object.entries(data)) {
    const current = stored[field];
    if (field === 'nearbyTowns') {
      const before = (Array.isArray(current) ? current : []).map((row) => norm((row as { name?: unknown })?.name));
      const after = (next as Array<{ name: string }>).map((row) => row.name);
      if (before.join('\n') !== after.join('\n')) return true;
    } else if (next && typeof next === 'object') {
      const group = (current && typeof current === 'object' ? current : {}) as Record<string, unknown>;
      for (const [key, text] of Object.entries(next as Record<string, unknown>)) {
        if (norm(group[key]) !== norm(text)) return true;
      }
    } else if (typeof next === 'boolean') {
      if (Boolean(current) !== next) return true;
    } else if (norm(current) !== norm(next)) {
      return true;
    }
  }
  return false;
}
