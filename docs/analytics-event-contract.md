# Analytics event contract (browser + future `/api/events`)

Normalized events use a small shared schema so GTM `dataLayer` pushes and a future server-side `POST /api/events` endpoint can share dedupe and validation rules.

## Envelope (required)

| Field | Type | Notes |
|-------|------|--------|
| `event_id` | string | UUID v4 when available; stable for the single user action. |
| `event_name` | string | Uppercase name from `src/data/site/analytics-labels.json` `eventNames` values. |
| `timestamp` | string | ISO-8601 UTC. |
| `page_path` | string | Pathname only (no query/hash), site-relative path for stable reporting dimensions. |

## Optional context

| Field | Type | Notes |
|-------|------|--------|
| `parameters` | object | Keys must map to `parameters` in `analytics-labels.json` (GTM-friendly aliases). |
| `consent_snapshot` | object | Subset of Consent Mode states the client knew at enqueue time (non-PII). |
| `consent_profile` | string | Route-derived profile (`eu_strict`, `us_open`, `global_strict`) for policy/debug context. |
| `location_slug` / `region` / `location_name` | string | Non-PII location routing context. `js/analytics.js` enriches events from explicit params, destination URLs, page location, selected site location, or form location where available. |
| `form_name` / `form_subject` | string | Non-PII form context. `form_subject` must be a controlled option id, not free text. |
| `provider` | string | Non-PII integration/source id such as `pipedrive` or `jotform` for group-form thank-you pages. |
| `partner_name` / `content_id` / `link_surface` | string | Controlled press-coverage context. `partner_name` is the publisher, `content_id` is the article slug, and `link_surface` identifies the thumbnail or button. |
| `utm_*` / click IDs | string | Campaign attribution context (for example `utm_source`, `utm_campaign`, `gclid`, `fbclid`, `msclkid`) captured from landing URL and persisted in local storage. |

## Forbidden (PII and free text)

Do **not** send:

- Visitor **email**, **name**, **phone**, **address**, raw **message** / **comment** body, or other direct identifiers.
- Full free-text **subject** lines from contact forms.

Use **counts**, **option ids** (e.g. `form_subject: "groups"`), **slugs**, and **paths** only.

## Alignment

Runtime labels and GTM event names are defined in `src/data/site/analytics-labels.json`. `js/analytics.js` embeds the same object as `TM_ANALYTICS_LABELS_EMBED`; `npm run check:analytics` fails on drift or banned substrings.

GTM location routing should use `parameters.LOCATION_SLUG` first. If a normalized event cannot provide a location slug, location-specific GA4/Meta routing is expected to skip that event instead of guessing.

Legacy offsite Pipedrive group forms redirect to `/group-form-thank-you/{location_slug}/{form_subject}`. Those pages emit `GROUP_FORM_SUBMIT_SUCCESS` once per session/form/location with `provider: "pipedrive"`, `form_name: "pipedrive_group"`, location context, and the controlled form subject id.

The active on-site Jotform group forms are hosted from compatible source fields at `/groups/inquire/{location_slug}/{form_subject}`. Form `261936424348059` serves Manassas, Mount Prospect, and Orland Park; Houston uses franchise form `262186150244149`; Philadelphia uses franchise form `262217710699160`. Active Jotform accounts should redirect successful submissions to `/group-form-thank-you/jotform?location={location}&source={typeA}` using their `location` and `typeA` replace tags. The thank-you runtime validates that the non-PII source URL matches an allowed inquiry route, then emits the same `GROUP_FORM_SUBMIT_SUCCESS` event with `provider: "jotform"` and `form_name: "jotform_group"`. The controlled form subjects are `default`, `birthdays`, `corporate`, `field-trips`, `bachelor-ette`, `private-events`, `holidays`, `team-building`, `youth-groups`, `family-gatherings`, `date-night` and `bus-tours`; a source URL with any other subject emits nothing.

When a group inquiry location configures the optional Group Specialist phone link, it uses the existing `PHONE_CLICK` event with `cta_id: "group_form_phone"`. Manassas, Mount Prospect, and Orland Park currently provide that link; Houston and Philadelphia do not. GA4's normal page view plus `GROUP_FORM_SUBMIT_SUCCESS` and the optional phone CTA provide the visit-to-submit and visit-to-call comparison without sending a telephone number or visitor details to the data layer.

External links on `/press/in-the-news` emit `PRESS_COVERAGE_CLICK` with `partner_name`, `content_id`, `link_surface`, and a query-free `link_path`. The thumbnail and button use distinct surface values so partner reports can distinguish the two placements without collecting visitor identity.

Separately, the head bootstrap pushes a one-time `dataLayer` config event (`tm_tagging_config`) with non-PII routing metadata for web+server GTM orchestration (`tagging_mode`, server URL/path, web container ID, `consent_profile`). This is operator config context, not a conversion event.

Campaign attribution persistence uses a bounded first-party cache (30-day TTL) and replaces attribution atomically on new paid landings to avoid mixed campaign keys.
