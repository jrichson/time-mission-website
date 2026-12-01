import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

// Venue manager role: owner-assigned venues on users and invites, and a
// review flag that venue manager saves set on location details, announcements
// and blog posts. Matches the schema Payload pushes for these fields.
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    ALTER TYPE "public"."enum_users_role" ADD VALUE IF NOT EXISTS 'venue_manager';
    ALTER TYPE "public"."enum_user_invites_role" ADD VALUE IF NOT EXISTS 'venue_manager';

    DO $$
    BEGIN
      CREATE TYPE "public"."enum_users_venues" AS ENUM(
        'mount-prospect', 'philadelphia', 'west-nyack', 'lincoln', 'manassas', 'houston', 'antwerp',
        'orland-park', 'brussels', 'eindhoven', 'dallas', 'nashville', 'boston', 'edison', 'scottsdale'
      );
    EXCEPTION WHEN duplicate_object THEN NULL;
    END $$;

    DO $$
    BEGIN
      CREATE TYPE "public"."enum_user_invites_venues" AS ENUM(
        'mount-prospect', 'philadelphia', 'west-nyack', 'lincoln', 'manassas', 'houston', 'antwerp',
        'orland-park', 'brussels', 'eindhoven', 'dallas', 'nashville', 'boston', 'edison', 'scottsdale'
      );
    EXCEPTION WHEN duplicate_object THEN NULL;
    END $$;

    CREATE TABLE IF NOT EXISTS "users_venues" (
      "order" integer NOT NULL,
      "parent_id" integer NOT NULL,
      "value" "enum_users_venues",
      "id" serial PRIMARY KEY NOT NULL
    );

    CREATE TABLE IF NOT EXISTS "user_invites_venues" (
      "order" integer NOT NULL,
      "parent_id" integer NOT NULL,
      "value" "enum_user_invites_venues",
      "id" serial PRIMARY KEY NOT NULL
    );

    DO $$
    BEGIN
      ALTER TABLE "users_venues" ADD CONSTRAINT "users_venues_parent_fk"
        FOREIGN KEY ("parent_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END $$;

    DO $$
    BEGIN
      ALTER TABLE "user_invites_venues" ADD CONSTRAINT "user_invites_venues_parent_fk"
        FOREIGN KEY ("parent_id") REFERENCES "public"."user_invites"("id") ON DELETE cascade ON UPDATE no action;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END $$;

    CREATE INDEX IF NOT EXISTS "users_venues_order_idx" ON "users_venues" USING btree ("order");
    CREATE INDEX IF NOT EXISTS "users_venues_parent_idx" ON "users_venues" USING btree ("parent_id");
    CREATE INDEX IF NOT EXISTS "user_invites_venues_order_idx" ON "user_invites_venues" USING btree ("order");
    CREATE INDEX IF NOT EXISTS "user_invites_venues_parent_idx" ON "user_invites_venues" USING btree ("parent_id");

    ALTER TABLE "location_details" ADD COLUMN IF NOT EXISTS "needs_review" boolean DEFAULT false;
    ALTER TABLE "announcement_banners" ADD COLUMN IF NOT EXISTS "needs_review" boolean DEFAULT false;
    ALTER TABLE "blog_posts" ADD COLUMN IF NOT EXISTS "needs_review" boolean DEFAULT false;
  `)
}

// Postgres cannot drop an enum value, so 'venue_manager' stays on the role
// enums. Move any venue managers to editor first so no row depends on it.
export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    UPDATE "users" SET "role" = 'editor' WHERE "role" = 'venue_manager';
    UPDATE "user_invites" SET "role" = 'editor' WHERE "role" = 'venue_manager';

    ALTER TABLE "location_details" DROP COLUMN IF EXISTS "needs_review";
    ALTER TABLE "announcement_banners" DROP COLUMN IF EXISTS "needs_review";
    ALTER TABLE "blog_posts" DROP COLUMN IF EXISTS "needs_review";

    DROP TABLE IF EXISTS "users_venues" CASCADE;
    DROP TABLE IF EXISTS "user_invites_venues" CASCADE;
    DROP TYPE IF EXISTS "public"."enum_users_venues";
    DROP TYPE IF EXISTS "public"."enum_user_invites_venues";
  `)
}
