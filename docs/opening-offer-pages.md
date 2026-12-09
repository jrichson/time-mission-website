# Opening offer pages

A location's launch offer: a "50% off tickets" page at `/<location>/grand-opening`
with a promo code, a Book Now button straight to the Roller checkout, and the
location's ticker linking to it. Nashville's (`/nashville/grand-opening`, code
OPEN50) was the first.

## Make one

```bash
npm run new:opening-offer -- --location dallas --code OPEN50 \
  --booking-url "https://ecom.roller.app/<Venue>/onlinecheckout/en-US/products?code=OPEN50" \
  --image ~/Downloads/offer.jpg
```

Options:
- `--percent 25`: a discount other than 50%.
- `--image <file>`: the offer artwork, ideally square and 1600 px or larger. Without it,
  the page uses the standard group photo.
- `--no-ticker`: leave the location's ticker alone.
- `--dry-run`: list what it would write, and change nothing.

It writes:
- the page (`src/pages/<slug>/grand-opening.astro`, using `OpeningOfferPage.astro`);
- the route (in the sitemap, so Google indexes it), the `.html` redirect and the SEO title;
- the Spanish copy and four image sizes;
- the ticker text in four languages, and adds the location to the US ticker list;
- a CMS migration that seeds the site page. It also points the location's live ticker at
  the offer, but only if the ticker still says what it said when the command ran.

The command prints notes for anything it could not do itself, such as a test that pins
the old ticker text.

## Then

1. `npx vitest run` and `npm run build:us`. Commit `functions/_shared/location-route-manifest.mjs`,
   which the build updates.
2. Open a PR, merge it, and run the full release (`npm run release`), since it includes a CMS migration.
3. Ask Google to index the page: resubmit the sitemap, or use **Request indexing** in Search Console.

## Change the wording

All page, SEO, Spanish and ticker text comes from `src/lib/opening-offer-copy.mjs`. Edit it
there for future pages. Pages that already exist show the new English straight away, but
their Spanish copy in `page-i18n.json` must be updated too, or the build will fail on the
missing translations.

The fine print has no end date or session limits. If an offer has them, edit that location's
disclosure or ask for a `--terms` option.
