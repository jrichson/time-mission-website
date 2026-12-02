import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres';

// Site settings: website-wide switches. The first is "Show local facts on the
// website", off, so venue pages ignore local facts until an admin turns it on.
// Generated from the schema Payload pushes for this config.
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS public.site_settings (
      id serial PRIMARY KEY,
      show_local_facts boolean DEFAULT false,
      last_changed_by_id integer,
      updated_at timestamp(3) with time zone,
      created_at timestamp(3) with time zone
    );

    CREATE INDEX IF NOT EXISTS site_settings_last_changed_by_idx ON public.site_settings USING btree (last_changed_by_id);

    DO $$ BEGIN
      ALTER TABLE ONLY public.site_settings
        ADD CONSTRAINT site_settings_last_changed_by_id_users_id_fk FOREIGN KEY (last_changed_by_id) REFERENCES public.users(id) ON DELETE SET NULL;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END $$;

    INSERT INTO public.site_settings (show_local_facts, updated_at, created_at)
    SELECT false, now(), now()
    WHERE NOT EXISTS (SELECT 1 FROM public.site_settings);
  `);
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    DROP TABLE IF EXISTS public.site_settings;
  `);
}
