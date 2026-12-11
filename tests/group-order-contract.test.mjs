import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import groupTypesConfig from '../config/group-types.cjs';

const { GROUP_TYPE_IDS } = groupTypesConfig;

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const detailPartials = [
  'bachelor-ette-main.frag.txt',
  'birthdays-main.frag.txt',
  'bus-tours-main.frag.txt',
  'corporate-main.frag.txt',
  'date-night-main.frag.txt',
  'family-gatherings-main.frag.txt',
  'field-trips-main.frag.txt',
  'holidays-main.frag.txt',
  'private-events-main.frag.txt',
  'team-building-main.frag.txt',
  'youth-groups-main.frag.txt',
];

function read(relativePath) {
  return fs.readFileSync(path.join(root, relativePath), 'utf8');
}

// Only the cross-sell grid carries the order contract; body copy may link to any group page.
function crossSellOrder(markup) {
  const grid = markup.match(/<div class="event-page-cross-sell-grid">([\s\S]*?)<\/div>/);
  if (!grid) return [];
  return Array.from(grid[1].matchAll(/href="\/groups\/([a-z-]+)"/g), (match) => match[1]);
}

describe('canonical group order', () => {
  it('keeps data, navigation, the groups page, and all cross-sells aligned', () => {
    const groups = JSON.parse(read('src/data/site/groups.json'));
    const navigation = JSON.parse(read('src/data/site/navigation.json'));
    const main = read('src/partials/groups-main.frag.txt');
    const mainOrder = Array.from(
      main.matchAll(/<a href="\/groups\/([a-z-]+)" class="event-type-learn-more/g),
      (match) => match[1],
    );

    expect(groups.items.map((item) => item.id)).toEqual(GROUP_TYPE_IDS);
    expect(navigation.groups.map((item) => item.href.replace('/groups/', ''))).toEqual(GROUP_TYPE_IDS);
    expect(mainOrder).toEqual(GROUP_TYPE_IDS);

    for (const partial of detailPartials) {
      expect(crossSellOrder(read(`src/partials/${partial}`)), partial).toEqual(GROUP_TYPE_IDS);
    }
  });
});
