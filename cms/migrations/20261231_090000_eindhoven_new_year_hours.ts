import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres';
import { EINDHOVEN_NEW_YEAR_HOURS_SNAPSHOT as snapshot } from '../migration-data/20261231_eindhoven_new_year_hours_snapshot';

const { newYearsDay, newYearsEve, slug } = snapshot;

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    UPDATE "location_details_special_hours" hours
    SET "label" = ${newYearsEve.label}, "open" = ${newYearsEve.open}, "close" = ${newYearsEve.close}
    FROM "location_details" details
    WHERE hours."_parent_id" = details."id"
      AND details."location_slug"::text = ${slug}
      AND hours."date" = ${newYearsEve.date};
  `);
  await db.execute(sql`
    UPDATE "location_details_special_hours" hours
    SET "label" = ${newYearsDay.label}, "open" = NULL, "close" = NULL
    FROM "location_details" details
    WHERE hours."_parent_id" = details."id"
      AND details."location_slug"::text = ${slug}
      AND hours."date" = ${newYearsDay.date}
      AND hours."open" = ${newYearsDay.mistaken.open}
      AND hours."close" = ${newYearsDay.mistaken.close};
  `);
  await db.execute(sql`
    UPDATE "location_details" SET "updated_at" = now() WHERE "location_slug"::text = ${slug};
  `);
}

// Rolls back December 31 only: the January 1 times were a mistake.
export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    UPDATE "location_details_special_hours" hours
    SET "label" = 'Closed', "open" = NULL, "close" = NULL
    FROM "location_details" details
    WHERE hours."_parent_id" = details."id"
      AND details."location_slug"::text = ${slug}
      AND hours."date" = ${newYearsEve.date};
  `);
}
