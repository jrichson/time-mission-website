import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

// What each venue manager may change, set by the owner on People and access.
// Existing accounts keep today's access: hours, announcements and blog posts on,
// booking and waiver links off. Generated from the schema Payload pushes for
// this config.
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE public.users ADD COLUMN IF NOT EXISTS can_edit_hours boolean DEFAULT true;
    ALTER TABLE public.users ADD COLUMN IF NOT EXISTS can_edit_announcements boolean DEFAULT true;
    ALTER TABLE public.users ADD COLUMN IF NOT EXISTS can_edit_blog boolean DEFAULT true;
    ALTER TABLE public.users ADD COLUMN IF NOT EXISTS can_edit_booking_links boolean DEFAULT false;

    UPDATE public.users SET can_edit_hours = true WHERE can_edit_hours IS NULL;
    UPDATE public.users SET can_edit_announcements = true WHERE can_edit_announcements IS NULL;
    UPDATE public.users SET can_edit_blog = true WHERE can_edit_blog IS NULL;
    UPDATE public.users SET can_edit_booking_links = false WHERE can_edit_booking_links IS NULL;
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE public.users DROP COLUMN IF EXISTS can_edit_booking_links;
    ALTER TABLE public.users DROP COLUMN IF EXISTS can_edit_blog;
    ALTER TABLE public.users DROP COLUMN IF EXISTS can_edit_announcements;
    ALTER TABLE public.users DROP COLUMN IF EXISTS can_edit_hours;
  `)
}
