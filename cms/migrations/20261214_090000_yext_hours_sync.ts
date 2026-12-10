import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres';

import { YEXT_HOURS_LINKS } from '../migration-data/20261214_yext_hours_links';

// Hours from Yext: a per-venue link (location_details.yext_*), a marker on
// each holiday row saying who added it, and the last sync result in site
// settings. Existing holiday rows were typed in the CMS.
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE "location_details"
      ADD COLUMN IF NOT EXISTS "yext_sync_hours" boolean DEFAULT false,
      ADD COLUMN IF NOT EXISTS "yext_entity_id" varchar;
    ALTER TABLE "_location_details_v"
      ADD COLUMN IF NOT EXISTS "version_yext_sync_hours" boolean DEFAULT false,
      ADD COLUMN IF NOT EXISTS "version_yext_entity_id" varchar;
    ALTER TABLE "location_details_special_hours"
      ADD COLUMN IF NOT EXISTS "source" varchar DEFAULT 'cms';
    ALTER TABLE "_location_details_v_version_special_hours"
      ADD COLUMN IF NOT EXISTS "source" varchar DEFAULT 'cms';
    UPDATE "location_details_special_hours" SET "source" = 'cms' WHERE "source" IS NULL;
    UPDATE "_location_details_v_version_special_hours" SET "source" = 'cms' WHERE "source" IS NULL;
    ALTER TABLE "site_settings"
      ADD COLUMN IF NOT EXISTS "yext_hours_checked_at" varchar,
      ADD COLUMN IF NOT EXISTS "yext_hours_result" varchar;
  `);

  for (const link of YEXT_HOURS_LINKS) {
    await db.execute(sql`
      UPDATE "location_details"
      SET "yext_sync_hours" = true, "yext_entity_id" = ${link.entityId}
      WHERE "location_slug"::text = ${link.slug} AND "yext_entity_id" IS NULL;
    `);
  }
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE "site_settings"
      DROP COLUMN IF EXISTS "yext_hours_result",
      DROP COLUMN IF EXISTS "yext_hours_checked_at";
    ALTER TABLE "_location_details_v_version_special_hours" DROP COLUMN IF EXISTS "source";
    ALTER TABLE "location_details_special_hours" DROP COLUMN IF EXISTS "source";
    ALTER TABLE "_location_details_v"
      DROP COLUMN IF EXISTS "version_yext_entity_id",
      DROP COLUMN IF EXISTS "version_yext_sync_hours";
    ALTER TABLE "location_details"
      DROP COLUMN IF EXISTS "yext_entity_id",
      DROP COLUMN IF EXISTS "yext_sync_hours";
  `);
}
