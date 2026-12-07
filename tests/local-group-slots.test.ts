import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import { PAGE_FACTS } from '../cms/lib/local-group-pages.js';
import { LOCAL_SLOTS, answerLocalSlots, type LocalGroupPageId } from '../src/lib/local-venue-pages';
import { visibleFaqEntries } from '../scripts/lib/visible-faq.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const partial = (page: LocalGroupPageId) =>
  fs.readFileSync(path.join(root, `src/partials/${page === 'hub' ? 'groups' : page}-main.frag.txt`), 'utf8');
const pages = Object.keys(LOCAL_SLOTS) as LocalGroupPageId[];

const manassas = JSON.parse(fs.readFileSync(path.join(root, 'data/locations.json'), 'utf8')).locations.find(
  (location: { slug: string }) => location.slug === 'manassas',
);
const venue = (facts: Record<string, string>) => ({ ...manassas, venueFacts: { facts, translations: {} } });

describe('"varies by location" lines on the national group pages', () => {
  it.each(pages)('%s: each line is found exactly once', (page) => {
    const html = partial(page);
    for (const slot of LOCAL_SLOTS[page]) {
      expect(html.split(slot.starts).length - 1, slot.starts).toBe(1);
    }
  });

  it.each(pages)('%s: the facts that make a page its own Google page all answer a line on it', (page) => {
    const answered = new Set(LOCAL_SLOTS[page].flatMap((slot) => slot.facts));
    for (const fact of (PAGE_FACTS as Record<string, string[]>)[page]) expect(answered.has(fact as never), fact).toBe(true);
  });
});

describe('answering the lines from local facts', () => {
  it('keeps the national wording when the venue has no matching fact', () => {
    const html = partial('birthdays');
    const result = answerLocalSlots(html, venue({ where: 'Inside the mall.' }) as never, 'birthdays');
    // Prices come from the checkout, not local facts, so that line is still answered.
    expect(result.html).toContain('Minimum group size is typically 8 guests.');
    expect(result.html).toContain('Food and drink offerings vary by location.');
    expect(result.html).not.toContain('Starting at a flat rate per guest, pricing varies by location.');
  });

  it('answers each line once and drops a question the page already answered', () => {
    const facts = {
      largestGroup: 'Parties of up to 40 guests.',
      foodAndCake: 'Pizza can be added. Bring your own cake.',
      eventSpace: 'A party table seats 30.',
    };
    const result = answerLocalSlots(partial('birthdays'), venue(facts) as never, 'birthdays');
    const faqs = visibleFaqEntries(result.html);
    expect(faqs.find((entry: { q: string }) => entry.q.startsWith('How many kids'))?.a).toBe('Parties of up to 40 guests.');
    expect(faqs.find((entry: { q: string }) => entry.q.startsWith('Can we bring cake'))?.a).toBe(
      'Pizza can be added. Bring your own cake. A party table seats 30.',
    );
    // "Is food available at the venue?" would repeat the food fact, so it is gone.
    expect(faqs.some((entry: { q: string }) => entry.q.startsWith('Is food available'))).toBe(false);
    expect(faqs.map((entry: { q: string }) => entry.q)).toContain("What's the deposit and cancellation policy?");
    expect(result.html.split('Pizza can be added.').length - 1).toBe(1);
    expect(result.html).toContain('<span data-i18n-fact>Parties of up to 40 guests.</span>');
    expect([...result.used].sort()).toEqual(['eventSpace', 'foodAndCake', 'largestGroup', 'prices']);
  });

  it('answers the field trip lunch question with food and parking', () => {
    const result = answerLocalSlots(
      partial('field-trips'),
      venue({ foodAndCake: 'Classes can eat at the food court.', parking: 'Buses unload at the north entrance.' }) as never,
      'field-trips',
    );
    expect(result.html).toContain(
      '<span data-i18n-fact>Classes can eat at the food court.</span> <span data-i18n-fact>Buses unload at the north entrance.</span>',
    );
    expect(result.used.has('parking')).toBe(true);
  });
});
