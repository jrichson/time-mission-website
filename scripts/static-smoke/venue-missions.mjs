// Location pages come from more than one template, so this reads the built pages themselves.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { DIST, attr, page, text } from './dom.mjs';

const region = String(process.env.TM_SITE_PROFILE || 'us').trim().toLowerCase() === 'eu' ? 'europe' : 'us';

export const checks = [
  {
    name: 'location pages show only missions the venue has',
    run() {
      const { locations } = JSON.parse(fs.readFileSync(path.join(DIST, 'data/locations.json'), 'utf8'));
      const missions = page('/missions');
      const missionIds = new Map(missions.$$('.portal-card').map((card) => {
        const id = attr(card, 'data-mission-id');
        return [text(missions.$(`.portal-card[data-mission-id="${id}"] .portal-title`)), id];
      }));
      const venues = locations.filter((location) => location.region === region && location.status === 'open');
      assert.ok(venues.length > 0, `open ${region} venues`);
      for (const { slug, hiddenMissionIds = [] } of venues) {
        const shown = page(`/${slug}`).$$('.experience-card .experience-title').map((title) => missionIds.get(text(title)));
        assert.ok(shown.length > 0, `/${slug} has a missions carousel`);
        for (const id of shown) {
          assert.ok(id, `/${slug}: every carousel mission has a card on /missions`);
          assert.ok(!hiddenMissionIds.includes(id), `/${slug} shows ${id}, which it does not have`);
        }
      }
    },
  },
];
