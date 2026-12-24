import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres';

// The five group pages added in December 2026 can have a venue note and photo too.
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    ALTER TYPE "public"."enum_local_group_pages_page" ADD VALUE IF NOT EXISTS 'team-building';
    ALTER TYPE "public"."enum_local_group_pages_page" ADD VALUE IF NOT EXISTS 'family-gatherings';
    ALTER TYPE "public"."enum_local_group_pages_page" ADD VALUE IF NOT EXISTS 'youth-groups';
    ALTER TYPE "public"."enum_local_group_pages_page" ADD VALUE IF NOT EXISTS 'date-night';
    ALTER TYPE "public"."enum_local_group_pages_page" ADD VALUE IF NOT EXISTS 'bus-tours';
    ALTER TYPE "public"."enum__local_group_pages_v_version_page" ADD VALUE IF NOT EXISTS 'team-building';
    ALTER TYPE "public"."enum__local_group_pages_v_version_page" ADD VALUE IF NOT EXISTS 'family-gatherings';
    ALTER TYPE "public"."enum__local_group_pages_v_version_page" ADD VALUE IF NOT EXISTS 'youth-groups';
    ALTER TYPE "public"."enum__local_group_pages_v_version_page" ADD VALUE IF NOT EXISTS 'date-night';
    ALTER TYPE "public"."enum__local_group_pages_v_version_page" ADD VALUE IF NOT EXISTS 'bus-tours';
  `);
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  // Postgres cannot drop a value from an enum; the extra values are harmless.
  await db.execute(sql`SELECT 1;`);
}
