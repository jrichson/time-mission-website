import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres';

import { DALLAS_BOOKING_DOMAIN_SNAPSHOT as dallas } from '../migration-data/20261213_dallas_booking_domain_snapshot';

// A published location_details link wins over data/locations.json, so the CMS changes too.
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    UPDATE "location_details"
    SET "external_links_booking_url" = ${dallas.bookingUrl},
        "external_links_roller_checkout_url" = ${dallas.rollerCheckoutUrl}
    WHERE "location_slug"::text = ${dallas.slug};
  `);
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    UPDATE "location_details"
    SET "external_links_booking_url" = ${dallas.previousBookingUrl},
        "external_links_roller_checkout_url" = NULL
    WHERE "location_slug"::text = ${dallas.slug}
      AND "external_links_booking_url" = ${dallas.bookingUrl};
  `);
}
