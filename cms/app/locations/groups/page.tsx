import { redirect } from 'next/navigation';

import { CharCounters } from '../../../components/CharCounters';
import { CmsTopbar, PageIntro } from '../../../components/CmsChrome';
import { requireCmsUser, requireVenueArea } from '../../../lib/cms-auth';
import {
  GROUP_PAGE_TYPES,
  LOCAL_GROUP_PAGES_COLLECTION,
  NOTE_MAX_LENGTH,
  NOTE_PROMPTS,
  NOTE_SIMILARITY_LIMIT,
  PAGE_FACTS,
  PAGE_LANGUAGES,
  groupPageIndexGaps,
  groupPagePath,
  noteRepeats,
  noteSimilarity,
  pageLanguagesFor,
  translatedMaxLength,
} from '../../../lib/local-group-pages.js';
import { LOCAL_FACTS_COLLECTION, TEXT_FACTS, normalizeLocalFacts } from '../../../lib/local-facts.js';
import { localFactsShown } from '../../../lib/site-settings.js';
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
  locationSlug: string;
  needsReview?: boolean | null;
  note?: Box | null;
  page: string;
  published?: boolean | null;
};

/** What the page needs to know about one venue's local facts. */
type VenueFacts = { facts: Record<string, string>; landmark: string | null };

const FACT_LABELS = new Map(TEXT_FACTS.map((fact) => [fact.name, fact.label]));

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
                  maxLength={translatedMaxLength(maxLength)}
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

function noteText(doc: GroupPageDoc | null): string {
  return doc?.note?.text?.trim() || '';
}

/** The note that counts on the website: only an approved one. */
function liveNote(doc: GroupPageDoc | null): string {
  return doc?.published ? noteText(doc) : '';
}

function statusBadge(doc: GroupPageDoc | null, onGoogle: boolean, factsOn: boolean) {
  if (doc?.needsReview) return <span className={styles.badgeWaiting}>Waiting for review</span>;
  if (!factsOn) return <span className={styles.badgeOff}>National page</span>;
  if (onGoogle) return <span className={styles.badgeOn}>Own page on Google</span>;
  return <span className={styles.badgeOff}>Local answers</span>;
}

function GroupPageEditor({
  canApprove,
  doc,
  error,
  factsOn,
  id,
  page,
  siblings,
  slug,
  venueFacts,
}: {
  canApprove: boolean;
  doc: GroupPageDoc | null;
  error: RowError | null;
  factsOn: boolean;
  id: string;
  page: (typeof GROUP_PAGE_TYPES)[number];
  siblings: Array<{ label: string; note: string }>;
  slug: string;
  venueFacts: VenueFacts | null;
}) {
  const languages = PAGE_LANGUAGES.filter((language) => pageLanguagesFor(slug).includes(language.code));
  const invalid = error?.row === id;
  const path = groupPagePath(slug, page.value);
  const facts = venueFacts?.facts ?? {};
  const pageFacts = (PAGE_FACTS as Record<string, string[]>)[page.value] ?? [];
  const gaps = (factsOn ? groupPageIndexGaps({ facts, note: liveNote(doc), page: page.value }) : []).map((gap: string) =>
    // A written note that is not approved yet only needs approving.
    gap === 'Add a note and approve it' && noteText(doc) ? 'Approve the note' : gap,
  );
  const onGoogle = factsOn && !gaps.length;
  const note = noteText(doc);
  const repeats = noteRepeats(note, { landmark: venueFacts?.landmark ?? '' });
  const alike = siblings.filter((sibling) => noteSimilarity(note, sibling.note) >= NOTE_SIMILARITY_LIMIT);

  return (
    <details className={`${styles.row} ${invalid ? styles.rowInvalid : ''}`} open={invalid}>
      <summary className={styles.summary}>
        <span className={styles.summaryText}>
          <strong>{page.label}</strong>
          <span>{note || path}</span>
        </span>
        <span className={styles.summaryMeta}>
          {!factsOn ? 'Local facts are off' : onGoogle ? '' : gaps.join(' · ')}
        </span>
        {statusBadge(doc, onGoogle, factsOn)}
      </summary>

      <div className={styles.body}>
        <input name="groupPageId" type="hidden" value={id} />
        <p className={styles.note}>
          {path} is the national page with your local facts answering its &ldquo;varies by location&rdquo; lines.{' '}
          {page.value === 'hub'
            ? 'It is its own page on Google once your local facts are filled in.'
            : 'It is its own page on Google once it has an approved note and at least one of the facts below. Until then Google lists the national page instead, and visitors still see your answers.'}
        </p>

        {pageFacts.length ? (
          <ul className={photoStyles.factList} aria-label="Local facts this page answers">
            {pageFacts.map((name) => (
              <li className={facts[name] ? photoStyles.factOn : photoStyles.factOff} key={name}>
                <strong>{FACT_LABELS.get(name) ?? name}</strong>
                <span>{facts[name] ? facts[name] : 'Not filled in yet. Add it on the Local facts page.'}</span>
              </li>
            ))}
          </ul>
        ) : null}

        <TextBox
          box={doc?.note}
          error={error}
          example={(NOTE_PROMPTS as Record<string, string>)[page.value]?.replace(/^For example: /, '')}
          field="note"
          id={id}
          label="Note for this page (optional)"
          languages={languages}
          maxLength={NOTE_MAX_LENGTH}
          multiline
        />
        {repeats.length ? (
          <p className={photoStyles.warning}>
            The page already shows {repeats.join(', ')}. Use the note for something only this page needs.
          </p>
        ) : null}
        {alike.length ? (
          <p className={photoStyles.warning}>
            This note reads almost the same as the {alike.map((sibling) => sibling.label).join(' and ')} note. Make each page&rsquo;s note
            about its own event.
          </p>
        ) : null}

        {page.value === 'hub' ? null : <PhotoPicker error={error} id={id} selected={doc?.heroPhoto || ''} />}

        {canApprove ? (
          <label className={styles.publish}>
            <input defaultChecked={doc?.published === true} name={groupKey(id, 'published')} type="checkbox" />
            <span>
              <strong>Approved</strong>
              <small>The note and photo go live at the next deploy</small>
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

  const [result, factsResult, factsOn] = await Promise.all([
    payload.find({
      collection: LOCAL_GROUP_PAGES_COLLECTION as never,
      depth: 0,
      limit: 500,
      overrideAccess: false,
      user,
    }),
    payload.find({
      collection: LOCAL_FACTS_COLLECTION as never,
      depth: 0,
      limit: 100,
      overrideAccess: false,
      user,
      where: { published: { equals: true } } as never,
    }),
    localFactsShown(payload),
  ]);
  const docs = result.docs as unknown as GroupPageDoc[];
  // Only approved facts reach the website, so only they count here.
  const factsBySlug = new Map<string, VenueFacts>();
  for (const factsDoc of factsResult.docs as unknown[]) {
    const normalized = normalizeLocalFacts(factsDoc) as { facts: Record<string, string>; landmark: string | null; slug: string } | null;
    if (normalized) factsBySlug.set(normalized.slug, { facts: normalized.facts, landmark: normalized.landmark });
  }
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
          ? 'Your group pages are the national pages with your local facts answering every "varies by location" line. Add a short note where a page needs one. Time Mission approves each change.'
          : 'Each venue\'s group pages are the national pages with the venue\'s local facts answering every "varies by location" line. A note is optional, and is what makes a group type page its own page on Google.'}
      </PageIntro>

      {factsOn ? null : (
        <p className={`${styles.note} ${photoStyles.banner}`}>
          Local facts are off, so every venue shows the national group pages. Notes and photos saved here wait until
          Show local facts on the website is on.
        </p>
      )}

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
              const venueFacts = factsBySlug.get(slug) ?? null;
              const onGoogle = factsOn
                ? GROUP_PAGE_TYPES.filter(
                    (page) =>
                      !groupPageIndexGaps({
                        facts: venueFacts?.facts ?? {},
                        note: liveNote(byKey.get(`${slug}/${page.value}`) ?? null),
                        page: page.value,
                      }).length,
                  ).length
                : 0;
              const notes = GROUP_PAGE_TYPES.map((page) => ({
                label: page.label,
                note: noteText(byKey.get(`${slug}/${page.value}`) ?? null),
                value: page.value,
              }));
              return (
                <details className={styles.row} key={slug} open={venues.length === 1 || errorVenue === slug}>
                  <summary className={styles.summary}>
                    <span className={styles.summaryText}>
                      <strong>{venueName(slug)}</strong>
                      <span>
                        {!factsOn
                          ? 'National pages (local facts are off)'
                          : onGoogle
                            ? `${onGoogle} of ${GROUP_PAGE_TYPES.length} pages are their own page on Google`
                            : venueFacts
                              ? 'Local answers; no page of its own on Google yet'
                              : 'No local facts yet'}
                      </span>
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
                          factsOn={factsOn}
                          id={id}
                          key={page.value}
                          page={page}
                          siblings={notes.filter((entry) => entry.value !== page.value && entry.note)}
                          slug={slug}
                          venueFacts={venueFacts}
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
                  : 'Approved notes and photos go live at the next deploy.'}
              </span>
              <button type="submit">Save changes</button>
            </footer>
          </form>
        ) : (
          <p className={styles.note}>No venues are assigned to you yet.</p>
        )}
      </section>
      <CharCounters />
    </main>
  );
}
