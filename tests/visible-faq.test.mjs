import { describe, expect, it } from 'vitest';
import { faqPageFromVisible, visibleFaqEntries } from '../scripts/lib/visible-faq.mjs';

const page = `<button class="faq-question"><span>¿Podemos rentar la sede?</span></button>
  <div class="faq-answer-content">Sí, consulta la página <a href="/es/groups/corporate">Eventos corporativos</a> para más información.</div>`;
const node = (count) => ({
  '@type': 'FAQPage',
  mainEntity: Array.from({ length: count }, () => ({
    '@type': 'Question',
    name: 'Can we rent the venue?',
    acceptedAnswer: { '@type': 'Answer', text: 'Yes, see our Corporate Events page for more.' },
  })),
});

describe('questions a page shows', () => {
  it('reads the groups page, whose questions have no inner span', () => {
    const item = (q, a) => `<div class="faq-item"><button type="button" class="faq-question" aria-expanded="false">
      ${q}
      <svg viewBox="0 0 24 24"></svg></button>
      <div class="faq-answer">
        <p>${a}</p>
      </div></div>`;
    expect(visibleFaqEntries(item('How do I book?', 'Online.') + item('Is there parking?', '<span data-i18n-fact>Yes, free.</span>'))).toEqual([
      { q: 'How do I book?', a: 'Online.' },
      { q: 'Is there parking?', a: 'Yes, free.' },
    ]);
  });
});

describe('FAQ markup on a translated page', () => {
  it('uses the full translated answer when the answer contains a link', () => {
    expect(faqPageFromVisible(node(1), page).mainEntity).toEqual([{
      '@type': 'Question',
      name: '¿Podemos rentar la sede?',
      acceptedAnswer: { '@type': 'Answer', text: 'Sí, consulta la página Eventos corporativos para más información.' },
    }]);
  });

  it('leaves the markup alone when the page shows a different number of questions', () => {
    expect(faqPageFromVisible(node(2), page)).toEqual(node(2));
  });
});
