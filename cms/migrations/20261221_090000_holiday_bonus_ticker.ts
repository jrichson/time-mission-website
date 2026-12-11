import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres';

import { HOLIDAY_BONUS_TICKER, HOLIDAY_BONUS_TICKER_VENUES } from '../migration-data/20261221_holiday_bonus_ticker_snapshot';

// Changes each venue's current ticker only if it still has the text it had when this was written,
// so a ticker someone has since edited in the CMS is left alone.
export async function up({ db }: MigrateUpArgs): Promise<void> {
  const { ticker, linkLabel } = HOLIDAY_BONUS_TICKER;
  for (const { slug, previousTicker } of HOLIDAY_BONUS_TICKER_VENUES) {
    const linkUrl = `/${slug}/bonus-offer`;
    await db.execute(sql`
      UPDATE "announcement_banners"
      SET "message" = ${ticker}, "link_label" = ${linkLabel}, "link_url" = ${linkUrl}, "updated_at" = now()
      WHERE "message" = ${previousTicker}
        AND "id" IN (
          SELECT "_parent_id" FROM "announcement_banners_target_locations"
          WHERE "location_slug"::text = ${slug}
        );
    `);
  }
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  const { ticker } = HOLIDAY_BONUS_TICKER;
  for (const { slug, previousTicker } of HOLIDAY_BONUS_TICKER_VENUES) {
    await db.execute(sql`
      UPDATE "announcement_banners"
      SET "message" = ${previousTicker}, "link_label" = NULL, "link_url" = NULL, "updated_at" = now()
      WHERE "message" = ${ticker}
        AND "id" IN (
          SELECT "_parent_id" FROM "announcement_banners_target_locations"
          WHERE "location_slug"::text = ${slug}
        );
    `);
  }
}
