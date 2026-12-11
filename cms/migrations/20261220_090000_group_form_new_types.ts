import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres';

import { GROUP_FORM_NEW_TYPES_SNAPSHOT } from '../migration-data/20261220_group_form_new_types_snapshot';

const { groupFormUrls, pages, corporatePage, previousCorporate } = GROUP_FORM_NEW_TYPES_SNAPSHOT;

// Group form rows sort after each venue's existing seven (default..holidays).
const FIRST_NEW_ORDER = 7;

export async function up({ db }: MigrateUpArgs): Promise<void> {
  for (const { slug, urls } of groupFormUrls) {
    let order = FIRST_NEW_ORDER;
    for (const [formKey, url] of Object.entries(urls)) {
      await db.execute(sql`
        INSERT INTO "location_details_group_form_urls" (
          "_order",
          "_parent_id",
          "id",
          "form_key",
          "url"
        )
        SELECT
          ${order},
          details."id",
          ${`${slug}-${formKey}`},
          ${formKey},
          ${url}
        FROM "location_details" details
        WHERE details."location_slug"::text = ${slug}
        ON CONFLICT ("id") DO UPDATE
        SET
          "_order" = EXCLUDED."_order",
          "_parent_id" = EXCLUDED."_parent_id",
          "form_key" = EXCLUDED."form_key",
          "url" = EXCLUDED."url";
      `);
      order += 1;
    }
  }

  for (const page of pages) {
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

  // A published site_pages title wins over seo-routes.json, so Corporate's new title
  // (offsites and buyouts, now that Team Building has its own page) changes here too.
  await db.execute(sql`
    UPDATE "site_pages"
    SET "title" = ${corporatePage.title},
        "seo_meta_title" = ${corporatePage.metaTitle},
        "seo_meta_description" = ${corporatePage.metaDescription},
        "updated_at" = now()
    WHERE "path" = ${corporatePage.path};
  `);
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    UPDATE "site_pages"
    SET "title" = ${previousCorporate.title},
        "seo_meta_title" = ${previousCorporate.title},
        "seo_meta_description" = ${previousCorporate.metaDescription},
        "updated_at" = now()
    WHERE "path" = ${corporatePage.path}
      AND "seo_meta_title" = ${corporatePage.metaTitle};
  `);
  for (const { slug, urls } of groupFormUrls) {
    for (const [formKey, url] of Object.entries(urls)) {
      await db.execute(sql`
        DELETE FROM "location_details_group_form_urls"
        WHERE "id" = ${`${slug}-${formKey}`}
          AND "url" = ${url};
      `);
    }
  }
  // New site_pages rows are kept so later editor changes are preserved.
}
