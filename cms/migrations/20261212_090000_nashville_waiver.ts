import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres';

import { NASHVILLE_WAIVER_SNAPSHOT } from '../migration-data/20261212_nashville_waiver_snapshot';

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    UPDATE "location_details"
    SET "external_links_waiver_url" = ${NASHVILLE_WAIVER_SNAPSHOT.waiverUrl}
    WHERE "location_slug"::text = ${NASHVILLE_WAIVER_SNAPSHOT.slug};
  `);
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    UPDATE "location_details"
    SET "external_links_waiver_url" = NULL
    WHERE "location_slug"::text = ${NASHVILLE_WAIVER_SNAPSHOT.slug}
      AND "external_links_waiver_url" = ${NASHVILLE_WAIVER_SNAPSHOT.waiverUrl};
  `);
}
