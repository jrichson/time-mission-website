import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres';
import { EU_HOLIDAY_HOURS_SNAPSHOT as snapshot } from '../migration-data/20261224_eu_holiday_hours_snapshot';

const { idPrefix, venues } = snapshot;

export async function up({ db }: MigrateUpArgs): Promise<void> {
  for (const [slug, specialHours] of Object.entries(venues)) {
    // Appends after the venue's existing rows and skips a date the venue already has
    // (for example one the Yext sync added first).
    for (const hours of specialHours) {
      await db.execute(sql`
        INSERT INTO "location_details_special_hours" (
          "_order", "_parent_id", "id", "date", "name", "label", "open", "close"
        )
        SELECT
          COALESCE((
            SELECT MAX(existing."_order") FROM "location_details_special_hours" existing
            WHERE existing."_parent_id" = details."id"
          ), -1) + 1,
          details."id",
          ${`${idPrefix}-${hours.date}-${slug}`},
          ${hours.date},
          ${hours.name},
          ${hours.label},
          ${hours.open},
          ${hours.close}
        FROM "location_details" details
        WHERE details."location_slug"::text = ${slug}
          AND NOT EXISTS (
            SELECT 1 FROM "location_details_special_hours" same_day
            WHERE same_day."_parent_id" = details."id" AND same_day."date" = ${hours.date}
          )
        ON CONFLICT ("id") DO NOTHING;
      `);
    }

    await db.execute(sql`
      UPDATE "location_details"
      SET "updated_at" = now()
      WHERE "location_slug"::text = ${slug};
    `);
  }
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    DELETE FROM "location_details_special_hours"
    WHERE "id" LIKE ${`${idPrefix}-%`};
  `);
}
