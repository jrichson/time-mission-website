import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import { routeRegistry } from '../src/lib/route-registry.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

describe('CMS existing-page seed migration', () => {
  it('covers every route registry canonical path', () => {
    const routes = routeRegistry.routes;
    const migrationFiles = [
      'cms/migration-data/20261001_scottsdale_snapshot.ts',
      'cms/migration-data/20261025_leaderboard_page_snapshot.ts',
      'cms/migration-data/20261209_seo_landing_pages_snapshot.ts',
      'cms/migration-data/20261210_location_offer_pages_snapshot.ts',
      'cms/migration-data/20261220_group_form_new_types_snapshot.ts',
      'cms/migration-data/20261016_dallas_signup_page_snapshot.ts',
      'cms/migration-data/20261021_creator_pages_snapshot.ts',
      'cms/migration-data/20261125_staff_signup_pages_snapshot.ts',
      'cms/migration-data/20261022_holiday_party_pages_snapshot.ts',
      'cms/migration-data/20261216_nashville_grand_opening_snapshot.ts',
      'cms/migration-data/20261022_brussels_late_night_special_snapshot.ts',
      'cms/migration-data/20261110_nashville_signup_page_snapshot.ts',
      'cms/migration-data/20261113_manassas_group_pages_snapshot.ts',
      'cms/migration-data/20260916_educators_pages_snapshot.ts',
      'cms/migration-data/20260908_admin_promotion_updates_snapshot.ts',
      'cms/migrations/20260508_201500_seed_site_pages.ts',
      'cms/migrations/20260811_210000_houston_back_to_school_pages.ts',
      'cms/migration-data/20260811_houston_back_to_school_pages_snapshot.ts',
      'cms/migrations/20260820_090000_philadelphia_educators_page.ts',
      'cms/migration-data/20260820_philadelphia_educators_page_snapshot.ts',
      'cms/migrations/20260820_100000_tm_ops_educators_pages.ts',
      'cms/migration-data/20260820_tm_ops_educators_pages_snapshot.ts',
      'cms/migrations/20260902_090000_brussels_back_to_school_sale.ts',
      'cms/migration-data/20260902_brussels_back_to_school_sale_snapshot.ts',
      'cms/migrations/20260908_090000_school_night_promotions.ts',
      'cms/migration-data/20260908_school_night_promotions_snapshot.ts',
    ];
    // Opening offers made by scripts/new-opening-offer.mjs.
    for (const name of fs.readdirSync(path.join(root, 'cms/migration-data'))) {
      if (name.endsWith('_opening_offer_snapshot.ts')) migrationFiles.push(`cms/migration-data/${name}`);
    }
    const migrations = migrationFiles
      .map((relativePath) => fs.readFileSync(path.join(root, relativePath), 'utf8'))
      .join('\n');

    for (const route of routes) {
      expect(migrations).toContain(`'${route.canonicalPath}'`);
    }
  });

  it('does not overwrite CMS edits when rows already exist', () => {
    const migration = fs.readFileSync(
      path.join(root, 'cms/migrations/20260508_201500_seed_site_pages.ts'),
      'utf8',
    );

    expect(migration).toContain('ON CONFLICT ("path") DO NOTHING');
  });
});
