import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres';

import { PRESS_COVERAGE_SNAPSHOT as articles } from '../migration-data/20261201_press_coverage_snapshot';

// External press articles for /press/in-the-news, stored like the MassLive entry:
// published, in the press room, not in the sitemap, linking out to the outlet.
export async function up({ db }: MigrateUpArgs): Promise<void> {
  for (const article of articles) {
    await db.execute(sql`
      INSERT INTO "blog_posts" (
        "title", "slug", "location_slug", "publish_date", "published", "include_in_sitemap",
        "show_in_press_room", "excerpt", "body", "post_type", "external_url", "external_publisher",
        "hero_image", "seo_meta_title", "seo_meta_description", "seo_robots", "seo_og_image", "seo_twitter_image"
      )
      VALUES (
        ${article.title},
        ${article.id},
        NULL,
        ${`${article.publishDateIso}T12:00:00.000Z`}::timestamptz,
        true,
        false,
        true,
        jsonb_build_object(
          'root', jsonb_build_object(
            'type', 'root', 'format', '', 'indent', 0, 'version', 1,
            'children', jsonb_build_array(
              jsonb_build_object(
                'type', 'paragraph', 'format', '', 'indent', 0, 'version', 1,
                'children', jsonb_build_array(
                  jsonb_build_object(
                    'detail', 0, 'format', 0, 'mode', 'normal', 'style', '',
                    'text', ${article.summary}::text, 'type', 'text', 'version', 1
                  )
                )
              )
            )
          )
        ),
        NULL,
        'external'::"enum_blog_posts_post_type",
        ${article.href},
        ${article.publisher},
        ${article.image},
        ${article.title},
        ${article.summary},
        'noindex,follow'::"enum_blog_posts_seo_robots",
        ${article.image},
        ${article.image}
      )
      ON CONFLICT ("slug") DO NOTHING;
    `);
  }
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  for (const article of articles) {
    await db.execute(sql`DELETE FROM "blog_posts" WHERE "slug" = ${article.id} AND "external_url" = ${article.href};`);
  }
}
