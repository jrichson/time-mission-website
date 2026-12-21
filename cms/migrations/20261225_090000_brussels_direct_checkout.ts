import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres';
import { BRUSSELS_DIRECT_CHECKOUT_SNAPSHOT as snapshot } from '../migration-data/20261225_brussels_direct_checkout_snapshot';

// Bancontact Pay fails inside the Roller overlay, so Book Now goes straight to the checkout page.
// Clearing the overlay URL is what turns the pop-up off; the booking URL stays the same.
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    UPDATE "location_details"
    SET "external_links_booking_url" = ${snapshot.bookingUrl},
        "external_links_roller_checkout_url" = NULL,
        "updated_at" = now()
    WHERE "location_slug"::text = ${snapshot.slug};
  `);
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    UPDATE "location_details"
    SET "external_links_roller_checkout_url" = ${snapshot.previousRollerCheckoutUrl},
        "updated_at" = now()
    WHERE "location_slug"::text = ${snapshot.slug}
      AND "external_links_roller_checkout_url" IS NULL;
  `);
}
