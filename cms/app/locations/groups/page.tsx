import { redirect } from 'next/navigation';

import { CmsTopbar, PageIntro } from '../../../components/CmsChrome';
import { requireCmsUser, requireVenueArea } from '../../../lib/cms-auth';
import {
  ANSWER_MAX_LENGTH,
  GROUP_PAGE_TYPES,
  INTRO_MAX_LENGTH,
  LOCAL_GROUP_PAGES_COLLECTION,
  MAX_GROUP_SIZE_LIMIT,
  MAX_POINTS,
  MAX_QUESTIONS,
  MIN_QUESTIONS_TO_GO_LIVE,
  PAGE_LANGUAGES,
  POINT_MAX_LENGTH,
  QUESTION_MAX_LENGTH,
  groupPageGaps,
  groupPagePath,
  normalizeLocalGroupPage,
  pageLanguagesFor,
} from '../../../lib/local-group-pages.js';
import {
  groupKey,
  groupPageChanged,
  groupPageDataFromForm,
  groupPageHasContent,
} from '../../../lib/local-group-pages-form';
import { LOCATION_DETAIL_OPTIONS } from '../../../lib/location-details-options.js';
import { fieldElementId, firstPayloadError, rowErrorFromParams, rowErrorQuery, type RowError } from '../../../lib/row-errors';
import { isVenueManager, managedVenues } from '../../../lib/venue-scope.js';
import { GROUP_PAGE_PHOTOS } from '../../../lib/group-page-photos.js';
import styles from '../facts/page.module.css';
import photoStyles from './page.module.css';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Group pages - Time Mission CMS',
};

type PageProps = {
  searchParams: Promise<{ count?: string; field?: string; message?: string; row?: string; status?: string }>;
};

type Box = { es?: string | null; fr?: string | null; nl?: string | null; text?: string | null };
type GroupPageDoc = {
  heroPhoto?: string | null;
  id: number | string;
  intro?: Box | null;
  locationSlug: string;
  maxGroupSize?: number | null;
  needsReview?: boolean | null;
  page: string;
  points?: Array<{ point?: Box | null }> | null;
  published?: boolean | null;
  questions?: Array<{ answer?: Box | null; question?: Box | null }> | null;
};

const venueSlugs = new Set(LOCATION_DETAIL_OPTIONS.map((option) => option.value));
const pageValues = new Set(GROUP_PAGE_TYPES.map((page) => page.value));
const NEW_PREFIX = 'new~';
const PATH = '/locations/groups';
const SITE_ORIGIN = process.env.PAYLOAD_PUBLIC_SITE_ORIGIN?.trim().replace(/\/+$/, '') || 'https://www.timemission.com';

/** The approved photos as choices, with "keep the usual photo" first. */
function PhotoPicker({ error, id, selected }: { error: RowError | null; id: string; selected: string }) {
  return (
    <fieldset className={photoStyles.photos}>
      <legend>Hero photo</legend>
      <p className={photoStyles.photoHint}>The large photo at the top of the page. Choose from the approved photos.</p>
      <div className={photoStyles.photoGrid}>
        <label className={photoStyles.photoOption}>
          <input defaultChecked={!selected} name={groupKey(id, 'heroPhoto')} type="radio" value="" />
          <span className={photoStyles.photoDefault}>Keep the usual photo</span>
          <span>Usual photo</span>
        </label>
        {GROUP_PAGE_PHOTOS.map((photo) => (
          <label className={photoStyles.photoOption} key={photo.value}>
            <input defaultChecked={selected === photo.value} name={groupKey(id, 'heroPhoto')} type="radio" value={photo.value} />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img alt={photo.alt} height={200} loading="lazy" src={`${SITE_ORIGIN}${photo.base}-480.webp`} width={300} />
            <span>{photo.label}</span>
          </label>
        ))}
      </div>
      <FieldError error={error} field="heroPhoto" id={id} />
    </fieldset>
  );
}

function venueName(slug: string): string {
  return LOCATION_DETAIL_OPTIONS.find((option) => option.value === slug)?.label.replace('Time Mission ', '') || slug;
}

function newId(slug: string, page: string): string {
  return `${NEW_PREFIX}${slug}~${page}`;
}

function parseNewId(id: string): { page: string; slug: string } | null {
  if (!id.startsWith(NEW_PREFIX)) return null;
  const [slug, page] = id.slice(NEW_PREFIX.length).split('~');
  return slug && page ? { page, slug } : null;
}

async function saveGroupPages(formData: FormData) {
  'use server';

  const { payload, user } = await requireCmsUser(PATH);
  requireVenueArea(user, 'groupPages');
  const canApprove = !isVenueManager(user);
  const allowed = isVenueManager(user) ? new Set(managedVenues(user)) : venueSlugs;
  const ids = formData.getAll('groupPageId').map((entry) => String(entry).trim()).filter(Boolean);

  type Planned = { data: Record<string, unknown>; id: string; kind: 'create' | 'update' };
  const planned: Planned[] = [];

  // 1. Check every page first. One problem stops the save before anything changes.
  for (const id of ids) {
    const fresh = parseNewId(id);
    const stored = fresh
      ? null
      : ((await payload
          .findByID({ collection: LOCAL_GROUP_PAGES_COLLECTION as never, depth: 0, id, overrideAccess: false, user })
          .catch(() => null)) as GroupPageDoc | null);
    const slug = fresh ? fresh.slug : stored?.locationSlug;
    const page = fresh ? fresh.page : stored?.page;
    if (!slug || !page || !allowed.has(slug) || !pageValues.has(page)) continue;

    const result = groupPageDataFromForm(formData, id, slug, { canApprove });
    if (!result.ok) redirect(`${PATH}?${rowErrorQuery({ field: result.field, message: result.message, row: id })}`);
    if (fresh) {
      if (groupPageHasContent(result.data)) {
        planned.push({ data: { ...result.data, locationSlug: slug, page }, id, kind: 'create' });
      }
    } else if (stored && groupPageChanged(stored as never, result.data, slug)) {
      planned.push({ data: result.data, id, kind: 'update' });
    }
  }

  if (!planned.length) redirect(`${PATH}?status=saved&count=0`);

  // 2. Save everything together, or nothing.
  const transactionID = await payload.db.beginTransaction().catch((error: unknown) => {
    console.error('[group-pages] transaction failed to start', error);
    return null;
  });
  if (!transactionID) redirect(`${PATH}?status=save-failed`);
  const req = { payload, transactionID, user } as never;

  let failure: RowError | null = null;
  for (const save of planned) {
    try {
      if (save.kind === 'create') {
        await payload.create({ collection: LOCAL_GROUP_PAGES_COLLECTION as never, data: save.data as never, overrideAccess: false, req, user });
      } else {
        await payload.update({ collection: LOCAL_GROUP_PAGES_COLLECTION as never, data: save.data as never, id: save.id, overrideAccess: false, req, user });
      }
    } catch (error) {
      console.error('[group-pages] save refused', error);
      const reported = firstPayloadError(error);
      failure = {
        field: reported?.path || '',
        message: reported?.message || 'This page could not be saved. Check it and try again.',
        row: save.id,
      };
      break;
    }
  }

  if (failure) {
    await payload.db.rollbackTransaction(transactionID);
    redirect(`${PATH}?${rowErrorQuery(failure)}`);
  }
  await payload.db.commitTransaction(transactionID);
  redirect(`${PATH}?status=saved&count=${planned.length}`);
}

function statusMessage(status?: string, count?: string): { text: string; tone: 'error' | 'success' } | null {
  if (status === 'saved') {
    const saved = Number(count) || 0;
    return {
      text: saved ? `${saved} ${saved === 1 ? 'page' : 'pages'} saved.` : 'Nothing had changed, so nothing was saved.',
      tone: 'success',
    };
  }
  if (status === 'save-failed') return { text: 'The CMS could not save. Try again in a minute.', tone: 'error' };
  return null;
}

function FieldError({ error, field, id }: { error: RowError | null; field: string; id: string }) {
  if (!error || error.row !== id || error.field !== field) return null;
  return (
    <p className={styles.fieldError} id={`${fieldElementId('gp', id, field)}-error`}>
      {error.message}
    </p>
  );
}

function invalidProps(error: RowError | null, id: string, field: string) {
  const invalid = Boolean(error && error.row === id && error.field === field);
  return {
    'aria-describedby': invalid ? `${fieldElementId('gp', id, field)}-error` : undefined,
    'aria-invalid': invalid || undefined,
    id: fieldElementId('gp', id, field),
  };
}

/** One text box with its translations folded underneath. */
function TextBox({
  box,
  error,
  example,
  field,
  id,
  label,
  languages,
  maxLength,
  multiline,
}: {
  box: Box | null | undefined;
  error: RowError | null;
  example?: string;
  field: string;
  id: string;
  label: string;
  languages: typeof PAGE_LANGUAGES;
  maxLength: number;
  multiline?: boolean;
}) {
  const missing = languages.filter((language) => box?.text && !box?.[language.code as 'es']).length;
  const Input = multiline ? 'textarea' : 'input';
  const sizeProps = multiline ? { rows: maxLength > 200 ? 3 : 2 } : {};
  return (
    <div className={styles.fact}>
      <label>
        <span>{label}</span>
        <Input
          defaultValue={box?.text || ''}
          maxLength={maxLength}
          name={groupKey(id, `${field}.text`)}
          placeholder={example ? `e.g. ${example}` : undefined}
          {...sizeProps}
          {...invalidProps(error, id, `${field}.text`)}
        />
      </label>
      <FieldError error={error} field={`${field}.text`} id={id} />
      {languages.length ? (
        <details
          className={styles.translations}
          open={Boolean(error && error.row === id && languages.some((language) => error.field === `${field}.${language.code}`))}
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
                <Input
                  defaultValue={box?.[language.code as 'es'] || ''}
                  lang={language.code}
                  maxLength={maxLength}
                  name={groupKey(id, `${field}.${language.code}`)}
                  {...sizeProps}
                  {...invalidProps(error, id, `${field}.${language.code}`)}
                />
                <FieldError error={error} field={`${field}.${language.code}`} id={id} />
              </label>
            ))}
          </div>
        </details>
      ) : null}
    </div>
  );
}

function statusBadge(doc: GroupPageDoc | null) {
  if (!doc) return <span className={styles.badgeOff}>Not started</span>;
  if (doc.needsReview) return <span className={styles.badgeWaiting}>Waiting for review</span>;
  const gaps = groupPageGaps(normalizeLocalGroupPage(doc));
  if (doc.published && !gaps.length) return <span className={styles.badgeOn}>Local page</span>;
  if (doc.published) return <span className={styles.badgeOff}>Approved, not complete</span>;
  return <span className={styles.badgeOff}>Draft</span>;
}

function GroupPageEditor({
  canApprove,
  doc,
  error,
  id,
  page,
  slug,
}: {
  canApprove: boolean;
  doc: GroupPageDoc | null;
  error: RowError | null;
  id: string;
  page: (typeof GROUP_PAGE_TYPES)[number];
  slug: string;
}) {
  const languages = PAGE_LANGUAGES.filter((language) => pageLanguagesFor(slug).includes(language.code));
  const invalid = error?.row === id;
  const gaps = groupPageGaps(normalizeLocalGroupPage(doc));
  const path = groupPagePath(slug, page.value);

  return (
    <details className={`${styles.row} ${invalid ? styles.rowInvalid : ''}`} open={invalid}>
      <summary className={styles.summary}>
        <span className={styles.summaryText}>
          <strong>{page.label}</strong>
          <span>{doc?.intro?.text || path}</span>
        </span>
        <span className={styles.summaryMeta}>{gaps.length ? gaps.join(' · ') : 'Ready'}</span>
        {statusBadge(doc)}
      </summary>

      <div className={styles.body}>
        <input name="groupPageId" type="hidden" value={id} />
        <p className={styles.note}>
          Shown on {path}. Until this page has an intro and at least {MIN_QUESTIONS_TO_GO_LIVE} questions and is approved,
          that address shows the shared group page.
        </p>

        <TextBox
          box={doc?.intro}
          error={error}
          example="Birthday groups get the whole arena to themselves, and parents can watch the live scoreboard from the lounge."
          field="intro"
          id={id}
          label="Intro: what this event is like at your venue"
          languages={languages}
          maxLength={INTRO_MAX_LENGTH}
          multiline
        />

        <fieldset className={styles.fact}>
          <legend>Why groups pick your venue (up to {MAX_POINTS})</legend>
          {Array.from({ length: MAX_POINTS }, (_, index) => (
            <TextBox
              box={doc?.points?.[index]?.point}
              error={error}
              example={index === 0 ? 'Free parking and bus drop-off at the mall entrance.' : undefined}
              field={`points.${index}`}
              id={id}
              key={index}
              label={`Point ${index + 1}`}
              languages={languages}
              maxLength={POINT_MAX_LENGTH}
            />
          ))}
        </fieldset>

        <fieldset className={styles.fact}>
          <legend>Local questions (up to {MAX_QUESTIONS}, at least {MIN_QUESTIONS_TO_GO_LIVE} to go live)</legend>
          {Array.from({ length: MAX_QUESTIONS }, (_, index) => (
            <div key={index}>
              <TextBox
                box={doc?.questions?.[index]?.question}
                error={error}
                example={index === 0 ? 'Can a school bus park at the venue?' : undefined}
                field={`questions.${index}.question`}
                id={id}
                label={`Question ${index + 1}`}
                languages={languages}
                maxLength={QUESTION_MAX_LENGTH}
              />
              <TextBox
                box={doc?.questions?.[index]?.answer}
                error={error}
                field={`questions.${index}.answer`}
                id={id}
                label={`Answer ${index + 1}`}
                languages={languages}
                maxLength={ANSWER_MAX_LENGTH}
                multiline
              />
            </div>
          ))}
        </fieldset>

        {page.value === 'hub' ? null : <PhotoPicker error={error} id={id} selected={doc?.heroPhoto || ''} />}

        <label className={styles.inlineField}>
          <span>
            Largest group <small>Optional. The most guests you host for this kind of event.</small>
          </span>
          <input
            defaultValue={doc?.maxGroupSize ?? ''}
            inputMode="numeric"
            max={MAX_GROUP_SIZE_LIMIT}
            min={1}
            name={groupKey(id, 'maxGroupSize')}
            type="number"
            {...invalidProps(error, id, 'maxGroupSize')}
          />
          <FieldError error={error} field="maxGroupSize" id={id} />
        </label>

        {canApprove ? (
          <label className={styles.publish}>
            <input defaultChecked={doc?.published === true} name={groupKey(id, 'published')} type="checkbox" />
            <span>
              <strong>Approved</strong>
              <small>Goes live at the next deploy once it has an intro and {MIN_QUESTIONS_TO_GO_LIVE} questions</small>
            </span>
          </label>
        ) : (
          <p className={styles.note}>
            Time Mission approves your changes before they go live. The current page stays on the website until then.
          </p>
        )}
      </div>
    </details>
  );
}

export default async function GroupPagesPage({ searchParams }: PageProps) {
  const [{ payload, user }, query] = await Promise.all([requireCmsUser(PATH), searchParams]);
  requireVenueArea(user, 'groupPages');
  const venueOnly = isVenueManager(user);
  const canApprove = !venueOnly;

  const result = await payload.find({
    collection: LOCAL_GROUP_PAGES_COLLECTION as never,
    depth: 0,
    limit: 500,
    overrideAccess: false,
    user,
  });
  const docs = result.docs as unknown as GroupPageDoc[];
  const byKey = new Map(docs.map((doc) => [`${doc.locationSlug}/${doc.page}`, doc]));
  const managed = new Set(managedVenues(user));
  const venues = LOCATION_DETAIL_OPTIONS.map((option) => option.value).filter((slug) => !venueOnly || managed.has(slug));
  const error = rowErrorFromParams(query);
  const notice = error ? null : statusMessage(query.status, query.count);
  const errorDoc = error ? docs.find((doc) => String(doc.id) === error.row) : null;
  const errorNew = error ? parseNewId(error.row) : null;
  const errorLabel = errorDoc
    ? `${venueName(errorDoc.locationSlug)}, ${GROUP_PAGE_TYPES.find((page) => page.value === errorDoc.page)?.label}`
    : errorNew
      ? `${venueName(errorNew.slug)}, ${GROUP_PAGE_TYPES.find((page) => page.value === errorNew.page)?.label}`
      : '';
  const errorVenue = errorDoc?.locationSlug ?? errorNew?.slug ?? '';

  return (
    <main className={styles.shell}>
      <CmsTopbar crumbs={[{ label: 'Group pages' }]} user={user} />

      <PageIntro fact={{ label: 'Venues', value: venues.length }} title={venueOnly ? 'Your group pages' : 'Group pages'}>
        {venueOnly
          ? 'Make your birthday, corporate and other group pages about your venue: a short intro, why groups pick you and local questions. Time Mission approves each change.'
          : 'Local text for each venue\'s group pages. A page goes local once it is approved with an intro and at least two questions; until then the venue shows the shared group page.'}
      </PageIntro>

      <section className={styles.workspace}>
        {error ? (
          <section className={styles.error} role="alert">
            <strong>Nothing was saved.</strong> {errorLabel ? `${errorLabel}: ` : ''}
            <a href={`#${fieldElementId('gp', error.row, error.field)}`}>{error.message}</a>
          </section>
        ) : null}
        {notice ? (
          <p className={notice.tone === 'error' ? styles.error : styles.success} role={notice.tone === 'error' ? 'alert' : 'status'}>
            {notice.text}
          </p>
        ) : null}

        {venues.length ? (
          <form action={saveGroupPages} className={styles.form} noValidate>
            {venues.map((slug) => {
              const live = GROUP_PAGE_TYPES.filter((page) => {
                const doc = byKey.get(`${slug}/${page.value}`);
                return doc?.published && !groupPageGaps(normalizeLocalGroupPage(doc)).length;
              }).length;
              return (
                <details className={styles.row} key={slug} open={venues.length === 1 || errorVenue === slug}>
                  <summary className={styles.summary}>
                    <span className={styles.summaryText}>
                      <strong>{venueName(slug)}</strong>
                      <span>{live ? `${live} of ${GROUP_PAGE_TYPES.length} pages local` : 'All pages shared'}</span>
                    </span>
                  </summary>
                  <div className={styles.body}>
                    {GROUP_PAGE_TYPES.map((page) => {
                      const doc = byKey.get(`${slug}/${page.value}`) ?? null;
                      const id = doc ? String(doc.id) : newId(slug, page.value);
                      return (
                        <GroupPageEditor
                          canApprove={canApprove}
                          doc={doc}
                          error={error}
                          id={id}
                          key={page.value}
                          page={page}
                          slug={slug}
                        />
                      );
                    })}
                  </div>
                </details>
              );
            })}
            <footer className={styles.actions}>
              <span>
                {venueOnly
                  ? 'Time Mission approves changes before they go live.'
                  : 'Approved, complete pages go live at the next deploy.'}
              </span>
              <button type="submit">Save changes</button>
            </footer>
          </form>
        ) : (
          <p className={styles.note}>No venues are assigned to you yet.</p>
        )}
      </section>
    </main>
  );
}
