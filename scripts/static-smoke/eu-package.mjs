// Moved from tests/smoke/eu-profile.spec.js: these read the EU package's files, not pages.
import assert from 'node:assert/strict';
import { distExists, distFile } from './dom.mjs';

export const checks = [
  {
    name: 'EU artifact exposes its identity and isolated location data',
    profile: 'eu',
    run() {
      assert.ok(distExists('data/site-profile.json'), 'data/site-profile.json is built');
      const marker = JSON.parse(distFile('data/site-profile.json'));
      assert.equal(marker.profile, 'eu');
      assert.equal(marker.origin, 'https://www.timemission.eu');
      assert.equal(marker.pagesProject, 'time-mission-website-eu');
      assert.deepEqual(marker.locales, ['en', 'nl', 'fr', 'es']);
      assert.equal(typeof marker.deploymentReady, 'boolean', 'deploymentReady is a boolean');

      const { locations } = JSON.parse(distFile('data/locations.json'));
      const houston = locations.find((location) => location.slug === 'houston');
      const antwerp = locations.find((location) => location.slug === 'antwerp');
      assert.ok(houston, 'houston is listed');
      assert.ok(antwerp, 'antwerp is listed');

      assert.equal(houston.externalUrl, 'https://www.timemission.com/houston');
      assert.equal(houston.bookingUrl, '');
      assert.equal(houston.pagePath, undefined, 'houston.pagePath');
      assert.equal(houston.groupFormUrls, undefined, 'houston.groupFormUrls');
      assert.equal(antwerp.pagePath, '/antwerp');
      assert.equal(antwerp.externalUrl, undefined, 'antwerp.externalUrl');
    },
  },
  {
    name: 'US venue HTML and form artifacts are absent from the EU package',
    profile: 'eu',
    run() {
      for (const relPath of [
        'houston.html',
        'houston/spinandscore/rules.html',
        'nl/houston.html',
        'groups/inquire/manassas/default.html',
        'group-form-thank-you/manassas/default.html',
      ]) {
        assert.equal(distExists(relPath), false, `${relPath} must not be built`);
      }

      const redirects = distFile('_redirects');
      for (const line of [
        '/houston/spinandscore/rules https://www.timemission.com/houston/spinandscore/rules 301',
        '/nl/houston https://www.timemission.com/houston 301',
      ]) {
        assert.ok(redirects.includes(line), `_redirects has "${line}"`);
      }
    },
  },
  {
    name: 'EU sends the US-only Creator Program page to timemission.com',
    profile: 'eu',
    run() {
      for (const relPath of ['creators.html', 'nl/creators.html', 'philadelphia/creators.html', 'houston/holiday-party.html']) {
        assert.equal(distExists(relPath), false, `${relPath} must not be built`);
      }
      const redirects = distFile('_redirects');
      for (const line of [
        '/creators https://www.timemission.com/creators 301',
        '/es/creators https://www.timemission.com/es/creators 301',
      ]) {
        assert.ok(redirects.includes(line), `_redirects has "${line}"`);
      }
      assert.ok(!distFile('sitemap.xml').includes('/creators'), 'sitemap.xml does not list /creators');
    },
  },
];
