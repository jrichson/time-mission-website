import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres';

import { SEARCH_SNIPPET_LENGTHS_SNAPSHOT as pages } from '../migration-data/20261229_search_snippet_lengths_snapshot';

// A published site_pages title or description wins over src/data/site/seo-routes.json, so the
// shorter ones change here as well as in the JSON. A page edited in the CMS since is left alone.
export async function up({ db }: MigrateUpArgs): Promise<void> {
  for (const page of pages) {
    await db.execute(sql`
      UPDATE "site_pages"
      SET "title" = CASE WHEN "title" = ${page.previousTitle} THEN ${page.title} ELSE "title" END,
          "seo_meta_title" = ${page.title},
          "seo_meta_description" = ${page.description},
          "updated_at" = now()
      WHERE "path" = ${page.path}
        AND "seo_meta_title" = ${page.previousTitle}
        AND "seo_meta_description" = ${page.previousDescription};
    `);
  }
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  for (const page of pages) {
    await db.execute(sql`
      UPDATE "site_pages"
      SET "title" = CASE WHEN "title" = ${page.title} THEN ${page.previousTitle} ELSE "title" END,
          "seo_meta_title" = ${page.previousTitle},
          "seo_meta_description" = ${page.previousDescription},
          "updated_at" = now()
      WHERE "path" = ${page.path}
        AND "seo_meta_title" = ${page.title}
        AND "seo_meta_description" = ${page.description};
    `);
  }
}
