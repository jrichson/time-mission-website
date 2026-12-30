import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres';

import { ACTIVE_MISSIONS_SNAPSHOT as snapshot } from '../migration-data/20270102_active_missions_snapshot';

async function setHiddenMissions(
  db: MigrateUpArgs['db'],
  venues: Record<string, readonly string[]>,
): Promise<void> {
  for (const [slug, missionIds] of Object.entries(venues)) {
    await db.execute(sql`
      DELETE FROM "location_details_hidden_mission_ids" hidden
      USING "location_details" details
      WHERE hidden."_parent_id" = details."id"
        AND details."location_slug"::text = ${slug};
    `);
    for (const [order, missionId] of missionIds.entries()) {
      await db.execute(sql`
        INSERT INTO "location_details_hidden_mission_ids" ("_order", "_parent_id", "id", "mission_id")
        SELECT ${order}, details."id", ${`${slug}-hidden-${missionId}`}, ${missionId}
        FROM "location_details" details
        WHERE details."location_slug"::text = ${slug};
      `);
    }
    await db.execute(sql`
      UPDATE "location_details" SET "updated_at" = now() WHERE "location_slug"::text = ${slug};
    `);
  }
}

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await setHiddenMissions(db, snapshot.hidden);
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await setHiddenMissions(db, snapshot.previouslyHidden);
}
