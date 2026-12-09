import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

// Edit history for location details, announcements and blog posts: Payload
// version tables (one snapshot per save, up to 50 per record) and a
// last_edited_by_id column recording who saved. Generated from the schema
// Payload pushes for this config, so it matches what the ORM expects.
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE public.location_details ADD COLUMN IF NOT EXISTS last_edited_by_id integer;

    ALTER TABLE public.announcement_banners ADD COLUMN IF NOT EXISTS last_edited_by_id integer;

    ALTER TABLE public.blog_posts ADD COLUMN IF NOT EXISTS last_edited_by_id integer;

    CREATE TYPE public.enum__announcement_banners_v_target_location_slug AS ENUM (
        'antwerp',
        'boston',
        'brussels',
        'dallas',
        'edison',
        'eindhoven',
        'houston',
        'lincoln',
        'manassas',
        'mount-prospect',
        'nashville',
        'orland-park',
        'philadelphia',
        'west-nyack'
    );

    CREATE TYPE public.enum__announcement_banners_v_version_target_regions_region AS ENUM (
        'us',
        'europe'
    );

    CREATE TYPE public.enum__announcement_banners_v_version_target_scope AS ENUM (
        'global',
        'regions',
        'locations'
    );

    CREATE TYPE public.enum__announcement_banners_v_version_ticker_behavior AS ENUM (
        'auto',
        'static',
        'animated'
    );

    CREATE TYPE public.enum__blog_posts_v_version_location_slug AS ENUM (
        'mount-prospect',
        'philadelphia',
        'west-nyack',
        'lincoln',
        'manassas',
        'houston',
        'antwerp',
        'orland-park',
        'brussels',
        'eindhoven',
        'dallas',
        'nashville',
        'boston',
        'edison',
        'scottsdale'
    );

    CREATE TYPE public.enum__blog_posts_v_version_post_type AS ENUM (
        'article',
        'external'
    );

    CREATE TYPE public.enum__blog_posts_v_version_seo_robots AS ENUM (
        'index,follow',
        'noindex,follow'
    );

    CREATE TYPE public.enum__location_details_v_version_hidden_mission_ids_mission_id AS ENUM (
        '1001',
        '1002',
        '1003',
        '1004',
        '1005',
        '1006',
        '1007',
        '1008',
        '1009',
        '1010',
        '1011',
        '1012',
        '1013',
        '1014',
        '1015',
        '1016',
        '1017',
        '1018',
        '1019',
        '1020',
        '1021',
        '1022',
        '1023',
        '1024',
        '1025',
        '1026',
        '1027',
        '1030',
        '1031',
        '1033'
    );

    CREATE TYPE public.enum__location_details_v_version_location_slug AS ENUM (
        'mount-prospect',
        'philadelphia',
        'west-nyack',
        'lincoln',
        'manassas',
        'houston',
        'antwerp',
        'orland-park',
        'brussels',
        'eindhoven',
        'dallas',
        'nashville',
        'boston',
        'edison',
        'scottsdale'
    );

    CREATE TABLE public._announcement_banners_v (
        id integer NOT NULL,
        parent_id integer,
        version_title character varying NOT NULL,
        version_published boolean DEFAULT false,
        version_needs_review boolean DEFAULT false,
        version_last_edited_by_id integer,
        version_message character varying NOT NULL,
        version_ticker_behavior public.enum__announcement_banners_v_version_ticker_behavior DEFAULT 'auto'::public.enum__announcement_banners_v_version_ticker_behavior NOT NULL,
        version_target_scope public.enum__announcement_banners_v_version_target_scope DEFAULT 'global'::public.enum__announcement_banners_v_version_target_scope NOT NULL,
        version_starts_at timestamp(3) with time zone,
        version_ends_at timestamp(3) with time zone,
        version_link_label character varying,
        version_link_url character varying,
        version_priority numeric DEFAULT 0,
        version_updated_at timestamp(3) with time zone,
        version_created_at timestamp(3) with time zone,
        created_at timestamp(3) with time zone DEFAULT now() NOT NULL,
        updated_at timestamp(3) with time zone DEFAULT now() NOT NULL
    );

    CREATE SEQUENCE public._announcement_banners_v_id_seq
        AS integer
        START WITH 1
        INCREMENT BY 1
        NO MINVALUE
        NO MAXVALUE
        CACHE 1;

    ALTER SEQUENCE public._announcement_banners_v_id_seq OWNED BY public._announcement_banners_v.id;

    CREATE TABLE public._announcement_banners_v_version_target_locations (
        _order integer NOT NULL,
        _parent_id integer NOT NULL,
        id integer NOT NULL,
        location_slug public.enum__announcement_banners_v_target_location_slug,
        _uuid character varying
    );

    CREATE SEQUENCE public._announcement_banners_v_version_target_locations_id_seq
        AS integer
        START WITH 1
        INCREMENT BY 1
        NO MINVALUE
        NO MAXVALUE
        CACHE 1;

    ALTER SEQUENCE public._announcement_banners_v_version_target_locations_id_seq OWNED BY public._announcement_banners_v_version_target_locations.id;

    CREATE TABLE public._announcement_banners_v_version_target_regions (
        _order integer NOT NULL,
        _parent_id integer NOT NULL,
        id integer NOT NULL,
        region public.enum__announcement_banners_v_version_target_regions_region,
        _uuid character varying
    );

    CREATE SEQUENCE public._announcement_banners_v_version_target_regions_id_seq
        AS integer
        START WITH 1
        INCREMENT BY 1
        NO MINVALUE
        NO MAXVALUE
        CACHE 1;

    ALTER SEQUENCE public._announcement_banners_v_version_target_regions_id_seq OWNED BY public._announcement_banners_v_version_target_regions.id;

    CREATE TABLE public._blog_posts_v (
        id integer NOT NULL,
        parent_id integer,
        version_published boolean DEFAULT false,
        version_include_in_sitemap boolean DEFAULT true,
        version_show_in_press_room boolean DEFAULT false,
        version_needs_review boolean DEFAULT false,
        version_last_edited_by_id integer,
        version_post_type public.enum__blog_posts_v_version_post_type DEFAULT 'article'::public.enum__blog_posts_v_version_post_type NOT NULL,
        version_title character varying NOT NULL,
        version_slug character varying NOT NULL,
        version_location_slug public.enum__blog_posts_v_version_location_slug,
        version_publish_date timestamp(3) with time zone NOT NULL,
        version_excerpt jsonb NOT NULL,
        version_external_url character varying,
        version_external_publisher character varying,
        version_body jsonb,
        version_hero_media_id integer,
        version_hero_image character varying DEFAULT '/assets/photos/experiences/Time-Mission_Magma_Mayhem-2.jpg'::character varying,
        version_seo_meta_title character varying,
        version_seo_meta_description character varying,
        version_seo_robots public.enum__blog_posts_v_version_seo_robots DEFAULT 'index,follow'::public.enum__blog_posts_v_version_seo_robots,
        version_seo_og_image character varying,
        version_seo_twitter_image character varying,
        version_updated_at timestamp(3) with time zone,
        version_created_at timestamp(3) with time zone,
        created_at timestamp(3) with time zone DEFAULT now() NOT NULL,
        updated_at timestamp(3) with time zone DEFAULT now() NOT NULL
    );

    CREATE SEQUENCE public._blog_posts_v_id_seq
        AS integer
        START WITH 1
        INCREMENT BY 1
        NO MINVALUE
        NO MAXVALUE
        CACHE 1;

    ALTER SEQUENCE public._blog_posts_v_id_seq OWNED BY public._blog_posts_v.id;

    CREATE TABLE public._location_details_v (
        id integer NOT NULL,
        parent_id integer,
        version_title character varying NOT NULL,
        version_location_slug public.enum__location_details_v_version_location_slug NOT NULL,
        version_published boolean DEFAULT true,
        version_needs_review boolean DEFAULT false,
        version_last_edited_by_id integer,
        version_address_line1 character varying,
        version_address_line2 character varying,
        version_address_city character varying NOT NULL,
        version_address_state character varying,
        version_address_zip character varying,
        version_address_country character varying NOT NULL,
        version_hours_mon_label character varying,
        version_hours_mon_open character varying,
        version_hours_mon_close character varying,
        version_hours_tue_label character varying,
        version_hours_tue_open character varying,
        version_hours_tue_close character varying,
        version_hours_wed_label character varying,
        version_hours_wed_open character varying,
        version_hours_wed_close character varying,
        version_hours_thu_label character varying,
        version_hours_thu_open character varying,
        version_hours_thu_close character varying,
        version_hours_fri_label character varying,
        version_hours_fri_open character varying,
        version_hours_fri_close character varying,
        version_hours_sat_label character varying,
        version_hours_sat_open character varying,
        version_hours_sat_close character varying,
        version_hours_sun_label character varying,
        version_hours_sun_open character varying,
        version_hours_sun_close character varying,
        version_external_links_booking_url character varying,
        version_external_links_roller_checkout_url character varying,
        version_external_links_gift_card_url character varying,
        version_external_links_waiver_url character varying,
        version_external_links_external_url character varying,
        version_updated_at timestamp(3) with time zone,
        version_created_at timestamp(3) with time zone,
        created_at timestamp(3) with time zone DEFAULT now() NOT NULL,
        updated_at timestamp(3) with time zone DEFAULT now() NOT NULL
    );

    CREATE SEQUENCE public._location_details_v_id_seq
        AS integer
        START WITH 1
        INCREMENT BY 1
        NO MINVALUE
        NO MAXVALUE
        CACHE 1;

    ALTER SEQUENCE public._location_details_v_id_seq OWNED BY public._location_details_v.id;

    CREATE TABLE public._location_details_v_version_group_form_urls (
        _order integer NOT NULL,
        _parent_id integer NOT NULL,
        id integer NOT NULL,
        form_key character varying NOT NULL,
        url character varying NOT NULL,
        _uuid character varying
    );

    CREATE SEQUENCE public._location_details_v_version_group_form_urls_id_seq
        AS integer
        START WITH 1
        INCREMENT BY 1
        NO MINVALUE
        NO MAXVALUE
        CACHE 1;

    ALTER SEQUENCE public._location_details_v_version_group_form_urls_id_seq OWNED BY public._location_details_v_version_group_form_urls.id;

    CREATE TABLE public._location_details_v_version_hidden_mission_ids (
        _order integer NOT NULL,
        _parent_id integer NOT NULL,
        id integer NOT NULL,
        mission_id public.enum__location_details_v_version_hidden_mission_ids_mission_id NOT NULL,
        _uuid character varying
    );

    CREATE SEQUENCE public._location_details_v_version_hidden_mission_ids_id_seq
        AS integer
        START WITH 1
        INCREMENT BY 1
        NO MINVALUE
        NO MAXVALUE
        CACHE 1;

    ALTER SEQUENCE public._location_details_v_version_hidden_mission_ids_id_seq OWNED BY public._location_details_v_version_hidden_mission_ids.id;

    CREATE TABLE public._location_details_v_version_special_hours (
        _order integer NOT NULL,
        _parent_id integer NOT NULL,
        id integer NOT NULL,
        date character varying NOT NULL,
        name character varying NOT NULL,
        label character varying NOT NULL,
        open character varying,
        close character varying,
        _uuid character varying
    );

    CREATE SEQUENCE public._location_details_v_version_special_hours_id_seq
        AS integer
        START WITH 1
        INCREMENT BY 1
        NO MINVALUE
        NO MAXVALUE
        CACHE 1;

    ALTER SEQUENCE public._location_details_v_version_special_hours_id_seq OWNED BY public._location_details_v_version_special_hours.id;

    ALTER TABLE ONLY public._announcement_banners_v ALTER COLUMN id SET DEFAULT nextval('public._announcement_banners_v_id_seq'::regclass);

    ALTER TABLE ONLY public._announcement_banners_v_version_target_locations ALTER COLUMN id SET DEFAULT nextval('public._announcement_banners_v_version_target_locations_id_seq'::regclass);

    ALTER TABLE ONLY public._announcement_banners_v_version_target_regions ALTER COLUMN id SET DEFAULT nextval('public._announcement_banners_v_version_target_regions_id_seq'::regclass);

    ALTER TABLE ONLY public._blog_posts_v ALTER COLUMN id SET DEFAULT nextval('public._blog_posts_v_id_seq'::regclass);

    ALTER TABLE ONLY public._location_details_v ALTER COLUMN id SET DEFAULT nextval('public._location_details_v_id_seq'::regclass);

    ALTER TABLE ONLY public._location_details_v_version_group_form_urls ALTER COLUMN id SET DEFAULT nextval('public._location_details_v_version_group_form_urls_id_seq'::regclass);

    ALTER TABLE ONLY public._location_details_v_version_hidden_mission_ids ALTER COLUMN id SET DEFAULT nextval('public._location_details_v_version_hidden_mission_ids_id_seq'::regclass);

    ALTER TABLE ONLY public._location_details_v_version_special_hours ALTER COLUMN id SET DEFAULT nextval('public._location_details_v_version_special_hours_id_seq'::regclass);

    ALTER TABLE ONLY public._announcement_banners_v
        ADD CONSTRAINT _announcement_banners_v_pkey PRIMARY KEY (id);

    ALTER TABLE ONLY public._announcement_banners_v_version_target_locations
        ADD CONSTRAINT _announcement_banners_v_version_target_locations_pkey PRIMARY KEY (id);

    ALTER TABLE ONLY public._announcement_banners_v_version_target_regions
        ADD CONSTRAINT _announcement_banners_v_version_target_regions_pkey PRIMARY KEY (id);

    ALTER TABLE ONLY public._blog_posts_v
        ADD CONSTRAINT _blog_posts_v_pkey PRIMARY KEY (id);

    ALTER TABLE ONLY public._location_details_v
        ADD CONSTRAINT _location_details_v_pkey PRIMARY KEY (id);

    ALTER TABLE ONLY public._location_details_v_version_group_form_urls
        ADD CONSTRAINT _location_details_v_version_group_form_urls_pkey PRIMARY KEY (id);

    ALTER TABLE ONLY public._location_details_v_version_hidden_mission_ids
        ADD CONSTRAINT _location_details_v_version_hidden_mission_ids_pkey PRIMARY KEY (id);

    ALTER TABLE ONLY public._location_details_v_version_special_hours
        ADD CONSTRAINT _location_details_v_version_special_hours_pkey PRIMARY KEY (id);

    CREATE INDEX _announcement_banners_v_created_at_idx ON public._announcement_banners_v USING btree (created_at);

    CREATE INDEX _announcement_banners_v_parent_idx ON public._announcement_banners_v USING btree (parent_id);

    CREATE INDEX _announcement_banners_v_updated_at_idx ON public._announcement_banners_v USING btree (updated_at);

    CREATE INDEX _announcement_banners_v_version_target_locations_order_idx ON public._announcement_banners_v_version_target_locations USING btree (_order);

    CREATE INDEX _announcement_banners_v_version_target_locations_parent_id_idx ON public._announcement_banners_v_version_target_locations USING btree (_parent_id);

    CREATE INDEX _announcement_banners_v_version_target_regions_order_idx ON public._announcement_banners_v_version_target_regions USING btree (_order);

    CREATE INDEX _announcement_banners_v_version_target_regions_parent_id_idx ON public._announcement_banners_v_version_target_regions USING btree (_parent_id);

    CREATE INDEX _announcement_banners_v_version_version_created_at_idx ON public._announcement_banners_v USING btree (version_created_at);

    CREATE INDEX _announcement_banners_v_version_version_last_edited_by_idx ON public._announcement_banners_v USING btree (version_last_edited_by_id);

    CREATE INDEX _announcement_banners_v_version_version_updated_at_idx ON public._announcement_banners_v USING btree (version_updated_at);

    CREATE INDEX _blog_posts_v_created_at_idx ON public._blog_posts_v USING btree (created_at);

    CREATE INDEX _blog_posts_v_parent_idx ON public._blog_posts_v USING btree (parent_id);

    CREATE INDEX _blog_posts_v_updated_at_idx ON public._blog_posts_v USING btree (updated_at);

    CREATE INDEX _blog_posts_v_version_version_created_at_idx ON public._blog_posts_v USING btree (version_created_at);

    CREATE INDEX _blog_posts_v_version_version_hero_media_idx ON public._blog_posts_v USING btree (version_hero_media_id);

    CREATE INDEX _blog_posts_v_version_version_last_edited_by_idx ON public._blog_posts_v USING btree (version_last_edited_by_id);

    CREATE INDEX _blog_posts_v_version_version_slug_idx ON public._blog_posts_v USING btree (version_slug);

    CREATE INDEX _blog_posts_v_version_version_updated_at_idx ON public._blog_posts_v USING btree (version_updated_at);

    CREATE INDEX _location_details_v_created_at_idx ON public._location_details_v USING btree (created_at);

    CREATE INDEX _location_details_v_parent_idx ON public._location_details_v USING btree (parent_id);

    CREATE INDEX _location_details_v_updated_at_idx ON public._location_details_v USING btree (updated_at);

    CREATE INDEX _location_details_v_version_group_form_urls_order_idx ON public._location_details_v_version_group_form_urls USING btree (_order);

    CREATE INDEX _location_details_v_version_group_form_urls_parent_id_idx ON public._location_details_v_version_group_form_urls USING btree (_parent_id);

    CREATE INDEX _location_details_v_version_hidden_mission_ids_order_idx ON public._location_details_v_version_hidden_mission_ids USING btree (_order);

    CREATE INDEX _location_details_v_version_hidden_mission_ids_parent_id_idx ON public._location_details_v_version_hidden_mission_ids USING btree (_parent_id);

    CREATE INDEX _location_details_v_version_special_hours_order_idx ON public._location_details_v_version_special_hours USING btree (_order);

    CREATE INDEX _location_details_v_version_special_hours_parent_id_idx ON public._location_details_v_version_special_hours USING btree (_parent_id);

    CREATE INDEX _location_details_v_version_version_created_at_idx ON public._location_details_v USING btree (version_created_at);

    CREATE INDEX _location_details_v_version_version_last_edited_by_idx ON public._location_details_v USING btree (version_last_edited_by_id);

    CREATE INDEX _location_details_v_version_version_location_slug_idx ON public._location_details_v USING btree (version_location_slug);

    CREATE INDEX _location_details_v_version_version_updated_at_idx ON public._location_details_v USING btree (version_updated_at);

    CREATE INDEX announcement_banners_last_edited_by_idx ON public.announcement_banners USING btree (last_edited_by_id);

    CREATE INDEX blog_posts_last_edited_by_idx ON public.blog_posts USING btree (last_edited_by_id);

    CREATE INDEX location_details_last_edited_by_idx ON public.location_details USING btree (last_edited_by_id);

    ALTER TABLE ONLY public._announcement_banners_v
        ADD CONSTRAINT _announcement_banners_v_parent_id_announcement_banners_id_fk FOREIGN KEY (parent_id) REFERENCES public.announcement_banners(id) ON DELETE SET NULL;

    ALTER TABLE ONLY public._announcement_banners_v
        ADD CONSTRAINT _announcement_banners_v_version_last_edited_by_id_users_id_fk FOREIGN KEY (version_last_edited_by_id) REFERENCES public.users(id) ON DELETE SET NULL;

    ALTER TABLE ONLY public._announcement_banners_v_version_target_locations
        ADD CONSTRAINT _announcement_banners_v_version_target_locations_parent_id_fk FOREIGN KEY (_parent_id) REFERENCES public._announcement_banners_v(id) ON DELETE CASCADE;

    ALTER TABLE ONLY public._announcement_banners_v_version_target_regions
        ADD CONSTRAINT _announcement_banners_v_version_target_regions_parent_id_fk FOREIGN KEY (_parent_id) REFERENCES public._announcement_banners_v(id) ON DELETE CASCADE;

    ALTER TABLE ONLY public._blog_posts_v
        ADD CONSTRAINT _blog_posts_v_parent_id_blog_posts_id_fk FOREIGN KEY (parent_id) REFERENCES public.blog_posts(id) ON DELETE SET NULL;

    ALTER TABLE ONLY public._blog_posts_v
        ADD CONSTRAINT _blog_posts_v_version_hero_media_id_media_id_fk FOREIGN KEY (version_hero_media_id) REFERENCES public.media(id) ON DELETE SET NULL;

    ALTER TABLE ONLY public._blog_posts_v
        ADD CONSTRAINT _blog_posts_v_version_last_edited_by_id_users_id_fk FOREIGN KEY (version_last_edited_by_id) REFERENCES public.users(id) ON DELETE SET NULL;

    ALTER TABLE ONLY public._location_details_v
        ADD CONSTRAINT _location_details_v_parent_id_location_details_id_fk FOREIGN KEY (parent_id) REFERENCES public.location_details(id) ON DELETE SET NULL;

    ALTER TABLE ONLY public._location_details_v_version_group_form_urls
        ADD CONSTRAINT _location_details_v_version_group_form_urls_parent_id_fk FOREIGN KEY (_parent_id) REFERENCES public._location_details_v(id) ON DELETE CASCADE;

    ALTER TABLE ONLY public._location_details_v_version_hidden_mission_ids
        ADD CONSTRAINT _location_details_v_version_hidden_mission_ids_parent_id_fk FOREIGN KEY (_parent_id) REFERENCES public._location_details_v(id) ON DELETE CASCADE;

    ALTER TABLE ONLY public._location_details_v
        ADD CONSTRAINT _location_details_v_version_last_edited_by_id_users_id_fk FOREIGN KEY (version_last_edited_by_id) REFERENCES public.users(id) ON DELETE SET NULL;

    ALTER TABLE ONLY public._location_details_v_version_special_hours
        ADD CONSTRAINT _location_details_v_version_special_hours_parent_id_fk FOREIGN KEY (_parent_id) REFERENCES public._location_details_v(id) ON DELETE CASCADE;

    ALTER TABLE ONLY public.announcement_banners
        ADD CONSTRAINT announcement_banners_last_edited_by_id_users_id_fk FOREIGN KEY (last_edited_by_id) REFERENCES public.users(id) ON DELETE SET NULL;

    ALTER TABLE ONLY public.blog_posts
        ADD CONSTRAINT blog_posts_last_edited_by_id_users_id_fk FOREIGN KEY (last_edited_by_id) REFERENCES public.users(id) ON DELETE SET NULL;

    ALTER TABLE ONLY public.location_details
        ADD CONSTRAINT location_details_last_edited_by_id_users_id_fk FOREIGN KEY (last_edited_by_id) REFERENCES public.users(id) ON DELETE SET NULL;
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    DROP TABLE IF EXISTS "_announcement_banners_v_version_target_locations" CASCADE;
    DROP TABLE IF EXISTS "_announcement_banners_v_version_target_regions" CASCADE;
    DROP TABLE IF EXISTS "_announcement_banners_v" CASCADE;
    DROP TABLE IF EXISTS "_blog_posts_v" CASCADE;
    DROP TABLE IF EXISTS "_location_details_v_version_group_form_urls" CASCADE;
    DROP TABLE IF EXISTS "_location_details_v_version_hidden_mission_ids" CASCADE;
    DROP TABLE IF EXISTS "_location_details_v_version_special_hours" CASCADE;
    DROP TABLE IF EXISTS "_location_details_v" CASCADE;
    DROP TYPE IF EXISTS "public"."enum__announcement_banners_v_target_location_slug";
    DROP TYPE IF EXISTS "public"."enum__announcement_banners_v_version_target_regions_region";
    DROP TYPE IF EXISTS "public"."enum__announcement_banners_v_version_target_scope";
    DROP TYPE IF EXISTS "public"."enum__announcement_banners_v_version_ticker_behavior";
    DROP TYPE IF EXISTS "public"."enum__blog_posts_v_version_location_slug";
    DROP TYPE IF EXISTS "public"."enum__blog_posts_v_version_post_type";
    DROP TYPE IF EXISTS "public"."enum__blog_posts_v_version_seo_robots";
    DROP TYPE IF EXISTS "public"."enum__location_details_v_version_hidden_mission_ids_mission_id";
    DROP TYPE IF EXISTS "public"."enum__location_details_v_version_location_slug";
    ALTER TABLE "location_details" DROP COLUMN IF EXISTS "last_edited_by_id";
    ALTER TABLE "announcement_banners" DROP COLUMN IF EXISTS "last_edited_by_id";
    ALTER TABLE "blog_posts" DROP COLUMN IF EXISTS "last_edited_by_id";
  `)
}
