import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres';

import { LOCATION_OFFER_PAGES_SNAPSHOT } from '../migration-data/20261210_location_offer_pages_snapshot';
import { HOLIDAY_BONUS_TICKER, HOLIDAY_BONUS_TICKER_VENUES } from '../migration-data/20261221_holiday_bonus_ticker_snapshot';
import { BONUS_OFFER_ENDED_HUB_PAGES, BONUS_OFFER_ENDED_PAGE_PATHS } from '../migration-data/20270103_bonus_offer_ended_snapshot';

// Takes the ended $15 bonus offer out of the CMS: each venue's ticker goes back to the text it
// had before (only if it still has the offer text, so later CMS edits are left alone), the offer
// pages' rows are deleted, and the offers hubs' search descriptions stop mentioning it.
export async function up({ db }: MigrateUpArgs): Promise<void> {
  for (const { slug, previousTicker } of HOLIDAY_BONUS_TICKER_VENUES) {
    await db.execute(sql`
      UPDATE "announcement_banners"
      SET "message" = ${previousTicker}, "link_label" = NULL, "link_url" = NULL, "updated_at" = now()
      WHERE "message" = ${HOLIDAY_BONUS_TICKER.ticker}
        AND "id" IN (
          SELECT "_parent_id" FROM "announcement_banners_target_locations"
          WHERE "location_slug"::text = ${slug}
        );
    `);
  }
  for (const path of BONUS_OFFER_ENDED_PAGE_PATHS) {
    await db.execute(sql`DELETE FROM "site_pages" WHERE "path" = ${path};`);
  }
  for (const page of BONUS_OFFER_ENDED_HUB_PAGES) {
    await db.execute(sql`
      UPDATE "site_pages"
      SET "seo_meta_description" = ${page.description}, "updated_at" = now()
      WHERE "path" = ${page.path} AND "seo_meta_description" = ${page.previousDescription};
    `);
  }
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  for (const page of BONUS_OFFER_ENDED_HUB_PAGES) {
    await db.execute(sql`
      UPDATE "site_pages"
      SET "seo_meta_description" = ${page.previousDescription}, "updated_at" = now()
      WHERE "path" = ${page.path} AND "seo_meta_description" = ${page.description};
    `);
  }
  for (const page of LOCATION_OFFER_PAGES_SNAPSHOT.filter(({ path }) => BONUS_OFFER_ENDED_PAGE_PATHS.includes(path))) {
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
  for (const { slug, previousTicker } of HOLIDAY_BONUS_TICKER_VENUES) {
    await db.execute(sql`
      UPDATE "announcement_banners"
      SET "message" = ${HOLIDAY_BONUS_TICKER.ticker}, "link_label" = ${HOLIDAY_BONUS_TICKER.linkLabel}, "link_url" = ${`/${slug}/bonus-offer`}, "updated_at" = now()
      WHERE "message" = ${previousTicker}
        AND "id" IN (
          SELECT "_parent_id" FROM "announcement_banners_target_locations"
          WHERE "location_slug"::text = ${slug}
        );
    `);
  }
}
