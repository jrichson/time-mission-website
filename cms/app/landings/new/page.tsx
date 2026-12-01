import Link from 'next/link';
import { redirect } from 'next/navigation';

import {
  CTA_SURFACE_OPTIONS,
  defaultLandingCtaLabel,
  LANDING_CAMPAIGN_PRESETS,
  LANDING_TEMPLATE_OPTIONS,
  landingCampaignPreset,
  landingCtaSurface,
  landingLaunchState,
  landingSourceChannel,
  landingTemplate,
  SOURCE_CHANNEL_OPTIONS,
  slugifyLandingPath,
  truncateLandingText,
  validHttpsUrl,
} from '../../../lib/landing-contract.js';
import {
  DEFAULT_LANDING_HERO_IMAGE,
  publicAssetPathIsValid,
  PUBLIC_ASSET_PATH_MAX_LENGTH,
} from '../../../lib/media-library.js';
import { CmsTopbar, PageIntro } from '../../../components/CmsChrome';
import { requireCmsUser } from '../../../lib/cms-auth';
import styles from './page.module.css';

export const dynamic = 'force-dynamic';

type LandingTemplate = 'paid_social_campaign' | 'local_venue_city' | 'group_event';
type SourceChannel = 'paid_ad' | 'organic_social' | 'email' | 'local_search' | 'partner' | 'internal' | 'other';
type LaunchState = 'open' | 'coming_soon';
type CtaSurface = 'book_panel' | 'missions' | 'groups' | 'contact' | 'gift_cards' | 'external';
type CampaignPresetDefaults = {
  audience: string;
  ctaSurface: CtaSurface;
  eventType: string;
  groupSize: string;
  headline: string;
  launchState: LaunchState;
  locationOrCity: string;
  offerType: string;
  ogImage: string;
  primaryCtaLabel: string;
  proofPoints: string[];
  slug: string;
  sourceChannel: SourceChannel;
  sourceName: string;
  sourcePromise: string;
  subheadline: string;
  successMetric: string;
  title: string;
  visitorIntent: string;
};
type CampaignPreset = {
  id: string;
  template: LandingTemplate;
  label: string;
  meta: string;
  intent: string;
  defaults: CampaignPresetDefaults;
};

type PageProps = {
  searchParams: Promise<{
    error?: string;
    preset?: string;
    template?: string;
  }>;
};

const URL_MAX_LENGTH = 2048;

const templateOptions = LANDING_TEMPLATE_OPTIONS as Array<{
  value: LandingTemplate;
  label: string;
  help: string;
  bestFor: string;
  creates: string[];
}>;
const sourceChannelOptions = SOURCE_CHANNEL_OPTIONS as Array<{ value: SourceChannel; label: string }>;
const ctaSurfaceOptions = CTA_SURFACE_OPTIONS as Array<{ value: CtaSurface; label: string }>;
const campaignPresets = LANDING_CAMPAIGN_PRESETS as unknown as CampaignPreset[];
const fallbackProofPoints = [
  '25+ interactive mission rooms',
  'Team-based scoring and competition',
  'Flexible session lengths',
];

function formString(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === 'string' ? value.trim() : '';
}

function firstText(...values: Array<string | undefined>): string {
  for (const value of values) {
    const text = typeof value === 'string' ? value.trim() : '';
    if (text) return text;
  }

  return '';
}

function proofPointsFromForm(formData: FormData, defaults: Partial<CampaignPresetDefaults>): string[] {
  const submitted = ['proofPoint1', 'proofPoint2', 'proofPoint3']
    .map((key) => formString(formData, key))
    .filter(Boolean);
  const presetProof = Array.isArray(defaults.proofPoints) ? defaults.proofPoints : [];

  return [...submitted, ...presetProof, ...fallbackProofPoints]
    .map((text) => String(text).trim())
    .filter(Boolean)
    .slice(0, 3);
}

function wizardUrl(template: LandingTemplate, error: string, preset: string): string {
  const params = new URLSearchParams({ error, template });
  if (preset) params.set('preset', preset);
  return `/landings/new?${params.toString()}`;
}

async function createLandingDraft(formData: FormData) {
  'use server';

  const preset = formString(formData, 'preset');
  const selectedPreset = landingCampaignPreset(preset) as CampaignPreset | null;
  const defaults = (selectedPreset?.defaults || {}) as Partial<CampaignPresetDefaults>;
  const template = landingTemplate(formString(formData, 'template') || selectedPreset?.template || '') as LandingTemplate;
  const state = landingLaunchState(formString(formData, 'launchState') || defaults.launchState || 'open') as LaunchState;
  const title = firstText(formString(formData, 'title'), defaults.title);
  const slug = slugifyLandingPath(formString(formData, 'slug') || title);
  const headline = firstText(formString(formData, 'headline'), defaults.headline);
  const subheadline = firstText(formString(formData, 'subheadline'), defaults.subheadline);
  const sourceName = firstText(formString(formData, 'sourceName'), defaults.sourceName, title);
  const sourcePromise = firstText(formString(formData, 'sourcePromise'), defaults.sourcePromise, subheadline, headline);
  const visitorIntent = firstText(
    formString(formData, 'visitorIntent'),
    defaults.visitorIntent,
    'They want to know if this Time Mission page is right for them.',
  );
  const successMetric = firstText(formString(formData, 'successMetric'), defaults.successMetric, 'Bookings or inquiries');
  const sourceUrl = formString(formData, 'sourceUrl');
  const proofPoints = proofPointsFromForm(formData, defaults);
  const imagePath = firstText(formString(formData, 'ogImage'), defaults.ogImage, DEFAULT_LANDING_HERO_IMAGE);

  if (!title || !slug || !headline || !subheadline) {
    redirect(wizardUrl(template, 'missing-required-fields', preset));
  }
  if (!publicAssetPathIsValid(imagePath)) {
    redirect(wizardUrl(template, 'invalid-image-path', preset));
  }
  if (!validHttpsUrl(sourceUrl)) {
    redirect(wizardUrl(template, 'invalid-source-url', preset));
  }

  const { payload, user } = await requireCmsUser('/landings/new');
  const existing = await payload
    .find({
      collection: 'landings',
      depth: 0,
      limit: 1,
      overrideAccess: false,
      user,
      where: {
        slug: { equals: slug },
      },
    })
    .catch((error: unknown) => {
      console.error('[landings] draft slug lookup failed', error);
      redirect(wizardUrl(template, 'lookup-failed', preset));
    });

  if (existing.totalDocs > 0) {
    redirect(wizardUrl(template, 'slug-exists', preset));
  }

  const selectedCtaSurface = landingCtaSurface(
    formString(formData, 'ctaSurface') || defaults.ctaSurface || '',
    template,
    state,
  ) as CtaSurface;
  const primaryCtaLabel = firstText(
    formString(formData, 'primaryCtaLabel'),
    defaults.primaryCtaLabel,
    defaultLandingCtaLabel(template, state),
  );
  const metaTitle = truncateLandingText(`${headline} | Time Mission`, 90);
  const metaDescription = truncateLandingText(subheadline || sourcePromise, 220);
  const sourceChannel = landingSourceChannel(formString(formData, 'sourceChannel') || defaults.sourceChannel || '') as SourceChannel;
  const audience = firstText(formString(formData, 'audience'), defaults.audience, 'Time Mission visitors');
  const eventType = firstText(formString(formData, 'eventType'), defaults.eventType);
  const groupSize = firstText(formString(formData, 'groupSize'), defaults.groupSize);
  const locationOrCity = firstText(formString(formData, 'locationOrCity'), defaults.locationOrCity);
  const offerType = firstText(formString(formData, 'offerType'), defaults.offerType, sourceName);
  const created = await payload
    .create({
      collection: 'landings',
      data: {
        brief: {
          sourceChannel,
          sourceName,
          sourcePromise,
          sourceUrl,
          successMetric,
          visitorIntent,
        },
        content: {
          bullets: proofPoints.map((text) => ({ text })),
          ctaSurface: selectedCtaSurface,
          primaryCtaLabel,
          subheadline,
          headline,
        },
        groupEvent: {
          groupSize,
          logisticsNote: template === 'group_event' ? proofPoints[2] : '',
          plannerReassurance: template === 'group_event' ? visitorIntent : '',
        },
        includeInSitemap: true,
        localVenue: {
          cityProof: template === 'local_venue_city' ? proofPoints[0] : '',
          openingNote: state === 'coming_soon' ? subheadline : '',
          venueConfidence: template === 'local_venue_city' ? proofPoints[1] : '',
        },
        paidSocial: {
          frictionReducer: template === 'paid_social_campaign' ? visitorIntent : '',
          sourcePromise: template === 'paid_social_campaign' ? sourcePromise : '',
        },
        published: false,
        seo: {
          metaDescription,
          metaTitle,
          ogImage: imagePath,
          robots: 'index,follow',
        },
        slug,
        strategy: {
          audience,
          campaignGoal: successMetric,
          eventType,
          launchState: state,
          locationOrCity,
          offerType,
          proofAngle: proofPoints[0],
          ctaIntent: primaryCtaLabel,
        },
        template,
        title,
      },
      overrideAccess: false,
      user,
    })
    .catch((error: unknown) => {
      console.error('[landings] draft create failed', error);
      redirect(wizardUrl(template, 'create-failed', preset));
    });

  redirect(`/preview/landings/${created.id}?status=draft-created`);
}

function errorCopy(error: string | undefined): string | null {
  if (!error) return null;
  const messages: Record<string, string> = {
    'create-failed': 'The CMS could not create the draft. Check the fields and try again.',
    'invalid-image-path': 'Use an image path that starts with /assets/ and has no spaces.',
    'invalid-source-url': 'The ad or post link must start with https://, or leave it empty.',
    'lookup-failed': 'The CMS could not check that page address. Try again.',
    'missing-required-fields': 'Add the page name, page address, headline, and subheadline.',
    'slug-exists': 'Another page already uses that address. Choose a different one.',
  };
  return messages[error] || 'The draft could not be created. Check the required fields and try again.';
}

export const metadata = {
  title: 'New landing page - Time Mission CMS',
  robots: {
    follow: false,
    index: false,
  },
};

export default async function NewLandingPage({ searchParams }: PageProps) {
  const { user } = await requireCmsUser('/landings/new');
  const params = await searchParams;
  const selectedPreset = landingCampaignPreset(params.preset || '') as CampaignPreset | null;
  const defaults = (selectedPreset?.defaults || {}) as Partial<CampaignPresetDefaults>;
  const selectedTemplate = landingTemplate(selectedPreset?.template || params.template || '') as LandingTemplate;
  const error = errorCopy(params.error);

  return (
    <main className={styles.shell}>
      <CmsTopbar crumbs={[{ href: '/landings', label: 'Landing pages' }, { label: 'New page' }]} user={user} />

      <PageIntro title="New landing page">
        Pick a starting template, change the words, and save. You&apos;ll see a preview before anything goes live.
      </PageIntro>

      {error ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}

      <form action={createLandingDraft} className={styles.form}>
        <section className={styles.panel} aria-labelledby="starter-title">
          <div className={styles.panelIntro}>
            <span>Step 1</span>
            <h2 id="starter-title">Pick a starting template</h2>
            <p>Each one fills in suggested words, a button and an image. You can change all of it below.</p>
          </div>
          <div className={styles.presetGrid}>
            {campaignPresets.map((preset) => (
              <Link
                className={`${styles.presetCard} ${selectedPreset?.id === preset.id ? styles.presetCardActive : ''}`}
                aria-current={selectedPreset?.id === preset.id ? 'true' : undefined}
                href={`/landings/new?preset=${preset.id}`}
                key={preset.id}
              >
                <strong>{preset.label}</strong>
                <p>{preset.intent}</p>
              </Link>
            ))}
          </div>
        </section>

        <input name="preset" type="hidden" value={selectedPreset?.id || ''} />

        <section className={styles.panel} aria-labelledby="draft-title">
          <div className={styles.panelIntro}>
            <span>Step 2</span>
            <h2 id="draft-title">Write the page</h2>
            <p>Four fields are required. Everything else is filled in from the template.</p>
          </div>
          <div className={styles.fieldGrid}>
            <label>
              Page name (only you see this)
              <input
                defaultValue={defaults.title || ''}
                dir="auto"
                maxLength={120}
                name="title"
                placeholder="Summer Adventures at Time Mission"
                required
              />
            </label>
            <label>
              Page address
              <input
                defaultValue={defaults.slug || ''}
                dir="ltr"
                maxLength={80}
                name="slug"
                pattern="[a-z0-9]+(?:-[a-z0-9]+)*"
                placeholder="summer-adventures"
                required
              />
              <span className={styles.fieldHelp}>Lowercase words joined by hyphens. The page will live at /c/your-address.</span>
            </label>
            <label className={styles.wide}>
              Headline
              <input
                defaultValue={defaults.headline || ''}
                dir="auto"
                maxLength={160}
                name="headline"
                placeholder="Summer Adventures Built for Active Groups"
                required
              />
            </label>
            <label className={styles.wide}>
              Subheadline
              <textarea
                defaultValue={defaults.subheadline || ''}
                dir="auto"
                maxLength={360}
                name="subheadline"
                placeholder="Explain the offer, occasion, or local reason to act in one or two sentences."
                required
              />
            </label>
            <label>
              Button text
              <input
                defaultValue={defaults.primaryCtaLabel || ''}
                dir="auto"
                maxLength={80}
                name="primaryCtaLabel"
                placeholder="Book Now"
              />
            </label>
          </div>

          <details className={styles.advancedDetails}>
            <summary>
              <strong>More details (optional): page layout, reasons to book, button and image</strong>
            </summary>
            <div className={styles.advancedDetailsBody}>
              <fieldset className={styles.templateFieldset}>
                <legend>Page layout</legend>
                <div className={styles.optionGrid}>
                  {templateOptions.map((option) => (
                    <label className={styles.choice} key={option.value}>
                      <input
                        defaultChecked={option.value === selectedTemplate}
                        name="template"
                        type="radio"
                        value={option.value}
                      />
                      <strong>{option.label}</strong>
                      <span>{option.help}</span>
                      <em>{option.bestFor}</em>
                      <span className={styles.previewLabel}>Sections on the page</span>
                      <ul>
                        {option.creates.map((section) => (
                          <li key={section}>{section}</li>
                        ))}
                      </ul>
                    </label>
                  ))}
                </div>
              </fieldset>

              <div className={styles.advancedFields}>
                <label>
                  Where visitors come from
                  <select name="sourceChannel" defaultValue={defaults.sourceChannel || 'paid_ad'}>
                    {sourceChannelOptions.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Campaign name
                  <input
                    defaultValue={defaults.sourceName || ''}
                    dir="auto"
                    maxLength={120}
                    name="sourceName"
                    placeholder="Meta summer campaign"
                  />
                  <span className={styles.fieldHelp}>The campaign, channel, request, or audience this page came from.</span>
                </label>
                <label className={styles.wide}>
                  Link to the ad or post
                  <input
                    autoComplete="url"
                    dir="ltr"
                    maxLength={URL_MAX_LENGTH}
                    name="sourceUrl"
                    pattern="https://.*"
                    placeholder="https://..."
                    type="url"
                  />
                  <span className={styles.fieldHelp}>Optional. A web address starting with https://.</span>
                </label>
                <label className={styles.wide}>
                  What the ad or post promised
                  <textarea
                    defaultValue={defaults.sourcePromise || ''}
                    dir="auto"
                    maxLength={280}
                    name="sourcePromise"
                    placeholder="What did the ad, post, email, search query, or request promise?"
                  />
                  <span className={styles.fieldHelp}>Keep this close to what the visitor already saw or asked for.</span>
                </label>
                <label className={styles.wide}>
                  What visitors want to do
                  <textarea
                    defaultValue={defaults.visitorIntent || ''}
                    dir="auto"
                    maxLength={240}
                    name="visitorIntent"
                    placeholder="What is this visitor trying to decide or accomplish?"
                  />
                  <span className={styles.fieldHelp}>Used to check the page in preview.</span>
                </label>
                <label>
                  How you&apos;ll measure success
                  <input
                    defaultValue={defaults.successMetric || ''}
                    dir="auto"
                    maxLength={120}
                    name="successMetric"
                    placeholder="Bookings, inquiries, waitlist submissions"
                  />
                </label>
                <label>
                  Audience
                  <input
                    defaultValue={defaults.audience || ''}
                    dir="auto"
                    maxLength={120}
                    name="audience"
                    placeholder="Parents, event planners, local friend groups"
                  />
                </label>
                <label>
                  Reason to book 1
                  <input
                    defaultValue={defaults.proofPoints?.[0] || ''}
                    dir="auto"
                    maxLength={200}
                    name="proofPoint1"
                    placeholder="25+ interactive mission rooms"
                  />
                </label>
                <label>
                  Reason to book 2
                  <input
                    defaultValue={defaults.proofPoints?.[1] || ''}
                    dir="auto"
                    maxLength={200}
                    name="proofPoint2"
                    placeholder="Teams of 2-5 compete together"
                  />
                </label>
                <label>
                  Reason to book 3
                  <input
                    defaultValue={defaults.proofPoints?.[2] || ''}
                    dir="auto"
                    maxLength={200}
                    name="proofPoint3"
                    placeholder="60, 90, and 120 minute sessions"
                  />
                </label>
                <label>
                  Button opens
                  <select name="ctaSurface" defaultValue={defaults.ctaSurface || ''}>
                    <option value="">Recommended for this template</option>
                    {ctaSurfaceOptions.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                  <span className={styles.fieldHelp}>Leave this unless the button should go somewhere specific.</span>
                </label>
                <label>
                  Venue status
                  <select name="launchState" defaultValue={defaults.launchState || 'open'}>
                    <option value="open">Open for booking</option>
                    <option value="coming_soon">Coming soon</option>
                  </select>
                  <span className={styles.fieldHelp}>Coming soon pages ask for sign-ups instead of bookings.</span>
                </label>
                <label>
                  Location or city
                  <input
                    defaultValue={defaults.locationOrCity || ''}
                    dir="auto"
                    maxLength={120}
                    name="locationOrCity"
                    placeholder="Philadelphia, Houston, Dallas"
                  />
                </label>
                <label>
                  Event type
                  <input
                    defaultValue={defaults.eventType || ''}
                    dir="auto"
                    maxLength={120}
                    name="eventType"
                    placeholder="Birthday, corporate outing, school trip"
                  />
                </label>
                <label>
                  Offer type
                  <input
                    defaultValue={defaults.offerType || ''}
                    dir="auto"
                    maxLength={120}
                    name="offerType"
                    placeholder="Summer outing, grand opening, team building"
                  />
                </label>
                <label>
                  Group size
                  <input
                    defaultValue={defaults.groupSize || ''}
                    dir="auto"
                    maxLength={120}
                    name="groupSize"
                    placeholder="Small crews, school groups, full-venue buyouts"
                  />
                </label>
                <label className={styles.wide}>
                  Main image
                  <input
                    dir="ltr"
                    maxLength={PUBLIC_ASSET_PATH_MAX_LENGTH}
                    name="ogImage"
                    defaultValue={defaults.ogImage || DEFAULT_LANDING_HERO_IMAGE}
                    pattern="/assets/.*"
                  />
                  <span className={styles.fieldHelp}>A website image path, for example /assets/photos/example.webp.</span>
                </label>
              </div>
            </div>
          </details>
        </section>

        <footer className={styles.footer}>
          <p>This saves a draft and opens its preview. Nothing goes live until it&apos;s approved and deployed.</p>
          <button type="submit">Create draft and preview</button>
        </footer>
      </form>
    </main>
  );
}
