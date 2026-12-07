import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

// Change notices: when reviewers were last emailed about a venue manager's
// change, and which approved changes still owe their venue manager a "now
// live" email. Generated from the schema Payload pushes for this config.
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS public.cms_change_notices (
      id serial PRIMARY KEY,
      kind character varying NOT NULL,
      target_collection character varying NOT NULL,
      doc_id character varying NOT NULL,
      title character varying,
      user_id integer,
      sent_at timestamp(3) with time zone,
      approved_at timestamp(3) with time zone,
      live_notified_at timestamp(3) with time zone,
      updated_at timestamp(3) with time zone DEFAULT now() NOT NULL,
      created_at timestamp(3) with time zone DEFAULT now() NOT NULL
    );

    CREATE INDEX IF NOT EXISTS cms_change_notices_approved_at_idx ON public.cms_change_notices USING btree (approved_at);
    CREATE INDEX IF NOT EXISTS cms_change_notices_created_at_idx ON public.cms_change_notices USING btree (created_at);
    CREATE INDEX IF NOT EXISTS cms_change_notices_doc_id_idx ON public.cms_change_notices USING btree (doc_id);
    CREATE INDEX IF NOT EXISTS cms_change_notices_kind_idx ON public.cms_change_notices USING btree (kind);
    CREATE INDEX IF NOT EXISTS cms_change_notices_updated_at_idx ON public.cms_change_notices USING btree (updated_at);
    CREATE INDEX IF NOT EXISTS cms_change_notices_user_idx ON public.cms_change_notices USING btree (user_id);

    DO $$ BEGIN
      ALTER TABLE public.cms_change_notices
        ADD CONSTRAINT cms_change_notices_user_id_users_id_fk FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE SET NULL;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END $$;

    ALTER TABLE public.payload_locked_documents_rels ADD COLUMN IF NOT EXISTS cms_change_notices_id integer;
    CREATE INDEX IF NOT EXISTS payload_locked_documents_rels_cms_change_notices_id_idx ON public.payload_locked_documents_rels USING btree (cms_change_notices_id);

    DO $$ BEGIN
      ALTER TABLE public.payload_locked_documents_rels
        ADD CONSTRAINT payload_locked_documents_rels_cms_change_notices_fk FOREIGN KEY (cms_change_notices_id) REFERENCES public.cms_change_notices(id) ON DELETE CASCADE;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END $$;
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE public.payload_locked_documents_rels DROP CONSTRAINT IF EXISTS payload_locked_documents_rels_cms_change_notices_fk;
    DROP INDEX IF EXISTS public.payload_locked_documents_rels_cms_change_notices_id_idx;
    ALTER TABLE public.payload_locked_documents_rels DROP COLUMN IF EXISTS cms_change_notices_id;
    DROP TABLE IF EXISTS public.cms_change_notices;
  `)
}
