import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import { LOCATION_DETAIL_OPTIONS, LOCATION_MISSION_OPTIONS } from '../cms/lib/location-details-options.js';

// Contracts between the CMS and the site's own files. The CMS's own tests are in cms/tests.
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function read(rel: string): string {
  return fs.readFileSync(path.join(root, rel), 'utf8');
}

describe('build content stamp', () => {
  it('records when the build reads CMS content in the site profile', () => {
    const build = read('scripts/build-site-output.mjs');
    const finalize = read('scripts/finalize-site-profile.mjs');
    const check = read('scripts/check-site-profile-output.mjs');
    // The stamp is set before the first build step, which is the first to read the CMS.
    expect(build.indexOf('process.env.TM_CONTENT_AS_OF = cmsContentAsOf()')).toBeGreaterThan(-1);
    expect(build.indexOf('process.env.TM_CONTENT_AS_OF = cmsContentAsOf()')).toBeLessThan(build.indexOf('const steps = ['));
    expect(finalize).toContain("contentAsOf: String(process.env.TM_CONTENT_AS_OF || '').trim() || null");
    expect(check).toContain('contentAsOf must be null or an ISO timestamp');
  });
});

describe('CMS location options', () => {
  it('keeps CMS location options aligned with the code-owned location roster', () => {
    const locations = JSON.parse(read('data/locations.json')).locations as Array<{ name: string; slug: string }>;
    const rosterOptions = locations.map((loc) => ({ label: loc.name, value: loc.slug }));

    expect(LOCATION_DETAIL_OPTIONS).toEqual(rosterOptions);
  });

  it('keeps CMS mission options aligned with rendered mission cards', () => {
    const missionsMain = read('src/partials/missions-main.frag.txt');
    const renderedMissionIds = Array.from(missionsMain.matchAll(/data-mission-id="(\d{4})"/g), (match) => match[1]);

    expect(new Set(renderedMissionIds).size).toBe(renderedMissionIds.length);
    expect(LOCATION_MISSION_OPTIONS.map((option) => option.value)).toEqual(renderedMissionIds.sort());
  });
});

describe('releases ask the CMS to send "now live" emails', () => {
  it('is called at the end of a release without failing it', () => {
    const release = read('scripts/release.mjs');
    expect(release).toContain("new URL('/api/cms-change-notices/check', CMS_PRODUCTION.origin)");
    expect(release).toMatch(/async function notifyCmsLiveChanges\(\) \{\n  try \{/);
    expect(release.indexOf('await notifyCmsLiveChanges()')).toBeLessThan(release.indexOf('if (failure) fail(failure);'));
  });
});
