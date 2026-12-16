import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres';

import { NASHVILLE_EDUCATORS_OPEN_SNAPSHOT as snapshot } from '../migration-data/20261223_nashville_educators_open_snapshot';

// Changes the description only if no one has edited it since.
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    UPDATE "site_pages"
    SET "seo_meta_description" = ${snapshot.metaDescription}, "updated_at" = now()
    WHERE "path" = ${snapshot.path} AND "seo_meta_description" = ${snapshot.previousMetaDescription};
  `);
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    UPDATE "site_pages"
    SET "seo_meta_description" = ${snapshot.previousMetaDescription}, "updated_at" = now()
    WHERE "path" = ${snapshot.path} AND "seo_meta_description" = ${snapshot.metaDescription};
  `);
}
