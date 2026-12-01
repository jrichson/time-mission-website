import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres';

import { DALLAS_SUITE_210_SNAPSHOT } from '../migration-data/20261130_dallas_suite_210_snapshot';

const { slug: SLUG, addressLine2: SUITE, previousAddressLine2: PREVIOUS_SUITE } = DALLAS_SUITE_210_SNAPSHOT;

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    UPDATE "location_details"
    SET
      "address_line2" = ${SUITE},
      "updated_at" = now()
    WHERE "location_slug"::text = ${SLUG}
      AND "address_line2" IN (${PREVIOUS_SUITE}, 'Ste 200 & 201');
  `);
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    UPDATE "location_details"
    SET
      "address_line2" = ${PREVIOUS_SUITE},
      "updated_at" = now()
    WHERE "location_slug"::text = ${SLUG}
      AND "address_line2" = ${SUITE};
  `);
}
