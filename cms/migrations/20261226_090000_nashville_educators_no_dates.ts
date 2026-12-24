import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres';

import { NASHVILLE_EDUCATORS_NO_DATES_SNAPSHOT as snapshot } from '../migration-data/20261226_nashville_educators_no_dates_snapshot';

// Changes each field only if no one has edited it since.
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    UPDATE "site_pages"
    SET "title" = ${snapshot.title}, "updated_at" = now()
    WHERE "path" = ${snapshot.path} AND "title" = ${snapshot.previousTitle};
  `);
  await db.execute(sql`
    UPDATE "site_pages"
    SET "seo_meta_title" = ${snapshot.title}, "updated_at" = now()
    WHERE "path" = ${snapshot.path} AND "seo_meta_title" = ${snapshot.previousTitle};
  `);
  await db.execute(sql`
    UPDATE "site_pages"
    SET "seo_meta_description" = ${snapshot.metaDescription}, "updated_at" = now()
    WHERE "path" = ${snapshot.path} AND "seo_meta_description" = ${snapshot.previousMetaDescription};
  `);
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    UPDATE "site_pages"
    SET "title" = ${snapshot.previousTitle}, "updated_at" = now()
    WHERE "path" = ${snapshot.path} AND "title" = ${snapshot.title};
  `);
  await db.execute(sql`
    UPDATE "site_pages"
    SET "seo_meta_title" = ${snapshot.previousTitle}, "updated_at" = now()
    WHERE "path" = ${snapshot.path} AND "seo_meta_title" = ${snapshot.title};
  `);
  await db.execute(sql`
    UPDATE "site_pages"
    SET "seo_meta_description" = ${snapshot.previousMetaDescription}, "updated_at" = now()
    WHERE "path" = ${snapshot.path} AND "seo_meta_description" = ${snapshot.metaDescription};
  `);
}
