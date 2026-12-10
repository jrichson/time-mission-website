import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres';

import { DALLAS_GIFT_CARDS_SNAPSHOT as dallas } from '../migration-data/20261218_dallas_gift_cards_snapshot';

// A published location_details link wins over data/locations.json, so the CMS changes too.
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    UPDATE "location_details"
    SET "external_links_gift_card_url" = ${dallas.giftCardUrl}
    WHERE "location_slug"::text = ${dallas.slug};
  `);
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    UPDATE "location_details"
    SET "external_links_gift_card_url" = NULL
    WHERE "location_slug"::text = ${dallas.slug}
      AND "external_links_gift_card_url" = ${dallas.giftCardUrl};
  `);
}
