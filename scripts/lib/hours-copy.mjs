// Build-time translation of venue hours copy: holiday names and hours text in elements
// marked data-i18n-hours (the footer hours table and the "Visiting" block).
//
// The hand-written page catalog wins when it has the string; otherwise js/hours-copy-i18n.js
// builds the translation from the recognized formats. Anything left keeps its English text
// and is reported, so new CMS text never fails the build.
import hoursCopyI18n from '../../js/hours-copy-i18n.js';

const MARKED_ELEMENT = /(<([a-z][\w:-]*)\b[^>]*\sdata-i18n-hours(?:=(["'])[^"']*\3)?[^>]*>)([^<]*)(<\/\2>)/gi;

function decodeEntities(value) {
  return String(value)
    .replace(/&#(\d+);/g, (_match, code) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_match, code) => String.fromCodePoint(Number.parseInt(code, 16)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

function htmlEscape(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function hoursCopyTranslation(text, locale, catalog = {}) {
  const source = String(text || '').replace(/\s+/g, ' ').trim();
  if (!source) return null;
  const fromCatalog = catalog[source];
  if (typeof fromCatalog === 'string' && fromCatalog.trim()) return fromCatalog;
  return hoursCopyI18n.translate(source, locale);
}

/**
 * Translates every data-i18n-hours element in the page. `untranslated` (a Set) collects the
 * English strings that had no translation, so the build can report them.
 */
export function localizeHoursCopy(html, locale, catalog = {}, untranslated = null) {
  if (!hoursCopyI18n.locales.includes(locale)) return html;
  return String(html).replace(MARKED_ELEMENT, (full, open, _tag, _quote, body, close) => {
    const source = decodeEntities(body).replace(/\s+/g, ' ').trim();
    if (!source) return full;
    const translated = hoursCopyTranslation(source, locale, catalog);
    if (translated == null) {
      untranslated?.add(source);
      return full;
    }
    const leading = body.match(/^\s*/)[0];
    const trailing = body.match(/\s*$/)[0];
    return `${open}${leading}${htmlEscape(translated)}${trailing}${close}`;
  });
}
