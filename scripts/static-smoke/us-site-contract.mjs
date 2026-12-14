// Moved from tests/smoke/site-analytics.spec.js and tests/smoke/roller-guest-agent.spec.js:
// the US consent profile and the Roller Guest Agent configuration are scripts the build
// writes into each page.
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { attr, distExists, distFile, page } from './dom.mjs';
import { runInlineScripts } from './site-contract.mjs';

/**
 * window.RollerGuestAgent after running, in page order, every inline or local script on the
 * page that mentions it. A script that sets it from anywhere else would be missed, so the
 * check also requires the configuration to come from a script it can read.
 */
function rollerGuestAgent(route) {
  const built = page(route);
  const window = {};
  const context = vm.createContext({ window });
  for (const el of built.$$('script')) {
    const src = attr(el, 'src');
    let source = '';
    if (!src) source = (el.childNodes || []).map((child) => child.value || '').join('');
    else if (src.startsWith('/') && !src.startsWith('//')) {
      const file = src.split(/[?#]/)[0].slice(1);
      if (distExists(file)) source = distFile(file);
    }
    if (source.includes('RollerGuestAgent')) vm.runInContext(source, context);
  }
  return window.RollerGuestAgent;
}

export const checks = [
  {
    name: 'US deployment exposes its open consent profile on published routes',
    profile: 'us',
    run() {
      for (const route of ['/houston', '/contact', '/contact-thank-you', '/faq']) {
        const { dataLayer } = runInlineScripts(route, "event: 'tm_tagging_config'");
        const profile = dataLayer.find((entry) => entry && entry.event === 'tm_tagging_config')?.consent_profile || '';
        assert.equal(profile, 'us_open', `${route}: consent profile`);
      }
    },
  },
  {
    name: 'Houston alone loads the supplied Guest Agent configuration',
    profile: 'us',
    run() {
      assert.deepEqual(JSON.parse(JSON.stringify(rollerGuestAgent('/houston') ?? null)), {
        venueId: 22911,
        agentId: 'cf759e92-062d-46fe-91d4-fea07876839a',
        bffBase: 'https://gx-chat-us.rolleriq.com',
      }, '/houston: window.RollerGuestAgent');
      for (const route of ['/', '/philadelphia', '/manassas']) {
        const built = page(route);
        assert.equal(built.$$('script[src*="guest-agent"]').length, 0, `${route}: no Guest Agent script`);
        assert.equal(rollerGuestAgent(route), undefined, `${route}: window.RollerGuestAgent`);
      }
    },
  },
];
