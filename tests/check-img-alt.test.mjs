import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const { checkPage } = require('../scripts/check-img-alt.js');

function errorsFor(body) {
  const errors = [];
  checkPage(`<!doctype html><html><head><title>t</title></head><body>${body}</body></html>`, 'page.html', errors);
  return errors;
}

describe('static image alt text check', () => {
  it('accepts described, decorative and labelled images', () => {
    expect(errorsFor('<img src="a.webp" alt="Players in the laser room">')).toEqual([]);
    expect(errorsFor('<img src="a.webp" alt>')).toEqual([]);
    expect(errorsFor('<img src="a.webp" alt="">')).toEqual([]);
    expect(errorsFor('<img src="a.webp" role="presentation">')).toEqual([]);
    expect(errorsFor('<div aria-hidden="true"><img src="a.webp"></div>')).toEqual([]);
    expect(errorsFor('<img src="a.webp" aria-label="Logo">')).toEqual([]);
    expect(errorsFor('<span id="cap">Mission map</span><img src="a.webp" aria-labelledby="cap">')).toEqual([]);
    expect(errorsFor('<svg role="img"><title>Star rating</title></svg>')).toEqual([]);
    expect(errorsFor('<div role="img" aria-label="5 stars"></div>')).toEqual([]);
    expect(errorsFor('<video muted autoplay loop></video>')).toEqual([]);
    expect(errorsFor('<video controls><track kind="captions" src="c.vtt"></video>')).toEqual([]);
  });

  it('fails an image with no alt attribute', () => {
    expect(errorsFor('<img src="/assets/hero.webp">')).toEqual([
      expect.stringContaining('page.html: image has no alt attribute'),
    ]);
  });

  it('fails an image inside a template, which scripts put on the page later', () => {
    expect(errorsFor('<template><img src="/assets/card.webp"></template>')).toHaveLength(1);
  });

  it('fails a label that points at nothing', () => {
    expect(errorsFor('<img src="a.webp" aria-labelledby="missing">')).toHaveLength(1);
  });

  it('fails alt text that is a file name', () => {
    expect(errorsFor('<img src="a.jpg" alt="IMG_1234.jpg">')).toHaveLength(1);
    expect(errorsFor('<img src="a.jpg" alt="hero-banner.webp">')).toHaveLength(1);
    expect(errorsFor('<img src="a.jpg" alt="DSC_0042">')).toHaveLength(1);
    expect(errorsFor('<img src="a.jpg" alt="Time Mission Philadelphia, 2.0 rooms">')).toEqual([]);
  });

  it('fails unlabelled role="img" elements, image buttons and videos with sound but no captions', () => {
    expect(errorsFor('<div role="img"></div>')).toHaveLength(1);
    expect(errorsFor('<svg role="img"></svg>')).toHaveLength(1);
    expect(errorsFor('<input type="image" src="go.png">')).toHaveLength(1);
    expect(errorsFor('<video controls src="a.mp4"></video>')).toHaveLength(1);
  });
});
