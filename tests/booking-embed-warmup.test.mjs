import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const read = (rel) => fs.readFileSync(path.resolve(import.meta.dirname, '..', rel), 'utf8');

function fakeHead() {
  const links = [];
  return {
    links,
    querySelectorAll() { return links.slice(); },
    appendChild(link) {
      link.parentNode = this;
      links.push(link);
    },
    removeChild(link) { links.splice(links.indexOf(link), 1); },
  };
}

function fakeLink() {
  const attrs = {};
  return {
    rel: '',
    as: '',
    set href(value) { attrs.href = value; },
    get href() { return attrs.href; },
    setAttribute(name, value) { attrs[name] = value; },
    getAttribute(name) { return name in attrs ? attrs[name] : null; },
  };
}

describe('Roller checkout warm-up', () => {
  function loadAdapters(rollerScriptPresent = false) {
    const head = fakeHead();
    const document = {
      head,
      createElement: fakeLink,
      getElementById: (id) => (rollerScriptPresent && id === 'roller-checkout' ? {} : null),
    };
    const window = { TMBookingJourney: {}, document };
    vm.runInNewContext(read('js/booking-navigation-adapters.js'), { window, document, URL });
    return { adapters: window.TMBookingNavigationAdapters, head };
  }
  const checkout = 'https://book.manassas.timemission.com/timemissionmanassasmall/onlinecheckout/en-us/home';
  const summary = (head) => head.links.map((link) => `${link.rel} ${link.href}`);

  it('opens connections and prefetches the Roller script without running it', () => {
    const { adapters, head } = loadAdapters();
    expect(adapters.warmRollerCheckout(checkout)).toBe(true);
    expect(summary(head)).toEqual([
      'preconnect https://cdn.rollerdigital.com',
      'preconnect https://book.manassas.timemission.com',
      'prefetch https://cdn.rollerdigital.com/scripts/widget/checkout_iframe.js',
    ]);
    expect(head.links.some((link) => link.rel === 'preload')).toBe(false);
  });

  it('adds each hint once, and reopens connections only when asked to refresh', () => {
    const { adapters, head } = loadAdapters();
    adapters.warmRollerCheckout(checkout);
    const first = head.links.slice();
    adapters.warmRollerCheckout(checkout);
    expect(head.links).toEqual(first);
    adapters.warmRollerCheckout(checkout, { refresh: true });
    expect(head.links).toHaveLength(3);
    expect(head.links.filter((link) => link.rel === 'preconnect').every((link) => !first.includes(link))).toBe(true);
    expect(head.links.filter((link) => link.rel === 'prefetch')).toEqual(first.filter((link) => link.rel === 'prefetch'));
  });

  it('ignores addresses that are not https checkouts', () => {
    const { adapters, head } = loadAdapters();
    expect(adapters.warmRollerCheckout('')).toBe(false);
    expect(adapters.warmRollerCheckout('/manassas?book=1')).toBe(false);
    expect(adapters.warmRollerCheckout('http://book.example.com/checkout')).toBe(false);
    expect(head.links).toHaveLength(0);
  });

  it('does not prefetch a script that is already on the page', () => {
    const { adapters, head } = loadAdapters(true);
    adapters.warmRollerCheckout(checkout);
    expect(summary(head).some((entry) => entry.startsWith('prefetch'))).toBe(false);
  });
});

describe('Briq widget open', () => {
  // The provider re-checks every 100 ms. Pressing Briq's toggle each time made it refetch its
  // configuration about a dozen times per open.
  function loadBriq({ mainAppearsAtTick }) {
    let tick = 0;
    let presses = 0;
    let timers = [];
    const classes = new Set();
    const main = {
      classList: { contains: (name) => classes.has(name), add() {}, remove() {}, toggle() {} },
      style: { setProperty() {}, removeProperty() {} },
      getBoundingClientRect: () => ({ width: 0, height: 0, top: 0, left: 0 }),
    };
    const element = () => ({
      classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
      style: { setProperty() {}, removeProperty() {} },
      setAttribute() {},
      getAttribute: () => null,
      removeAttribute() {},
      querySelector: () => null,
      appendChild() {},
      getBoundingClientRect: () => ({ width: 0, height: 0, top: 0, left: 0 }),
    });
    const widget = { ...element(), getAttribute: () => 'timemission-palisades', shadowRoot: { querySelector: () => (tick >= mainAppearsAtTick ? main : null) } };
    const container = { ...element(), querySelector: (selector) => (/briq-widget|bw-widget/.test(selector) ? widget : element()) };
    const toggle = { ...element(), click() { presses += 1; } };
    const document = {
      body: { dataset: { location: 'west-nyack' } },
      documentElement: { clientWidth: 1200, clientHeight: 800 },
      head: { appendChild() {} },
      createElement: element,
      getElementById: (id) => ({ 'briq-widget-container': container, 'briq-widget': widget })[id] || element(),
      querySelector(selector) {
        if (selector === '[data-briq-open-toggle]') return toggle;
        if (/script\[data-briq-widget-script\]/.test(selector)) return { getAttribute: (name) => (name === 'data-briq-widget-loaded' ? 'true' : null) };
        if (/briq|bw-widget/.test(selector)) return /container|Container/.test(selector) ? container : widget;
        return element();
      },
      querySelectorAll: () => [],
      addEventListener() {},
    };
    const window = {
      TMBookingJourney: { normalizeLocation: (value) => String(value || '').toLowerCase() },
      innerWidth: 1200,
      innerHeight: 800,
      addEventListener() {},
      getComputedStyle: () => ({}),
      document,
    };
    const setTimeoutFake = (fn, ms) => { timers.push({ fn, ms }); return timers.length; };
    vm.runInNewContext(read('js/booking-provider-briq.js'), {
      window,
      document,
      setTimeout: setTimeoutFake,
      clearTimeout() {},
      MutationObserver: class { observe() {} disconnect() {} },
    });
    return {
      provider: window.TMBookingBriq,
      presses: () => presses,
      open: () => classes.add('bw-open'),
      // Run pending timers; each round stands for one 100 ms re-check.
      advance(rounds) {
        for (let i = 0; i < rounds; i += 1) {
          tick += 1;
          const due = timers;
          timers = [];
          due.forEach((timer) => timer.fn());
        }
      },
    };
  }
  const palisades = { id: 'west-nyack', slug: 'west-nyack', briqWidget: { domain: 'timemission-palisades' } };

  it('presses the toggle once while Briq is opening, not on every re-check', () => {
    const briq = loadBriq({ mainAppearsAtTick: 0 });
    briq.provider.open(palisades);
    briq.advance(8);
    expect(briq.presses()).toBe(1);
  });

  it('presses again once the widget has mounted, and again after a second without a result', () => {
    const briq = loadBriq({ mainAppearsAtTick: 3 });
    briq.provider.open(palisades);
    briq.advance(2);
    const beforeMount = briq.presses();
    briq.advance(4);
    expect(briq.presses()).toBe(beforeMount + 1);
    briq.advance(12);
    expect(briq.presses()).toBe(beforeMount + 2);
  });
});
