import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres';

import { HOLIDAY_PARTY_OFFER_ENDED_SNAPSHOT as pages } from '../migration-data/20261230_holiday_party_offer_ended_snapshot';

// Takes the ended gift card offer out of the holiday party pages' search descriptions.
export async function up({ db }: MigrateUpArgs): Promise<void> {
  for (const page of pages) {
    await db.execute(sql`
      UPDATE "site_pages"
      SET "seo_meta_description" = ${page.description}, "updated_at" = now()
      WHERE "path" = ${page.path} AND "seo_meta_description" = ${page.previousDescription};
    `);
  }
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  for (const page of pages) {
    await db.execute(sql`
      UPDATE "site_pages"
      SET "seo_meta_description" = ${page.previousDescription}, "updated_at" = now()
      WHERE "path" = ${page.path} AND "seo_meta_description" = ${page.description};
    `);
  }
}
