import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres';

import { LOCAL_FACTS_SNAPSHOT } from '../migration-data/20261205_local_facts_snapshot';

// Local facts: one record per venue with where it is, parking, getting there,
// who comes, a local tip, the landmark and nearby towns, each text fact with
// optional Spanish, Dutch and French. Venue managers get a Local facts switch,
// off for everyone. Generated from the schema Payload pushes for this config;
// seeded from data/locations.json so the site shows the same facts as before.
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    DO $$ BEGIN
      CREATE TYPE public.enum_local_facts_location_slug AS ENUM ('mount-prospect', 'philadelphia', 'west-nyack', 'lincoln', 'manassas', 'houston', 'antwerp', 'orland-park', 'brussels', 'eindhoven', 'dallas', 'nashville', 'boston', 'edison', 'scottsdale');
    EXCEPTION WHEN duplicate_object THEN NULL;
    END $$;
    DO $$ BEGIN
      CREATE TYPE public.enum__local_facts_v_version_location_slug AS ENUM ('mount-prospect', 'philadelphia', 'west-nyack', 'lincoln', 'manassas', 'houston', 'antwerp', 'orland-park', 'brussels', 'eindhoven', 'dallas', 'nashville', 'boston', 'edison', 'scottsdale');
    EXCEPTION WHEN duplicate_object THEN NULL;
    END $$;

    CREATE TABLE IF NOT EXISTS public.local_facts (
      id serial PRIMARY KEY,
      location_slug public.enum_local_facts_location_slug NOT NULL,
      published boolean DEFAULT true,
      needs_review boolean DEFAULT false,
      last_edited_by_id integer,
      landmark character varying,
      landmark_is_inside boolean DEFAULT false,
      where_text character varying,
      where_es character varying,
      where_nl character varying,
      where_fr character varying,
      parking_text character varying,
      parking_es character varying,
      parking_nl character varying,
      parking_fr character varying,
      transit_text character varying,
      transit_es character varying,
      transit_nl character varying,
      transit_fr character varying,
      good_for_text character varying,
      good_for_es character varying,
      good_for_nl character varying,
      good_for_fr character varying,
      local_tip_text character varying,
      local_tip_es character varying,
      local_tip_nl character varying,
      local_tip_fr character varying,
      updated_at timestamp(3) with time zone DEFAULT now() NOT NULL,
      created_at timestamp(3) with time zone DEFAULT now() NOT NULL
    );

    CREATE TABLE IF NOT EXISTS public.local_facts_nearby_towns (
      _order integer NOT NULL,
      _parent_id integer NOT NULL,
      id character varying PRIMARY KEY,
      name character varying NOT NULL
    );

    CREATE TABLE IF NOT EXISTS public._local_facts_v (
      id serial PRIMARY KEY,
      parent_id integer,
      version_location_slug public.enum__local_facts_v_version_location_slug NOT NULL,
      version_published boolean DEFAULT true,
      version_needs_review boolean DEFAULT false,
      version_last_edited_by_id integer,
      version_landmark character varying,
      version_landmark_is_inside boolean DEFAULT false,
      version_where_text character varying,
      version_where_es character varying,
      version_where_nl character varying,
      version_where_fr character varying,
      version_parking_text character varying,
      version_parking_es character varying,
      version_parking_nl character varying,
      version_parking_fr character varying,
      version_transit_text character varying,
      version_transit_es character varying,
      version_transit_nl character varying,
      version_transit_fr character varying,
      version_good_for_text character varying,
      version_good_for_es character varying,
      version_good_for_nl character varying,
      version_good_for_fr character varying,
      version_local_tip_text character varying,
      version_local_tip_es character varying,
      version_local_tip_nl character varying,
      version_local_tip_fr character varying,
      version_updated_at timestamp(3) with time zone,
      version_created_at timestamp(3) with time zone,
      created_at timestamp(3) with time zone DEFAULT now() NOT NULL,
      updated_at timestamp(3) with time zone DEFAULT now() NOT NULL
    );

    CREATE TABLE IF NOT EXISTS public._local_facts_v_version_nearby_towns (
      _order integer NOT NULL,
      _parent_id integer NOT NULL,
      id serial PRIMARY KEY,
      name character varying NOT NULL,
      _uuid character varying
    );

    CREATE INDEX IF NOT EXISTS local_facts_created_at_idx ON public.local_facts USING btree (created_at);
    CREATE INDEX IF NOT EXISTS local_facts_last_edited_by_idx ON public.local_facts USING btree (last_edited_by_id);
    CREATE UNIQUE INDEX IF NOT EXISTS local_facts_location_slug_idx ON public.local_facts USING btree (location_slug);
    CREATE INDEX IF NOT EXISTS local_facts_updated_at_idx ON public.local_facts USING btree (updated_at);
    CREATE INDEX IF NOT EXISTS local_facts_nearby_towns_order_idx ON public.local_facts_nearby_towns USING btree (_order);
    CREATE INDEX IF NOT EXISTS local_facts_nearby_towns_parent_id_idx ON public.local_facts_nearby_towns USING btree (_parent_id);
    CREATE INDEX IF NOT EXISTS _local_facts_v_created_at_idx ON public._local_facts_v USING btree (created_at);
    CREATE INDEX IF NOT EXISTS _local_facts_v_parent_idx ON public._local_facts_v USING btree (parent_id);
    CREATE INDEX IF NOT EXISTS _local_facts_v_updated_at_idx ON public._local_facts_v USING btree (updated_at);
    CREATE INDEX IF NOT EXISTS _local_facts_v_version_version_created_at_idx ON public._local_facts_v USING btree (version_created_at);
    CREATE INDEX IF NOT EXISTS _local_facts_v_version_version_last_edited_by_idx ON public._local_facts_v USING btree (version_last_edited_by_id);
    CREATE INDEX IF NOT EXISTS _local_facts_v_version_version_location_slug_idx ON public._local_facts_v USING btree (version_location_slug);
    CREATE INDEX IF NOT EXISTS _local_facts_v_version_version_updated_at_idx ON public._local_facts_v USING btree (version_updated_at);
    CREATE INDEX IF NOT EXISTS _local_facts_v_version_nearby_towns_order_idx ON public._local_facts_v_version_nearby_towns USING btree (_order);
    CREATE INDEX IF NOT EXISTS _local_facts_v_version_nearby_towns_parent_id_idx ON public._local_facts_v_version_nearby_towns USING btree (_parent_id);

    DO $$ BEGIN
      ALTER TABLE public.local_facts
        ADD CONSTRAINT local_facts_last_edited_by_id_users_id_fk FOREIGN KEY (last_edited_by_id) REFERENCES public.users(id) ON DELETE SET NULL;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END $$;
    DO $$ BEGIN
      ALTER TABLE public.local_facts_nearby_towns
        ADD CONSTRAINT local_facts_nearby_towns_parent_id_fk FOREIGN KEY (_parent_id) REFERENCES public.local_facts(id) ON DELETE CASCADE;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END $$;
    DO $$ BEGIN
      ALTER TABLE public._local_facts_v
        ADD CONSTRAINT _local_facts_v_parent_id_local_facts_id_fk FOREIGN KEY (parent_id) REFERENCES public.local_facts(id) ON DELETE SET NULL;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END $$;
    DO $$ BEGIN
      ALTER TABLE public._local_facts_v
        ADD CONSTRAINT _local_facts_v_version_last_edited_by_id_users_id_fk FOREIGN KEY (version_last_edited_by_id) REFERENCES public.users(id) ON DELETE SET NULL;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END $$;
    DO $$ BEGIN
      ALTER TABLE public._local_facts_v_version_nearby_towns
        ADD CONSTRAINT _local_facts_v_version_nearby_towns_parent_id_fk FOREIGN KEY (_parent_id) REFERENCES public._local_facts_v(id) ON DELETE CASCADE;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END $$;

    ALTER TABLE public.payload_locked_documents_rels ADD COLUMN IF NOT EXISTS local_facts_id integer;
    CREATE INDEX IF NOT EXISTS payload_locked_documents_rels_local_facts_id_idx ON public.payload_locked_documents_rels USING btree (local_facts_id);
    DO $$ BEGIN
      ALTER TABLE public.payload_locked_documents_rels
        ADD CONSTRAINT payload_locked_documents_rels_local_facts_fk FOREIGN KEY (local_facts_id) REFERENCES public.local_facts(id) ON DELETE CASCADE;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END $$;

    ALTER TABLE public.users ADD COLUMN IF NOT EXISTS can_edit_local_facts boolean DEFAULT false;
    UPDATE public.users SET can_edit_local_facts = false WHERE can_edit_local_facts IS NULL;
  `);

  // One approved record per venue. A venue that already has one is left alone.
  for (const venue of LOCAL_FACTS_SNAPSHOT) {
    const facts = venue.facts as Partial<Record<string, string>>;
    const es = (venue.translations as Partial<Record<string, Partial<Record<string, string>>>>).es ?? {};
    const nl = (venue.translations as Partial<Record<string, Partial<Record<string, string>>>>).nl ?? {};
    const fr = (venue.translations as Partial<Record<string, Partial<Record<string, string>>>>).fr ?? {};
    const inserted = await db.execute(sql`
      INSERT INTO public.local_facts (
        location_slug, published, needs_review, landmark, landmark_is_inside,
        where_text, where_es, where_nl, where_fr,
        parking_text, parking_es, parking_nl, parking_fr,
        transit_text, transit_es, transit_nl, transit_fr,
        good_for_text, good_for_es, good_for_nl, good_for_fr,
        local_tip_text, local_tip_es, local_tip_nl, local_tip_fr
      ) VALUES (
        ${venue.locationSlug}::public.enum_local_facts_location_slug, true, false, ${venue.landmark}, ${venue.landmarkIsInside},
        ${facts.where ?? null}, ${es.where ?? null}, ${nl.where ?? null}, ${fr.where ?? null},
        ${facts.parking ?? null}, ${es.parking ?? null}, ${nl.parking ?? null}, ${fr.parking ?? null},
        ${facts.transit ?? null}, ${es.transit ?? null}, ${nl.transit ?? null}, ${fr.transit ?? null},
        ${facts.goodFor ?? null}, ${es.goodFor ?? null}, ${nl.goodFor ?? null}, ${fr.goodFor ?? null},
        ${facts.localTip ?? null}, ${es.localTip ?? null}, ${nl.localTip ?? null}, ${fr.localTip ?? null}
      )
      ON CONFLICT (location_slug) DO NOTHING
      RETURNING id;
    `);
    const id = (inserted as unknown as { rows?: Array<{ id: number }> }).rows?.[0]?.id;
    if (id == null) continue;
    for (const [order, name] of venue.nearbyTowns.entries()) {
      await db.execute(sql`
        INSERT INTO public.local_facts_nearby_towns (_order, _parent_id, id, name)
        VALUES (${order + 1}, ${id}, ${`seed-${venue.locationSlug}-${order + 1}`}, ${name})
        ON CONFLICT (id) DO NOTHING;
      `);
    }
  }
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE public.payload_locked_documents_rels DROP CONSTRAINT IF EXISTS payload_locked_documents_rels_local_facts_fk;
    DROP INDEX IF EXISTS public.payload_locked_documents_rels_local_facts_id_idx;
    ALTER TABLE public.payload_locked_documents_rels DROP COLUMN IF EXISTS local_facts_id;
    DROP TABLE IF EXISTS public._local_facts_v_version_nearby_towns;
    DROP TABLE IF EXISTS public._local_facts_v;
    DROP TABLE IF EXISTS public.local_facts_nearby_towns;
    DROP TABLE IF EXISTS public.local_facts;
    DROP TYPE IF EXISTS public.enum__local_facts_v_version_location_slug;
    DROP TYPE IF EXISTS public.enum_local_facts_location_slug;
    ALTER TABLE public.users DROP COLUMN IF EXISTS can_edit_local_facts;
  `);
}
