import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres';

import { NASHVILLE_BOOKING_SNAPSHOT as nashville } from '../migration-data/20261215_nashville_booking_snapshot';

const page = nashville.signupPage;

// A published location_details link wins over data/locations.json, so the CMS changes too.
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    UPDATE "location_details"
    SET "external_links_booking_url" = ${nashville.bookingUrl},
        "external_links_roller_checkout_url" = ${nashville.rollerCheckoutUrl},
        "updated_at" = now()
    WHERE "location_slug"::text = ${nashville.slug}
      AND COALESCE("external_links_booking_url", '') = '';
  `);
  // Only rewrite the page if an editor has not already changed it.
  await db.execute(sql`
    UPDATE "site_pages"
    SET "title" = ${page.title},
        "seo_meta_title" = ${page.metaTitle},
        "seo_meta_description" = ${page.metaDescription},
        "seo_robots" = ${page.robots}::"enum_site_pages_seo_robots",
        "updated_at" = now()
    WHERE "path" = ${page.path}
      AND "title" = ${page.previousTitle};
  `);
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    UPDATE "location_details"
    SET "external_links_booking_url" = '',
        "external_links_roller_checkout_url" = NULL
    WHERE "location_slug"::text = ${nashville.slug}
      AND "external_links_booking_url" = ${nashville.bookingUrl};
  `);
  await db.execute(sql`
    UPDATE "site_pages"
    SET "title" = ${page.previousTitle},
        "seo_meta_title" = ${page.previousTitle},
        "seo_meta_description" = ${page.previousMetaDescription},
        "seo_robots" = 'index,follow'::"enum_site_pages_seo_robots"
    WHERE "path" = ${page.path}
      AND "title" = ${page.title};
  `);
}
