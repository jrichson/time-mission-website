import { parse } from 'parse5';
import { describe, expect, it } from 'vitest';
import { attr, matches, text } from '../scripts/static-smoke/dom.mjs';

function elements(html) {
  const out = [];
  (function walk(node, parent) {
    for (const child of node.childNodes || []) {
      if (!child.tagName) continue;
      child._parentElement = parent;
      out.push(child);
      walk(child.tagName === 'template' && child.content ? child.content : child, child);
    }
  })(parse(html), null);
  return out;
}

const html = `<!doctype html><html lang="nl"><body>
  <nav id="nav" class="nav nav--no-ticker"><a class="btn btn-tickets" href="/dallas?book=1" data-tm-roller-checkout>Book Now</a></nav>
  <main><section class="hero"><h1>Time  Mission <span>Dallas</span></h1><script>var x = 1;</script></section>
  <ul class="list"><li><a href="https://ecom.roller.app/x">one</a></li></ul></main>
  <template><div class="later">x</div></template>
</body></html>`;
const all = elements(html);
const select = (selector) => all.filter((el) => matches(el, selector));

describe('static smoke selector matching', () => {
  it('matches tags, ids, classes and attributes', () => {
    expect(select('#nav')).toHaveLength(1);
    expect(select('nav.nav.nav--no-ticker')).toHaveLength(1);
    expect(select('a[data-tm-roller-checkout]')).toHaveLength(1);
    expect(select('a[href="/dallas?book=1"]')).toHaveLength(1);
    expect(select('a[href^="https://ecom.roller.app"]')).toHaveLength(1);
    expect(select('a[href$="book=1"]')).toHaveLength(1);
    expect(select('a[href*="roller"]')).toHaveLength(1);
    expect(select('a:not(.btn)')).toHaveLength(1);
  });

  it('handles descendant, child and list selectors', () => {
    expect(select('main h1 span')).toHaveLength(1);
    expect(select('main > section > h1')).toHaveLength(1);
    expect(select('main > h1')).toHaveLength(0);
    expect(select('ul.list a, #nav a')).toHaveLength(2);
    expect(select('.later')).toHaveLength(1);
  });

  it('reads collapsed text without scripts, and attributes', () => {
    expect(text(select('h1')[0])).toBe('Time Mission Dallas');
    expect(text(select('section.hero')[0])).toBe('Time Mission Dallas');
    expect(attr(select('html')[0], 'lang')).toBe('nl');
    expect(attr(select('nav')[0], 'missing')).toBeNull();
  });

  it('rejects selectors it cannot evaluate instead of matching nothing', () => {
    expect(() => select('a:visible')).toThrow(/unsupported selector/);
  });
});
