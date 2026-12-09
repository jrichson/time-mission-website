import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres';

import { LOCAL_FACTS_FILL } from '../migration-data/20261207_local_facts_fill';

// Fills blank local facts for every venue except Manassas. A field that already has a
// value is kept, so edits made in the CMS survive. Nearby towns are added only to a
// venue that has none. The landmark "inside" flag is set when this fill adds the
// landmark, or when the entry gives the flag without a landmark (Orland Park, which is
// next to the mall rather than inside it). Facts stay hidden on the site until an admin
// turns on "Show local facts on the website".
export async function up({ db }: MigrateUpArgs): Promise<void> {
  for (const venue of LOCAL_FACTS_FILL) {
    const slug = venue.locationSlug;
    const t = (fact: keyof Pick<typeof venue, 'where' | 'parking' | 'transit' | 'goodFor' | 'localTip'>, lang: 'en' | 'es' | 'nl' | 'fr') =>
      venue[fact]?.[lang] ?? null;

    await db.execute(sql`
      UPDATE public.local_facts SET
        landmark_is_inside = CASE
          WHEN ${venue.landmarkIsInside ?? null}::boolean IS NULL THEN landmark_is_inside
          WHEN ${venue.landmark ?? null}::text IS NULL THEN ${venue.landmarkIsInside ?? null}::boolean
          WHEN landmark IS NULL OR landmark = '' THEN ${venue.landmarkIsInside ?? null}::boolean
          ELSE landmark_is_inside
        END,
        landmark = COALESCE(NULLIF(landmark, ''), ${venue.landmark ?? null}),
        where_text = COALESCE(NULLIF(where_text, ''), ${t('where', 'en')}),
        where_es = COALESCE(NULLIF(where_es, ''), ${t('where', 'es')}),
        where_nl = COALESCE(NULLIF(where_nl, ''), ${t('where', 'nl')}),
        where_fr = COALESCE(NULLIF(where_fr, ''), ${t('where', 'fr')}),
        parking_text = COALESCE(NULLIF(parking_text, ''), ${t('parking', 'en')}),
        parking_es = COALESCE(NULLIF(parking_es, ''), ${t('parking', 'es')}),
        parking_nl = COALESCE(NULLIF(parking_nl, ''), ${t('parking', 'nl')}),
        parking_fr = COALESCE(NULLIF(parking_fr, ''), ${t('parking', 'fr')}),
        transit_text = COALESCE(NULLIF(transit_text, ''), ${t('transit', 'en')}),
        transit_es = COALESCE(NULLIF(transit_es, ''), ${t('transit', 'es')}),
        transit_nl = COALESCE(NULLIF(transit_nl, ''), ${t('transit', 'nl')}),
        transit_fr = COALESCE(NULLIF(transit_fr, ''), ${t('transit', 'fr')}),
        good_for_text = COALESCE(NULLIF(good_for_text, ''), ${t('goodFor', 'en')}),
        good_for_es = COALESCE(NULLIF(good_for_es, ''), ${t('goodFor', 'es')}),
        good_for_nl = COALESCE(NULLIF(good_for_nl, ''), ${t('goodFor', 'nl')}),
        good_for_fr = COALESCE(NULLIF(good_for_fr, ''), ${t('goodFor', 'fr')}),
        local_tip_text = COALESCE(NULLIF(local_tip_text, ''), ${t('localTip', 'en')}),
        local_tip_es = COALESCE(NULLIF(local_tip_es, ''), ${t('localTip', 'es')}),
        local_tip_nl = COALESCE(NULLIF(local_tip_nl, ''), ${t('localTip', 'nl')}),
        local_tip_fr = COALESCE(NULLIF(local_tip_fr, ''), ${t('localTip', 'fr')}),
        updated_at = now()
      WHERE location_slug = ${slug}::public.enum_local_facts_location_slug;
    `);

    const towns = venue.nearbyTowns ?? [];
    for (const [order, name] of towns.entries()) {
      await db.execute(sql`
        INSERT INTO public.local_facts_nearby_towns (_order, _parent_id, id, name)
        SELECT ${order + 1}, lf.id, ${`fill-${slug}-${order + 1}`}, ${name}
        FROM public.local_facts lf
        WHERE lf.location_slug = ${slug}::public.enum_local_facts_location_slug
          AND NOT EXISTS (
            SELECT 1 FROM public.local_facts_nearby_towns t
            WHERE t._parent_id = lf.id AND t.id NOT LIKE ${`fill-${slug}-%`}
          )
        ON CONFLICT (id) DO NOTHING;
      `);
    }
  }
}

// Data only. Facts typed in the CMS after this ran cannot be told apart from the fill,
// so down leaves them in place.
export async function down(_args: MigrateDownArgs): Promise<void> {}
