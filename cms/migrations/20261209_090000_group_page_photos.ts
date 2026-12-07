import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres';

// Group pages: an optional hero photo, chosen from the approved list in
// cms/lib/group-page-photos.js. Stored as text so new photos need no migration.
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE public.local_group_pages ADD COLUMN IF NOT EXISTS hero_photo character varying;
    ALTER TABLE public._local_group_pages_v ADD COLUMN IF NOT EXISTS version_hero_photo character varying;
  `);
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE public._local_group_pages_v DROP COLUMN IF EXISTS version_hero_photo;
    ALTER TABLE public.local_group_pages DROP COLUMN IF EXISTS hero_photo;
  `);
}
