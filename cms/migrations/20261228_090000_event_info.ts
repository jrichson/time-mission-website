import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres';

// Event info: private answers and photos venues send about their events, one record
// per venue and event type. The website build never reads them. Adds a switch for
// venue managers, off for everyone. Venue and event are plain text and answers are
// JSON, so new venues, events and questions need no migration.
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS public.event_info (
      id serial PRIMARY KEY,
      location_slug character varying NOT NULL,
      page character varying NOT NULL,
      key character varying,
      last_edited_by_id integer,
      answers jsonb,
      updated_at timestamp(3) with time zone DEFAULT now() NOT NULL,
      created_at timestamp(3) with time zone DEFAULT now() NOT NULL
    );
    CREATE TABLE IF NOT EXISTS public.event_info_photos (
      id serial PRIMARY KEY,
      location_slug character varying NOT NULL,
      page character varying NOT NULL,
      caption character varying,
      permission boolean DEFAULT false,
      updated_at timestamp(3) with time zone DEFAULT now() NOT NULL,
      created_at timestamp(3) with time zone DEFAULT now() NOT NULL,
      url character varying,
      thumbnail_u_r_l character varying,
      filename character varying,
      mime_type character varying,
      filesize numeric,
      width numeric,
      height numeric
    );
    CREATE INDEX IF NOT EXISTS event_info_created_at_idx ON public.event_info USING btree (created_at);
    CREATE UNIQUE INDEX IF NOT EXISTS event_info_key_idx ON public.event_info USING btree (key);
    CREATE INDEX IF NOT EXISTS event_info_last_edited_by_idx ON public.event_info USING btree (last_edited_by_id);
    CREATE INDEX IF NOT EXISTS event_info_location_slug_idx ON public.event_info USING btree (location_slug);
    CREATE INDEX IF NOT EXISTS event_info_updated_at_idx ON public.event_info USING btree (updated_at);
    CREATE INDEX IF NOT EXISTS event_info_photos_created_at_idx ON public.event_info_photos USING btree (created_at);
    CREATE UNIQUE INDEX IF NOT EXISTS event_info_photos_filename_idx ON public.event_info_photos USING btree (filename);
    CREATE INDEX IF NOT EXISTS event_info_photos_location_slug_idx ON public.event_info_photos USING btree (location_slug);
    CREATE INDEX IF NOT EXISTS event_info_photos_updated_at_idx ON public.event_info_photos USING btree (updated_at);
    DO $$ BEGIN
      ALTER TABLE public.event_info
        ADD CONSTRAINT event_info_last_edited_by_id_users_id_fk FOREIGN KEY (last_edited_by_id) REFERENCES public.users(id) ON DELETE SET NULL;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END $$;
    ALTER TABLE public.payload_locked_documents_rels ADD COLUMN IF NOT EXISTS event_info_id integer;
    CREATE INDEX IF NOT EXISTS payload_locked_documents_rels_event_info_id_idx ON public.payload_locked_documents_rels USING btree (event_info_id);
    DO $$ BEGIN
      ALTER TABLE public.payload_locked_documents_rels
        ADD CONSTRAINT payload_locked_documents_rels_event_info_fk FOREIGN KEY (event_info_id) REFERENCES public.event_info(id) ON DELETE CASCADE;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END $$;
    ALTER TABLE public.payload_locked_documents_rels ADD COLUMN IF NOT EXISTS event_info_photos_id integer;
    CREATE INDEX IF NOT EXISTS payload_locked_documents_rels_event_info_photos_id_idx ON public.payload_locked_documents_rels USING btree (event_info_photos_id);
    DO $$ BEGIN
      ALTER TABLE public.payload_locked_documents_rels
        ADD CONSTRAINT payload_locked_documents_rels_event_info_photos_fk FOREIGN KEY (event_info_photos_id) REFERENCES public.event_info_photos(id) ON DELETE CASCADE;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END $$;
    ALTER TABLE public.users ADD COLUMN IF NOT EXISTS can_edit_event_info boolean DEFAULT false;
    UPDATE public.users SET can_edit_event_info = false WHERE can_edit_event_info IS NULL;
  `);
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE public.users DROP COLUMN IF EXISTS can_edit_event_info;
    ALTER TABLE public.payload_locked_documents_rels DROP COLUMN IF EXISTS event_info_photos_id;
    ALTER TABLE public.payload_locked_documents_rels DROP COLUMN IF EXISTS event_info_id;
    DROP TABLE IF EXISTS public.event_info_photos;
    DROP TABLE IF EXISTS public.event_info;
  `);
}
