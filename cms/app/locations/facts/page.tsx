import { Fragment } from 'react';
import { redirect } from 'next/navigation';

import { CmsTopbar, PageIntro } from '../../../components/CmsChrome';
import { requireCmsUser, requireVenueArea } from '../../../lib/cms-auth';
import { CharCounters } from '../../../components/CharCounters';
import {
  FACT_LANGUAGES,
  LANDMARK_MAX_LENGTH,
  LOCAL_FACTS_COLLECTION,
  MAX_NEARBY_TOWNS,
  TEXT_FACTS,
  factLanguagesFor,
  factMaxLength,
} from '../../../lib/local-facts.js';
import { factKey, factsChanged, factsDataFromForm } from '../../../lib/local-facts-form';
import { LOCATION_DETAIL_OPTIONS } from '../../../lib/location-details-options.js';
import { fieldElementId, firstPayloadError, rowErrorFromParams, rowErrorQuery, type RowError } from '../../../lib/row-errors';
import { isOwner } from '../../../collections/Users.js';
import { SITE_SETTINGS_SLUG, localFactsShown } from '../../../lib/site-settings.js';
import { isVenueManager } from '../../../lib/venue-scope.js';
import styles from './page.module.css';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Local facts - Time Mission CMS',
};

type PageProps = {
  searchParams: Promise<{ count?: string; field?: string; message?: string; row?: string; status?: string }>;
};

type FactGroup = { es?: string | null; fr?: string | null; nl?: string | null; text?: string | null };
type FactsDoc = {
  id: number | string;
  landmark?: string | null;
  landmarkIsInside?: boolean | null;
  locationSlug: string;
  nearbyTowns?: Array<{ name?: string | null }> | null;
  needsReview?: boolean | null;
  published?: boolean | null;
} & Partial<Record<(typeof TEXT_FACTS)[number]['name'], FactGroup | null>>;

const venueSlugs = new Set(LOCATION_DETAIL_OPTIONS.map((option) => option.value));
const NEW_PREFIX = 'new-';

function venueName(slug: string): string {
  return LOCATION_DETAIL_OPTIONS.find((option) => option.value === slug)?.label.replace('Time Mission ', '') || slug;
}

async function saveLocalFacts(formData: FormData) {
  'use server';

  const { payload, user } = await requireCmsUser('/locations/facts');
  requireVenueArea(user, 'localFacts');
  const canApprove = !isVenueManager(user);
  const ids = formData.getAll('factsId').map((entry) => String(entry).trim()).filter(Boolean);

  type Planned = { data: Record<string, unknown>; id: string; kind: 'create' | 'update' };
  const planned: Planned[] = [];

  // 1. Check every venue first. One problem stops the save before anything changes.
  for (const id of ids) {
    const isNew = id.startsWith(NEW_PREFIX);
    const stored = isNew
      ? null
      : ((await payload
          .findByID({ collection: LOCAL_FACTS_COLLECTION as never, depth: 0, id, overrideAccess: false, user })
          .catch(() => null)) as FactsDoc | null);
    const slug = isNew ? id.slice(NEW_PREFIX.length) : stored?.locationSlug;
    if (!slug || !venueSlugs.has(slug)) continue;

    const result = factsDataFromForm(formData, id, slug, { canApprove });
    if (!result.ok) redirect(`/locations/facts?${rowErrorQuery({ field: result.field, message: result.message, row: id })}`);
    if (isNew) {
      const hasContent = Object.entries(result.data).some(([field, entry]) =>
        field === 'nearbyTowns' ? (entry as unknown[]).length > 0 : field === 'landmark' ? Boolean(entry) : typeof entry === 'object' && Boolean((entry as FactGroup)?.text),
      );
      if (hasContent) planned.push({ data: { ...result.data, locationSlug: slug }, id, kind: 'create' });
    } else if (stored && factsChanged(stored, result.data)) {
      planned.push({ data: result.data, id, kind: 'update' });
    }
  }

  if (!planned.length) redirect('/locations/facts?status=saved&count=0');

  // 2. Save everything together, or nothing.
  const transactionID = await payload.db.beginTransaction().catch((error: unknown) => {
    console.error('[local-facts] transaction failed to start', error);
    return null;
  });
  if (!transactionID) redirect('/locations/facts?status=save-failed');
  const req = { payload, transactionID, user } as never;

  let failure: RowError | null = null;
  for (const save of planned) {
    try {
      if (save.kind === 'create') {
        await payload.create({ collection: LOCAL_FACTS_COLLECTION as never, data: save.data as never, overrideAccess: false, req, user });
      } else {
        await payload.update({ collection: LOCAL_FACTS_COLLECTION as never, data: save.data as never, id: save.id, overrideAccess: false, req, user });
      }
    } catch (error) {
      console.error('[local-facts] save refused', error);
      const reported = firstPayloadError(error);
      failure = {
        field: reported?.path || '',
        message: reported?.message || 'These facts could not be saved. Check them and try again.',
        row: save.id,
      };
      break;
    }
  }

  if (failure) {
    await payload.db.rollbackTransaction(transactionID);
    redirect(`/locations/facts?${rowErrorQuery(failure)}`);
  }
  await payload.db.commitTransaction(transactionID);
  redirect(`/locations/facts?status=saved&count=${planned.length}`);
}

async function canChangeSwitch(payload: unknown, user: { role?: string | null } | null | undefined): Promise<boolean> {
  if (user?.role === 'admin') return true;
  return isOwner({ req: { payload, user } } as never);
}

async function setLocalFactsShown(formData: FormData) {
  'use server';

  const { payload, user } = await requireCmsUser('/locations/facts');
  if (!(await canChangeSwitch(payload, user))) redirect('/locations/facts?status=switch-forbidden');
  const show = formData.get('showLocalFacts') === 'on';
  try {
    await payload.updateGlobal({
      data: { showLocalFacts: show } as never,
      overrideAccess: false,
      slug: SITE_SETTINGS_SLUG as never,
      user,
    });
  } catch (error) {
    console.error('[local-facts] switch save failed', error);
    redirect('/locations/facts?status=switch-failed');
  }
  redirect(`/locations/facts?status=${show ? 'switch-on' : 'switch-off'}`);
}

function statusMessage(status?: string, count?: string): { text: string; tone: 'error' | 'success' } | null {
  if (status === 'switch-on') return { text: 'Local facts will show on the website from the next deploy or release.', tone: 'success' };
  if (status === 'switch-off') return { text: 'Local facts will be hidden on the website from the next deploy or release.', tone: 'success' };
  if (status === 'switch-forbidden') return { text: 'Only an admin can turn local facts on or off.', tone: 'error' };
  if (status === 'switch-failed') return { text: 'The CMS could not save the switch. Try again in a minute.', tone: 'error' };
  if (status === 'saved') {
    const saved = Number(count) || 0;
    return {
      text: saved ? `${saved} ${saved === 1 ? 'venue' : 'venues'} saved.` : 'Nothing had changed, so nothing was saved.',
      tone: 'success',
    };
  }
  if (status === 'save-failed') return { text: 'The CMS could not save. Try again in a minute.', tone: 'error' };
  return null;
}

// The text facts plus the landmark and the nearby towns.
const FILLABLE_COUNT = TEXT_FACTS.length + 2;

function filledCount(doc: FactsDoc | null): number {
  if (!doc) return 0;
  const texts = TEXT_FACTS.filter((fact) => doc[fact.name]?.text?.trim()).length;
  return texts + (doc.landmark?.trim() ? 1 : 0) + ((doc.nearbyTowns?.length ?? 0) > 0 ? 1 : 0);
}

function FieldError({ error, field, id }: { error: RowError | null; field: string; id: string }) {
  if (!error || error.row !== id || error.field !== field) return null;
  return (
    <p className={styles.fieldError} id={`${fieldElementId('facts', id, field)}-error`}>
      {error.message}
    </p>
  );
}

function invalidProps(error: RowError | null, id: string, field: string) {
  const invalid = Boolean(error && error.row === id && error.field === field);
  return {
    'aria-describedby': invalid ? `${fieldElementId('facts', id, field)}-error` : undefined,
    'aria-invalid': invalid || undefined,
    id: fieldElementId('facts', id, field),
  };
}

function VenueFacts({
  canApprove,
  doc,
  error,
  id,
  slug,
}: {
  canApprove: boolean;
  doc: FactsDoc | null;
  error: RowError | null;
  id: string;
  slug: string;
}) {
  const languages = FACT_LANGUAGES.filter((language) => factLanguagesFor(slug).includes(language.code));
  const invalid = error?.row === id;
  const filled = filledCount(doc);
  const towns = (doc?.nearbyTowns ?? []).map((row) => row?.name).filter(Boolean).join('\n');

  return (
    <details className={`${styles.row} ${invalid ? styles.rowInvalid : ''}`} open={invalid}>
      <summary className={styles.summary}>
        <span className={styles.summaryText}>
          <strong>{venueName(slug)}</strong>
          <span>{doc?.where?.text || doc?.landmark || 'No facts yet'}</span>
        </span>
        <span className={styles.summaryMeta}>{filled ? `${filled} of ${FILLABLE_COUNT} filled in` : 'Empty'}</span>
        {doc?.needsReview ? (
          <span className={styles.badgeWaiting}>Waiting for review</span>
        ) : (
          <span className={doc?.published === false ? styles.badgeOff : styles.badgeOn}>
            {doc ? (doc.published === false ? 'Draft' : 'Approved') : 'Not added'}
          </span>
        )}
      </summary>

      <div className={styles.body}>
        <input name="factsId" type="hidden" value={id} />

        <div className={styles.landmark}>
          <label>
            <span>
              Landmark <small>A mall, complex or neighbourhood people know</small>
            </span>
            <input
              defaultValue={doc?.landmark || ''}
              maxLength={LANDMARK_MAX_LENGTH}
              name={factKey(id, 'landmark')}
              placeholder="e.g. Westfield Mall"
              {...invalidProps(error, id, 'landmark')}
            />
            <FieldError error={error} field="landmark" id={id} />
          </label>
          <label className={styles.check}>
            <input defaultChecked={doc?.landmarkIsInside === true} name={factKey(id, 'landmarkIsInside')} type="checkbox" />
            <span>The venue is inside this place</span>
          </label>
        </div>

        {TEXT_FACTS.map((fact) => {
          const group = doc?.[fact.name] ?? {};
          const missing = languages.filter((language) => group?.text && !group?.[language.code as 'es']).length;
          const firstGroupFact = TEXT_FACTS.find((candidate) => 'forGroups' in candidate)?.name === fact.name;
          return (
            <Fragment key={fact.name}>
            {firstGroupFact ? (
              <p className={styles.groupFactsIntro}>
                <strong>For the group pages.</strong> These answer the lines the national group pages leave as
                &ldquo;varies by location&rdquo;, on every group page where they fit.
              </p>
            ) : null}
            <fieldset className={styles.fact}>
              <legend>{fact.label}</legend>
              <label>
                <span className={styles.visuallyHidden}>{fact.label} in English</span>
                <textarea
                  defaultValue={group?.text || ''}
                  maxLength={factMaxLength(fact.name)}
                  name={factKey(id, `${fact.name}.text`)}
                  placeholder={`e.g. ${fact.example}`}
                  rows={2}
                  {...invalidProps(error, id, `${fact.name}.text`)}
                />
              </label>
              <FieldError error={error} field={`${fact.name}.text`} id={id} />
              <details
                className={styles.translations}
                open={Boolean(error && error.row === id && languages.some((language) => error.field === `${fact.name}.${language.code}`))}
              >
                <summary>
                  Translations{missing ? <span className={styles.missing}> · {missing} missing</span> : null}
                </summary>
                <div>
                  {languages.map((language) => (
                    <label key={language.code}>
                      <span>
                        {language.label} <small>Leave blank and Time Mission translates it before it goes live</small>
                      </span>
                      <textarea
                        defaultValue={group?.[language.code as 'es'] || ''}
                        lang={language.code}
                        maxLength={factMaxLength(fact.name, language.code)}
                        name={factKey(id, `${fact.name}.${language.code}`)}
                        rows={2}
                        {...invalidProps(error, id, `${fact.name}.${language.code}`)}
                      />
                      <FieldError error={error} field={`${fact.name}.${language.code}`} id={id} />
                    </label>
                  ))}
                </div>
              </details>
            </fieldset>
            </Fragment>
          );
        })}

        <label className={styles.towns}>
          <span>
            Nearby towns and areas <small>One per line, up to {MAX_NEARBY_TOWNS}. Used in search results, not shown as a list.</small>
          </span>
          <textarea
            data-line-limit={MAX_NEARBY_TOWNS}
            data-line-unit="towns"
            defaultValue={towns}
            name={factKey(id, 'nearbyTowns')}
            placeholder={'e.g. Springfield\nCounty name'}
            rows={4}
            {...invalidProps(error, id, 'nearbyTowns')}
          />
          <FieldError error={error} field="nearbyTowns" id={id} />
        </label>

        {canApprove ? (
          <label className={styles.publish}>
            <input defaultChecked={doc ? doc.published !== false : true} name={factKey(id, 'published')} type="checkbox" />
            <span>
              <strong>Approved</strong>
              <small>Goes live at the next deploy</small>
            </span>
          </label>
        ) : (
          <p className={styles.note}>
            Time Mission approves your changes before they go live. The current facts stay on the website until then.
          </p>
        )}
      </div>
    </details>
  );
}

export default async function LocalFactsPage({ searchParams }: PageProps) {
  const [{ payload, user }, query] = await Promise.all([requireCmsUser('/locations/facts'), searchParams]);
  requireVenueArea(user, 'localFacts');
  const venueOnly = isVenueManager(user);
  const canApprove = !venueOnly;
  const canCreate = user?.role === 'admin';
  const [shown, canSwitch] = await Promise.all([localFactsShown(payload), canChangeSwitch(payload, user)]);

  const result = await payload.find({
    collection: LOCAL_FACTS_COLLECTION as never,
    depth: 0,
    limit: 100,
    overrideAccess: false,
    user,
  });
  const docs = result.docs as unknown as FactsDoc[];
  const bySlug = new Map(docs.map((doc) => [doc.locationSlug, doc]));
  const venues = LOCATION_DETAIL_OPTIONS.map((option) => option.value).filter(
    (slug) => bySlug.has(slug) || (canCreate && !venueOnly),
  );
  const error = rowErrorFromParams(query);
  const notice = error ? null : statusMessage(query.status, query.count);
  const errorVenue = error
    ? venueName(error.row.startsWith(NEW_PREFIX) ? error.row.slice(NEW_PREFIX.length) : docs.find((doc) => String(doc.id) === error.row)?.locationSlug || '')
    : '';

  return (
    <main className={styles.shell}>
      <CmsTopbar crumbs={[{ label: 'Local facts' }]} user={user} />

      <PageIntro fact={{ label: 'Venues', value: venues.length }} title={venueOnly ? 'Your local facts' : 'Local facts'}>
        {venueOnly
          ? 'Short facts for visitors on your venue page: where it is, parking and getting there. Time Mission approves each change.'
          : 'Short facts for visitors on each venue page: where it is, parking, getting there, who comes and a local tip.'}
      </PageIntro>

      <section className={styles.workspace}>
        <section aria-labelledby="facts-switch-title" className={styles.switchPanel}>
          <div>
            <h2 id="facts-switch-title">{shown ? 'Local facts are shown on the website' : 'Local facts are hidden on the website'}</h2>
            <p>
              {shown
                ? 'Venue pages show the Visiting section and the parking and getting-here questions.'
                : 'Fill them in and approve them here first. Venue pages ignore them until an admin turns them on.'}{' '}
              Takes effect at the next deploy or release.
            </p>
          </div>
          {canSwitch ? (
            <form action={setLocalFactsShown} className={styles.switchForm}>
              <label>
                <input defaultChecked={shown} name="showLocalFacts" type="checkbox" />
                <span>Show local facts on the website</span>
              </label>
              <button type="submit">Save</button>
            </form>
          ) : null}
        </section>
        {error ? (
          <section className={styles.error} role="alert">
            <strong>Nothing was saved.</strong> {errorVenue ? `${errorVenue}: ` : ''}
            <a href={`#${fieldElementId('facts', error.row, error.field)}`}>{error.message}</a>
          </section>
        ) : null}
        {notice ? (
          <p className={notice.tone === 'error' ? styles.error : styles.success} role={notice.tone === 'error' ? 'alert' : 'status'}>
            {notice.text}
          </p>
        ) : null}

        {venues.length ? (
          <form action={saveLocalFacts} className={styles.form} noValidate>
            {venues.map((slug) => {
              const doc = bySlug.get(slug) ?? null;
              const id = doc ? String(doc.id) : `${NEW_PREFIX}${slug}`;
              return <VenueFacts canApprove={canApprove} doc={doc} error={error} id={id} key={slug} slug={slug} />;
            })}
            <footer className={styles.actions}>
              <span>
                {venueOnly
                  ? 'Time Mission approves changes before they go live.'
                  : shown
                    ? 'Shown on the venue page after the next deploy. Blank facts are left off.'
                    : 'Saved facts stay off the website until local facts are turned on.'}
              </span>
              <button type="submit">Save changes</button>
            </footer>
          </form>
        ) : (
          <p className={styles.note}>No venues are set up for local facts yet.</p>
        )}
      </section>
      <CharCounters />
    </main>
  );
}
