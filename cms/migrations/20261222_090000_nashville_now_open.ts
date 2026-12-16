import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres';

import { NASHVILLE_GRAND_OPENING_PAGE_SNAPSHOT } from '../migration-data/20261216_nashville_grand_opening_snapshot';
import { NASHVILLE_NOW_OPEN_SNAPSHOT } from '../migration-data/20261222_nashville_now_open_snapshot';

// Nashville is open. Changes the ticker and page title only if they still have the text
// they had before, so anything someone has since edited in the CMS is left alone.
export async function up({ db }: MigrateUpArgs): Promise<void> {
  const { slug, previousTicker, ticker, removedPagePath } = NASHVILLE_NOW_OPEN_SNAPSHOT;
  await db.execute(sql`
    UPDATE "announcement_banners"
    SET "message" = ${ticker}, "link_label" = NULL, "link_url" = NULL, "updated_at" = now()
    WHERE "message" = ${previousTicker}
      AND "id" IN (
        SELECT "_parent_id" FROM "announcement_banners_target_locations"
        WHERE "location_slug"::text = ${slug}
      );
  `);
  await db.execute(sql`DELETE FROM "site_pages" WHERE "path" = ${removedPagePath};`);

  // Only a page title no one has edited since it said Coming Soon.
  const { page, previousPage } = NASHVILLE_NOW_OPEN_SNAPSHOT;
  await db.execute(sql`
    UPDATE "site_pages"
    SET "title" = ${page.title},
        "seo_meta_title" = ${page.metaTitle},
        "seo_meta_description" = ${page.metaDescription},
        "updated_at" = now()
    WHERE "path" = ${page.path} AND "seo_meta_title" = ${previousPage.metaTitle};
  `);
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  const { page, previousPage } = NASHVILLE_NOW_OPEN_SNAPSHOT;
  await db.execute(sql`
    UPDATE "site_pages"
    SET "title" = ${previousPage.title},
        "seo_meta_title" = ${previousPage.metaTitle},
        "seo_meta_description" = ${previousPage.metaDescription},
        "updated_at" = now()
    WHERE "path" = ${page.path} AND "seo_meta_title" = ${page.metaTitle};
  `);
  for (const page of NASHVILLE_GRAND_OPENING_PAGE_SNAPSHOT) {
    await db.execute(sql`
      INSERT INTO "site_pages" (
        "title", "path", "published", "seo_meta_title", "seo_meta_description",
        "seo_robots", "seo_og_image", "seo_twitter_image"
      ) VALUES (
        ${page.title}, ${page.path}, true, ${page.metaTitle}, ${page.metaDescription},
        ${page.robots}::"enum_site_pages_seo_robots", ${page.ogImage}, ${page.twitterImage}
      ) ON CONFLICT ("path") DO NOTHING;
    `);
  }
  const { slug, previousTicker, ticker } = NASHVILLE_NOW_OPEN_SNAPSHOT;
  await db.execute(sql`
    UPDATE "announcement_banners"
    SET "message" = ${previousTicker}, "link_label" = 'Learn more', "link_url" = ${'/nashville/grand-opening'}, "updated_at" = now()
    WHERE "message" = ${ticker}
      AND "id" IN (
        SELECT "_parent_id" FROM "announcement_banners_target_locations"
        WHERE "location_slug"::text = ${slug}
      );
  `);
}
