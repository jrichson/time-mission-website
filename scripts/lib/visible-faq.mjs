// The questions and answers a visitor can read on a page, in the order FAQPage
// structured data lists them: the venue FAQ block, then the FAQ accordion. Shared by the pages that emit FAQPage and by
// scripts/check-schema-output.js, which requires the two to match exactly.

export function decodeFaqText(value) {
  return String(value)
    .replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

const PATTERNS = [
  /<button class="mini-faq-q">([\s\S]*?)<svg[\s\S]*?<div class="mini-faq-a">\s*<p\b[^>]*>([\s\S]*?)<\/p>/g,
  /<button class="faq-question"[^>]*>\s*<span>([\s\S]*?)<\/span>[\s\S]*?<div class="faq-answer-content">([\s\S]*?)<\/div>/g,
  // The groups page: the question sits straight in the button, the answer in a paragraph.
  /<button type="button" class="faq-question"[^>]*>(?!\s*<span>)([\s\S]*?)<svg[\s\S]*?<div class="faq-answer">\s*<p\b[^>]*>([\s\S]*?)<\/p>/g,
];

export function visibleFaqEntries(html) {
  return PATTERNS.flatMap((pattern) =>
    [...String(html).matchAll(pattern)].map((match) => ({ q: decodeFaqText(match[1]), a: decodeFaqText(match[2]) })),
  );
}

/**
 * The FAQPage node with the questions and answers the page itself shows. An answer with a
 * link in it is translated on the page piece by piece, so a translated page is the only
 * place its full text exists. Unchanged when the page shows a different number of
 * questions; check-schema-output.js reports that.
 */
export function faqPageFromVisible(node, html) {
  const visible = visibleFaqEntries(html);
  if (!Array.isArray(node.mainEntity) || node.mainEntity.length !== visible.length) return node;
  return {
    ...node,
    mainEntity: node.mainEntity.map((question, index) => ({
      ...question,
      name: visible[index].q,
      acceptedAnswer: { ...question.acceptedAnswer, text: visible[index].a },
    })),
  };
}
