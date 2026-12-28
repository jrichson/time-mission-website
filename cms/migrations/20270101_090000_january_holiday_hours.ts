import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres';

import { JANUARY_HOLIDAY_HOURS_REMOVED as removed } from '../migration-data/20270101_january_holiday_hours_snapshot';

export async function up({ db }: MigrateUpArgs): Promise<void> {
  for (const [slug, dates] of Object.entries(removed)) {
    for (const date of dates) {
      await db.execute(sql`
        DELETE FROM "location_details_special_hours" hours
        USING "location_details" details
        WHERE hours."_parent_id" = details."id"
          AND details."location_slug"::text = ${slug}
          AND hours."date" = ${date}
          AND hours."source" IS DISTINCT FROM 'yext';
      `);
    }
    await db.execute(sql`
      UPDATE "location_details" SET "updated_at" = now() WHERE "location_slug"::text = ${slug};
    `);
  }
}

// The removed times were wrong, so there is nothing to put back.
export async function down(_args: MigrateDownArgs): Promise<void> {}
