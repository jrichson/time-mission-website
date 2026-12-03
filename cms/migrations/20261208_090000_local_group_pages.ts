import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres';

import { MANASSAS_GROUP_PAGES_SEED } from '../migration-data/20261208_manassas_group_pages_seed';

// Group pages: one record per venue and page (the groups page and each group type)
// with an intro, up to three "why here" points and up to four questions, each with
// optional Spanish, Dutch and French. Venue managers get a Group pages switch, off for
// everyone. Generated from the schema Payload pushes for this config. Manassas is
// seeded from its November copy as drafts, so nothing changes on the website until an
// admin approves a page.
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    DO $$ BEGIN
      CREATE TYPE public.enum_local_group_pages_location_slug AS ENUM ('mount-prospect', 'philadelphia', 'west-nyack', 'lincoln', 'manassas', 'houston', 'antwerp', 'orland-park', 'brussels', 'eindhoven', 'dallas', 'nashville', 'boston', 'edison', 'scottsdale');
    EXCEPTION WHEN duplicate_object THEN NULL;
    END $$;
    DO $$ BEGIN
      CREATE TYPE public.enum__local_group_pages_v_version_location_slug AS ENUM ('mount-prospect', 'philadelphia', 'west-nyack', 'lincoln', 'manassas', 'houston', 'antwerp', 'orland-park', 'brussels', 'eindhoven', 'dallas', 'nashville', 'boston', 'edison', 'scottsdale');
    EXCEPTION WHEN duplicate_object THEN NULL;
    END $$;
    DO $$ BEGIN
      CREATE TYPE public.enum_local_group_pages_page AS ENUM ('hub', 'birthdays', 'corporate', 'field-trips', 'private-events', 'holidays', 'bachelor-ette');
    EXCEPTION WHEN duplicate_object THEN NULL;
    END $$;
    DO $$ BEGIN
      CREATE TYPE public.enum__local_group_pages_v_version_page AS ENUM ('hub', 'birthdays', 'corporate', 'field-trips', 'private-events', 'holidays', 'bachelor-ette');
    EXCEPTION WHEN duplicate_object THEN NULL;
    END $$;

    CREATE TABLE IF NOT EXISTS public.local_group_pages (
      id serial PRIMARY KEY,
      location_slug public.enum_local_group_pages_location_slug NOT NULL,
      page public.enum_local_group_pages_page NOT NULL,
      key character varying,
      published boolean DEFAULT false,
      needs_review boolean DEFAULT false,
      last_edited_by_id integer,
      intro_text character varying,
      intro_es character varying,
      intro_nl character varying,
      intro_fr character varying,
      max_group_size numeric,
      updated_at timestamp(3) with time zone DEFAULT now() NOT NULL,
      created_at timestamp(3) with time zone DEFAULT now() NOT NULL
    );

    CREATE TABLE IF NOT EXISTS public.local_group_pages_points (
      _order integer NOT NULL,
      _parent_id integer NOT NULL,
      id character varying PRIMARY KEY,
      point_text character varying,
      point_es character varying,
      point_nl character varying,
      point_fr character varying
    );

    CREATE TABLE IF NOT EXISTS public.local_group_pages_questions (
      _order integer NOT NULL,
      _parent_id integer NOT NULL,
      id character varying PRIMARY KEY,
      question_text character varying,
      question_es character varying,
      question_nl character varying,
      question_fr character varying,
      answer_text character varying,
      answer_es character varying,
      answer_nl character varying,
      answer_fr character varying
    );

    CREATE TABLE IF NOT EXISTS public._local_group_pages_v (
      id serial PRIMARY KEY,
      parent_id integer,
      version_location_slug public.enum__local_group_pages_v_version_location_slug NOT NULL,
      version_page public.enum__local_group_pages_v_version_page NOT NULL,
      version_key character varying,
      version_published boolean DEFAULT false,
      version_needs_review boolean DEFAULT false,
      version_last_edited_by_id integer,
      version_intro_text character varying,
      version_intro_es character varying,
      version_intro_nl character varying,
      version_intro_fr character varying,
      version_max_group_size numeric,
      version_updated_at timestamp(3) with time zone,
      version_created_at timestamp(3) with time zone,
      created_at timestamp(3) with time zone DEFAULT now() NOT NULL,
      updated_at timestamp(3) with time zone DEFAULT now() NOT NULL
    );

    CREATE TABLE IF NOT EXISTS public._local_group_pages_v_version_points (
      _order integer NOT NULL,
      _parent_id integer NOT NULL,
      id serial PRIMARY KEY,
      point_text character varying,
      point_es character varying,
      point_nl character varying,
      point_fr character varying,
      _uuid character varying
    );

    CREATE TABLE IF NOT EXISTS public._local_group_pages_v_version_questions (
      _order integer NOT NULL,
      _parent_id integer NOT NULL,
      id serial PRIMARY KEY,
      question_text character varying,
      question_es character varying,
      question_nl character varying,
      question_fr character varying,
      answer_text character varying,
      answer_es character varying,
      answer_nl character varying,
      answer_fr character varying,
      _uuid character varying
    );

    CREATE INDEX IF NOT EXISTS local_group_pages_created_at_idx ON public.local_group_pages USING btree (created_at);
    CREATE UNIQUE INDEX IF NOT EXISTS local_group_pages_key_idx ON public.local_group_pages USING btree (key);
    CREATE INDEX IF NOT EXISTS local_group_pages_last_edited_by_idx ON public.local_group_pages USING btree (last_edited_by_id);
    CREATE INDEX IF NOT EXISTS local_group_pages_updated_at_idx ON public.local_group_pages USING btree (updated_at);
    CREATE INDEX IF NOT EXISTS local_group_pages_points_order_idx ON public.local_group_pages_points USING btree (_order);
    CREATE INDEX IF NOT EXISTS local_group_pages_points_parent_id_idx ON public.local_group_pages_points USING btree (_parent_id);
    CREATE INDEX IF NOT EXISTS local_group_pages_questions_order_idx ON public.local_group_pages_questions USING btree (_order);
    CREATE INDEX IF NOT EXISTS local_group_pages_questions_parent_id_idx ON public.local_group_pages_questions USING btree (_parent_id);
    CREATE INDEX IF NOT EXISTS _local_group_pages_v_created_at_idx ON public._local_group_pages_v USING btree (created_at);
    CREATE INDEX IF NOT EXISTS _local_group_pages_v_parent_idx ON public._local_group_pages_v USING btree (parent_id);
    CREATE INDEX IF NOT EXISTS _local_group_pages_v_updated_at_idx ON public._local_group_pages_v USING btree (updated_at);
    CREATE INDEX IF NOT EXISTS _local_group_pages_v_version_version_created_at_idx ON public._local_group_pages_v USING btree (version_created_at);
    CREATE INDEX IF NOT EXISTS _local_group_pages_v_version_version_key_idx ON public._local_group_pages_v USING btree (version_key);
    CREATE INDEX IF NOT EXISTS _local_group_pages_v_version_version_last_edited_by_idx ON public._local_group_pages_v USING btree (version_last_edited_by_id);
    CREATE INDEX IF NOT EXISTS _local_group_pages_v_version_version_updated_at_idx ON public._local_group_pages_v USING btree (version_updated_at);
    CREATE INDEX IF NOT EXISTS _local_group_pages_v_version_points_order_idx ON public._local_group_pages_v_version_points USING btree (_order);
    CREATE INDEX IF NOT EXISTS _local_group_pages_v_version_points_parent_id_idx ON public._local_group_pages_v_version_points USING btree (_parent_id);
    CREATE INDEX IF NOT EXISTS _local_group_pages_v_version_questions_order_idx ON public._local_group_pages_v_version_questions USING btree (_order);
    CREATE INDEX IF NOT EXISTS _local_group_pages_v_version_questions_parent_id_idx ON public._local_group_pages_v_version_questions USING btree (_parent_id);

    DO $$ BEGIN
      ALTER TABLE public.local_group_pages
        ADD CONSTRAINT local_group_pages_last_edited_by_id_users_id_fk FOREIGN KEY (last_edited_by_id) REFERENCES public.users(id) ON DELETE SET NULL;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END $$;
    DO $$ BEGIN
      ALTER TABLE public.local_group_pages_points
        ADD CONSTRAINT local_group_pages_points_parent_id_fk FOREIGN KEY (_parent_id) REFERENCES public.local_group_pages(id) ON DELETE CASCADE;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END $$;
    DO $$ BEGIN
      ALTER TABLE public.local_group_pages_questions
        ADD CONSTRAINT local_group_pages_questions_parent_id_fk FOREIGN KEY (_parent_id) REFERENCES public.local_group_pages(id) ON DELETE CASCADE;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END $$;
    DO $$ BEGIN
      ALTER TABLE public._local_group_pages_v
        ADD CONSTRAINT _local_group_pages_v_parent_id_local_group_pages_id_fk FOREIGN KEY (parent_id) REFERENCES public.local_group_pages(id) ON DELETE SET NULL;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END $$;
    DO $$ BEGIN
      ALTER TABLE public._local_group_pages_v
        ADD CONSTRAINT _local_group_pages_v_version_last_edited_by_id_users_id_fk FOREIGN KEY (version_last_edited_by_id) REFERENCES public.users(id) ON DELETE SET NULL;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END $$;
    DO $$ BEGIN
      ALTER TABLE public._local_group_pages_v_version_points
        ADD CONSTRAINT _local_group_pages_v_version_points_parent_id_fk FOREIGN KEY (_parent_id) REFERENCES public._local_group_pages_v(id) ON DELETE CASCADE;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END $$;
    DO $$ BEGIN
      ALTER TABLE public._local_group_pages_v_version_questions
        ADD CONSTRAINT _local_group_pages_v_version_questions_parent_id_fk FOREIGN KEY (_parent_id) REFERENCES public._local_group_pages_v(id) ON DELETE CASCADE;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END $$;

    ALTER TABLE public.payload_locked_documents_rels ADD COLUMN IF NOT EXISTS local_group_pages_id integer;
    CREATE INDEX IF NOT EXISTS payload_locked_documents_rels_local_group_pages_id_idx ON public.payload_locked_documents_rels USING btree (local_group_pages_id);
    DO $$ BEGIN
      ALTER TABLE public.payload_locked_documents_rels
        ADD CONSTRAINT payload_locked_documents_rels_local_group_pages_fk FOREIGN KEY (local_group_pages_id) REFERENCES public.local_group_pages(id) ON DELETE CASCADE;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END $$;

    ALTER TABLE public.users ADD COLUMN IF NOT EXISTS can_edit_group_pages boolean DEFAULT false;
    UPDATE public.users SET can_edit_group_pages = false WHERE can_edit_group_pages IS NULL;
  `);

  // Manassas drafts. A page that already exists is left alone.
  for (const entry of MANASSAS_GROUP_PAGES_SEED) {
    const inserted = await db.execute(sql`
      INSERT INTO public.local_group_pages (location_slug, page, key, published, needs_review, intro_text)
      VALUES (
        'manassas'::public.enum_local_group_pages_location_slug,
        ${entry.page}::public.enum_local_group_pages_page,
        ${`manassas/${entry.page}`},
        false,
        false,
        ${entry.intro.text}
      )
      ON CONFLICT (key) DO NOTHING
      RETURNING id;
    `);
    const id = (inserted as unknown as { rows?: Array<{ id: number }> }).rows?.[0]?.id;
    if (id == null) continue;
    for (const [order, row] of entry.questions.entries()) {
      await db.execute(sql`
        INSERT INTO public.local_group_pages_questions (_order, _parent_id, id, question_text, answer_text)
        VALUES (${order + 1}, ${id}, ${`seed-manassas-${entry.page}-${order + 1}`}, ${row.question.text}, ${row.answer.text})
        ON CONFLICT (id) DO NOTHING;
      `);
    }
  }
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE public.payload_locked_documents_rels DROP CONSTRAINT IF EXISTS payload_locked_documents_rels_local_group_pages_fk;
    DROP INDEX IF EXISTS public.payload_locked_documents_rels_local_group_pages_id_idx;
    ALTER TABLE public.payload_locked_documents_rels DROP COLUMN IF EXISTS local_group_pages_id;
    DROP TABLE IF EXISTS public._local_group_pages_v_version_questions;
    DROP TABLE IF EXISTS public._local_group_pages_v_version_points;
    DROP TABLE IF EXISTS public._local_group_pages_v;
    DROP TABLE IF EXISTS public.local_group_pages_questions;
    DROP TABLE IF EXISTS public.local_group_pages_points;
    DROP TABLE IF EXISTS public.local_group_pages;
    DROP TYPE IF EXISTS public.enum__local_group_pages_v_version_page;
    DROP TYPE IF EXISTS public.enum__local_group_pages_v_version_location_slug;
    DROP TYPE IF EXISTS public.enum_local_group_pages_page;
    DROP TYPE IF EXISTS public.enum_local_group_pages_location_slug;
    ALTER TABLE public.users DROP COLUMN IF EXISTS can_edit_group_pages;
  `);
}
