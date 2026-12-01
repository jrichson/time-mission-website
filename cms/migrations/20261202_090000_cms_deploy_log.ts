import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

// Deploy log: one row per site deploy started from the CMS (who, when, which
// released commits it rebuilt, and whether the runner accepted it). Generated
// from the schema Payload pushes for this config, so it matches the ORM.
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS public.cms_deploys (
      id serial PRIMARY KEY,
      requested_by_id integer,
      email character varying NOT NULL,
      role character varying,
      status character varying NOT NULL,
      target character varying,
      live_commits character varying,
      message character varying,
      updated_at timestamp(3) with time zone DEFAULT now() NOT NULL,
      created_at timestamp(3) with time zone DEFAULT now() NOT NULL
    );

    CREATE INDEX IF NOT EXISTS cms_deploys_created_at_idx ON public.cms_deploys USING btree (created_at);
    CREATE INDEX IF NOT EXISTS cms_deploys_requested_by_idx ON public.cms_deploys USING btree (requested_by_id);
    CREATE INDEX IF NOT EXISTS cms_deploys_updated_at_idx ON public.cms_deploys USING btree (updated_at);

    DO $$ BEGIN
      ALTER TABLE public.cms_deploys
        ADD CONSTRAINT cms_deploys_requested_by_id_users_id_fk FOREIGN KEY (requested_by_id) REFERENCES public.users(id) ON DELETE SET NULL;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END $$;

    ALTER TABLE public.payload_locked_documents_rels ADD COLUMN IF NOT EXISTS cms_deploys_id integer;
    CREATE INDEX IF NOT EXISTS payload_locked_documents_rels_cms_deploys_id_idx ON public.payload_locked_documents_rels USING btree (cms_deploys_id);

    DO $$ BEGIN
      ALTER TABLE public.payload_locked_documents_rels
        ADD CONSTRAINT payload_locked_documents_rels_cms_deploys_fk FOREIGN KEY (cms_deploys_id) REFERENCES public.cms_deploys(id) ON DELETE CASCADE;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END $$;
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE public.payload_locked_documents_rels DROP CONSTRAINT IF EXISTS payload_locked_documents_rels_cms_deploys_fk;
    DROP INDEX IF EXISTS public.payload_locked_documents_rels_cms_deploys_id_idx;
    ALTER TABLE public.payload_locked_documents_rels DROP COLUMN IF EXISTS cms_deploys_id;
    DROP TABLE IF EXISTS public.cms_deploys;
  `)
}
