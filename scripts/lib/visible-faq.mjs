// The questions and answers a visitor can read on a page, in the order FAQPage
// structured data lists them: the venue FAQ block, then the FAQ accordion, then
// a local group page's questions. Shared by the pages that emit FAQPage and by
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
  /<div class="local-questions-item">\s*<h3\b[^>]*>([\s\S]*?)<\/h3>\s*<p\b[^>]*>([\s\S]*?)<\/p>/g,
];

export function visibleFaqEntries(html) {
  return PATTERNS.flatMap((pattern) =>
    [...String(html).matchAll(pattern)].map((match) => ({ q: decodeFaqText(match[1]), a: decodeFaqText(match[2]) })),
  );
}
