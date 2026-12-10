import { describe, expect, it, vi } from 'vitest';
import { createBrowserContext, createEventTarget, runScript } from './browser-contract-helpers.mjs';

function carousel(mobile, attrs = {}) {
  const frames = [];
  const measure = vi.fn(() => 300);
  const card = { get offsetWidth() { return measure(); } };
  const style = { setProperty(name, value) { this[name] = value; } };
  const track = {
    ...createEventTarget(),
    style,
    querySelectorAll: () => [card, card],
    getAttribute: (name) => (name in attrs ? attrs[name] : null),
    setAttribute(name, value) { attrs[name] = value; },
  };
  let enter, exit;
  const browser = createBrowserContext({
    matchMedia: () => ({ matches: mobile }),
    setInterval: vi.fn(() => 1),
    clearInterval: vi.fn(),
    TMPageWidgets: {
      motionIsPaused: () => false,
      prefersReducedMotion: () => false,
      runWhenVisible(_element, onEnter, onExit) { enter = onEnter; exit = onExit; },
    },
  });
  browser.document.getElementById = (id) => id === 'experiencesScroll' ? track : null;
  browser.context.getComputedStyle = () => ({ gap: '24' });
  browser.context.requestAnimationFrame = (callback) => { frames.push(callback); return frames.length; };
  browser.context.cancelAnimationFrame = vi.fn();
  runScript('js/page-widgets-experiences.js', browser.context);
  browser.window.TMPageWidgets.initExperiencesCarousel();
  return { ...browser, frames, measure, track, enter, exit };
}

describe('experience carousel performance', () => {
  it('uses the phone step timer without scheduling idle animation frames', () => {
    const view = carousel(true);
    view.enter();
    view.enter();
    expect(view.window.setInterval).toHaveBeenCalledTimes(1);
    expect(view.frames).toHaveLength(0);
    view.exit();
    expect(view.window.clearInterval).toHaveBeenCalledWith(1);
  });

  it('moves desktop cards without remeasuring layout each frame, then refreshes on resize', () => {
    const view = carousel(false);
    const initialReads = view.measure.mock.calls.length;
    view.enter();
    for (let frame = 0; frame < 5; frame++) view.frames.shift()();
    expect(view.track.style.transform).not.toBe('translateX(0px)');
    expect(view.measure).toHaveBeenCalledTimes(initialReads);
    view.window.dispatchEvent({ type: 'resize' });
    expect(view.measure.mock.calls.length).toBeGreaterThan(initialReads);
  });

  it('glides continuously, left to right, on wider screens when the ticker asks for it', () => {
    const view = carousel(false, { 'data-marquee': 'continuous', 'data-marquee-direction': 'right' });
    view.enter();
    expect(view.window.setInterval).not.toHaveBeenCalled();
    const positions = [];
    for (let frame = 0; frame < 3; frame++) {
      view.frames.shift()();
      positions.push(Number(/translateX\((-?[\d.]+)px\)/.exec(view.track.style.transform)[1]));
    }
    expect(positions[1]).toBeGreaterThan(positions[0]);
    expect(positions[2]).toBeGreaterThan(positions[1]);
  });

  it('leaves the continuous row to hand swiping on phones: no timer, no frames, no transform', () => {
    // Sliding one very wide layer by transform goes blank in iPhone Safari.
    const view = carousel(true, { 'data-marquee': 'continuous', 'data-marquee-direction': 'right' });
    view.enter();
    expect(view.window.setInterval).not.toHaveBeenCalled();
    expect(view.frames).toHaveLength(0);
    expect(view.track.style.transform).toBeUndefined();
    // A scrolling row has to be reachable by keyboard.
    expect(view.track.getAttribute('tabindex')).toBe('0');
  });
});
