import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres';

import { NASHVILLE_TICKER_SPECIAL_SNAPSHOT } from '../migration-data/20261217_nashville_ticker_special_snapshot';

export async function up({ db }: MigrateUpArgs): Promise<void> {
  const { slug, previousTicker, ticker, linkLabel, linkUrl, tickerBehavior } = NASHVILLE_TICKER_SPECIAL_SNAPSHOT;
  await db.execute(sql`
    UPDATE "announcement_banners"
    SET "message" = ${ticker}, "link_label" = ${linkLabel}, "link_url" = ${linkUrl},
        "ticker_behavior" = ${tickerBehavior}, "updated_at" = now()
    WHERE "message" = ${previousTicker}
      AND "id" IN (
        SELECT "_parent_id" FROM "announcement_banners_target_locations"
        WHERE "location_slug"::text = ${slug}
      );
  `);
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  // Put the ticker back only if no one has edited it since.
  const { slug, previousTicker, previousLinkLabel, previousLinkUrl, ticker } = NASHVILLE_TICKER_SPECIAL_SNAPSHOT;
  await db.execute(sql`
    UPDATE "announcement_banners"
    SET "message" = ${previousTicker}, "link_label" = ${previousLinkLabel}, "link_url" = ${previousLinkUrl},
        "ticker_behavior" = 'auto', "updated_at" = now()
    WHERE "message" = ${ticker}
      AND "id" IN (
        SELECT "_parent_id" FROM "announcement_banners_target_locations"
        WHERE "location_slug"::text = ${slug}
      );
  `);
}
