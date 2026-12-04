import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres';

import { SHORTER_VENUE_TITLES_SNAPSHOT as pages } from '../migration-data/20261211_shorter_venue_titles_snapshot';

// A published site_pages title wins over src/data/site/seo-routes.json, so the two
// shorter venue titles change here as well as in the JSON.
export async function up({ db }: MigrateUpArgs): Promise<void> {
  for (const page of pages) {
    await db.execute(sql`
      UPDATE "site_pages"
      SET "title" = ${page.title},
          "seo_meta_title" = ${page.title},
          "updated_at" = now()
      WHERE "path" = ${page.path};
    `);
  }
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  for (const page of pages) {
    await db.execute(sql`
      UPDATE "site_pages"
      SET "title" = ${page.previousTitle},
          "seo_meta_title" = ${page.previousTitle},
          "updated_at" = now()
      WHERE "path" = ${page.path}
        AND "seo_meta_title" = ${page.title};
    `);
  }
}
