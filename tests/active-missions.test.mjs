import fs from 'node:fs';
import { describe, expect, it } from 'vitest';

import { ACTIVE_MISSIONS_SNAPSHOT as snapshot } from '../cms/migration-data/20270102_active_missions_snapshot';
import { buildOpenLocationPage } from '../src/lib/location-page-shell';
import antwerpMainRaw from '../src/partials/antwerp-main.frag.txt?raw';

const root = new URL('../', import.meta.url);
const read = (file) => fs.readFileSync(new URL(file, root), 'utf8');
const locations = JSON.parse(read('data/locations.json')).locations;
const missionCards = new Map(
  [...read('src/partials/missions-main.frag.txt').matchAll(/data-mission-id="(\d{4})"[\s\S]*?portal-title">([^<]*)</g)]
    .map(([, id, title]) => [title, id]),
);
const cardIds = [...missionCards.values()];

describe('active missions per venue', () => {
  it.each(Object.entries(snapshot.active))('shows %s every mission it has a card for, and no others', (slug, active) => {
    const hidden = locations.find((location) => location.slug === slug).hiddenMissionIds;
    expect(cardIds.filter((id) => !hidden.includes(id)).sort()).toEqual(active.filter((id) => cardIds.includes(id)));
  });

  it('gives the CMS the same corrected lists as the code fallback', () => {
    for (const [slug, hidden] of Object.entries(snapshot.hidden)) {
      expect(locations.find((location) => location.slug === slug).hiddenMissionIds).toEqual(hidden);
    }
  });

  it.each(Object.entries(snapshot.active))('puts six missions %s has on its page, each with a loop copy', (slug, active) => {
    const { mainHtml } = buildOpenLocationPage({ slug, ...(slug === 'antwerp' ? { mainRaw: antwerpMainRaw } : {}) });
    const cards = [...mainHtml.matchAll(/<div class="experience-card"( aria-hidden="true")?>[\s\S]*?experience-title">([^<]*)</g)];
    const ids = (copies) => cards.filter(([, hidden]) => Boolean(hidden) === copies).map(([, , title]) => missionCards.get(title));
    expect(new Set(ids(false)).size).toBe(6);
    expect(ids(true)).toEqual(ids(false));
    for (const id of ids(false)) expect(active).toContain(id);
  });
});
