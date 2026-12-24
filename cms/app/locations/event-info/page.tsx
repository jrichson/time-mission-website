import Link from 'next/link';
import { redirect } from 'next/navigation';

import { CharCounters } from '../../../components/CharCounters';
import { CmsTopbar, PageIntro } from '../../../components/CmsChrome';
import { requireCmsUser, requireVenueArea } from '../../../lib/cms-auth';
import {
  ANSWER_MAX_LENGTH,
  EVENT_INFO_COLLECTION,
  EVENT_INFO_PHOTOS_COLLECTION,
  EVENT_INFO_TYPES,
  PHOTOS_PER_UPLOAD,
  PHOTO_TYPES,
  answeredCount,
  answersFromForm,
  answersProblem,
  eventInfoKey,
  eventInfoQuestions,
  eventInfoText,
  eventInfoType,
  isEventInfoVenue,
} from '../../../lib/event-info.js';
import { LOCATION_DETAIL_OPTIONS } from '../../../lib/location-details-options.js';
import { isVenueManager, managedVenues } from '../../../lib/venue-scope.js';
import styles from '../facts/page.module.css';
import infoStyles from './page.module.css';

export const dynamic = 'force-dynamic';

export const metadata = { title: 'Event info - Time Mission CMS' };

const PATH = '/locations/event-info';

type InfoDoc = { answers?: Record<string, string> | null; id: number; locationSlug: string; page: string; updatedAt: string };
type PhotoDoc = { caption?: string | null; id: number; url?: string | null };
type PageProps = { searchParams: Promise<{ event?: string; status?: string; venue?: string }> };

const MESSAGES: Record<string, { text: string; tone: 'error' | 'success' }> = {
  'photo-failed': { text: 'Some photos could not be uploaded. Check which ones are below, then try the rest again.', tone: 'error' },
  'photo-many': { text: `Choose up to ${PHOTOS_PER_UPLOAD} photos at a time.`, tone: 'error' },
  'photo-none': { text: 'Choose at least one photo.', tone: 'error' },
  'photo-permission': { text: 'Tick the permission box before you add photos.', tone: 'error' },
  'photo-removed': { text: 'Photo removed.', tone: 'success' },
  'photo-saved': { text: 'Photos added.', tone: 'success' },
  'photo-type': { text: 'Use JPG, PNG or WebP photos smaller than 12 MB each.', tone: 'error' },
  failed: { text: 'Your answers could not be saved. Try again in a minute.', tone: 'error' },
  long: { text: `Nothing was saved. Keep each answer to ${ANSWER_MAX_LENGTH} characters.`, tone: 'error' },
  saved: { text: 'Answers saved. Time Mission can see them now.', tone: 'success' },
};

function venueName(slug: string): string {
  return LOCATION_DETAIL_OPTIONS.find((option) => option.value === slug)?.label.replace('Time Mission ', '') || slug;
}

function urlFor(venue: string, event: string, status?: string): string {
  return `${PATH}?${new URLSearchParams({ event, venue, ...(status ? { status } : {}) })}`;
}

async function saveAnswers(formData: FormData) {
  'use server';

  const { payload, user } = await requireCmsUser(PATH);
  requireVenueArea(user, 'eventInfo');
  const venue = String(formData.get('venue') ?? '');
  const event = String(formData.get('event') ?? '');
  if (!isEventInfoVenue(venue) || !eventInfoType(event)) redirect(PATH);

  let status = 'saved';
  try {
    const found = await payload.find({
      collection: EVENT_INFO_COLLECTION as never,
      depth: 0,
      limit: 1,
      overrideAccess: false,
      user,
      where: { key: { equals: eventInfoKey(venue, event) } } as never,
    });
    const stored = found.docs[0] as unknown as InfoDoc | undefined;
    const answers = answersFromForm(formData, event, stored?.answers);
    if (answersProblem(answers)) {
      status = 'long';
    } else if (stored) {
      await payload.update({ collection: EVENT_INFO_COLLECTION as never, data: { answers } as never, id: stored.id, overrideAccess: false, user });
    } else {
      await payload.create({
        collection: EVENT_INFO_COLLECTION as never,
        data: { answers, locationSlug: venue, page: event } as never,
        overrideAccess: false,
        user,
      });
    }
  } catch (error) {
    console.error('[event-info] save failed', error);
    status = 'failed';
  }
  redirect(urlFor(venue, event, status));
}

async function removePhoto(formData: FormData) {
  'use server';

  const { payload, user } = await requireCmsUser(PATH);
  requireVenueArea(user, 'eventInfo');
  let status = 'photo-removed';
  try {
    await payload.delete({
      collection: EVENT_INFO_PHOTOS_COLLECTION as never,
      id: Number(formData.get('photo')),
      overrideAccess: false,
      user,
    });
  } catch (error) {
    console.error('[event-info] photo removal failed', error);
    status = 'failed';
  }
  redirect(`${urlFor(String(formData.get('venue') ?? ''), String(formData.get('event') ?? ''), status)}#photos`);
}

export default async function EventInfoPage({ searchParams }: PageProps) {
  const [{ payload, user }, query] = await Promise.all([requireCmsUser(PATH), searchParams]);
  requireVenueArea(user, 'eventInfo');
  const venueOnly = isVenueManager(user);
  const managed = new Set(managedVenues(user));
  const venues = LOCATION_DETAIL_OPTIONS.map((option) => option.value).filter((slug) => !venueOnly || managed.has(slug));
  const type = eventInfoType(query.event);
  const venue = venues.find((slug) => slug === query.venue);

  if (!venue || !type) {
    const { docs } = await payload.find({
      collection: EVENT_INFO_COLLECTION as never,
      depth: 0,
      limit: 500,
      overrideAccess: false,
      user,
    });
    const byKey = new Map((docs as unknown as InfoDoc[]).map((doc) => [eventInfoKey(doc.locationSlug, doc.page), doc]));
    return (
      <main className={styles.shell}>
        <CmsTopbar crumbs={[{ label: 'Event info' }]} user={user} />
        <PageIntro title="Event info">
          What each venue tells Time Mission about its events. It is private and changes nothing on the website. Time Mission uses it to
          write the pages.
        </PageIntro>
        <section className={styles.workspace}>
          {venues.length ? (
            <ul className={infoStyles.venues}>
              {venues.flatMap((slug) =>
                EVENT_INFO_TYPES.map((entry) => {
                  const doc = byKey.get(eventInfoKey(slug, entry.value));
                  return (
                    <li key={`${slug}/${entry.value}`}>
                      <Link href={urlFor(slug, entry.value)}>
                        <strong>
                          {venueName(slug)}: {entry.label}
                        </strong>
                        <span>
                          {answeredCount(entry.value, doc?.answers)} of {eventInfoQuestions(entry.value).length} answered
                        </span>
                      </Link>
                    </li>
                  );
                }),
              )}
            </ul>
          ) : (
            <p className={styles.note}>No venues are assigned to you yet.</p>
          )}
        </section>
      </main>
    );
  }

  const where = { and: [{ locationSlug: { equals: venue } }, { page: { equals: type.value } }] } as never;
  const [infoResult, photoResult] = await Promise.all([
    payload.find({ collection: EVENT_INFO_COLLECTION as never, depth: 0, limit: 1, overrideAccess: false, user, where }),
    payload.find({ collection: EVENT_INFO_PHOTOS_COLLECTION as never, depth: 0, limit: 200, overrideAccess: false, user, where }),
  ]);
  const doc = (infoResult.docs[0] as unknown as InfoDoc | undefined) ?? null;
  const photos = photoResult.docs as unknown as PhotoDoc[];
  const notice = MESSAGES[query.status ?? ''];

  return (
    <main className={styles.shell}>
      <CmsTopbar crumbs={[{ href: PATH, label: 'Event info' }, { label: `${venueName(venue)}: ${type.label}` }]} user={user} />
      <PageIntro
        fact={{ label: 'Answered', value: `${answeredCount(type.value, doc?.answers)} of ${eventInfoQuestions(type.value).length}` }}
        title={`${venueName(venue)}: ${type.label}`}
      >
        Answer in your own words. Short notes are fine, and you can save and come back. Nothing here goes on the website: Time Mission
        uses it to write the page.
      </PageIntro>

      <section className={styles.workspace}>
        {notice ? (
          <p className={notice.tone === 'error' ? styles.error : styles.success} role={notice.tone === 'error' ? 'alert' : 'status'}>
            {notice.text}
          </p>
        ) : null}

        <form action={saveAnswers} className={styles.form}>
          <input name="venue" type="hidden" value={venue} />
          <input name="event" type="hidden" value={type.value} />
          {type.sections.map((section) => (
            <section className={`${styles.row} ${infoStyles.section}`} key={section.title}>
              <h2>{section.title}</h2>
              {section.questions.map((question) => (
                <div className={styles.fact} key={question.id}>
                  <label>
                    <span>{question.label}</span>
                    <small id={`${question.id}-hint`}>{question.hint}</small>
                    <textarea
                      aria-describedby={`${question.id}-hint`}
                      defaultValue={doc?.answers?.[question.id] ?? ''}
                      maxLength={ANSWER_MAX_LENGTH}
                      name={`answer:${question.id}`}
                      rows={3}
                    />
                  </label>
                </div>
              ))}
            </section>
          ))}
          <footer className={styles.actions}>
            <span>Save your answers before you add photos below.</span>
            <button type="submit">Save answers</button>
          </footer>
        </form>

        <section className={`${styles.row} ${infoStyles.section}`} id="photos" style={{ marginTop: 16 }}>
          <h2>Photos</h2>
          <p className={styles.note}>
            Real parties at your venue: the space, the food table, groups playing. Phone photos are fine. Only you and Time Mission can see
            them here.
          </p>
          {photos.length ? (
            <ul className={infoStyles.photoGrid}>
              {photos.map((photo) => (
                <li key={photo.id}>
                  <a href={photo.url ?? '#'} rel="noreferrer" target="_blank">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img alt={photo.caption || 'Event photo with no description'} loading="lazy" src={photo.url ?? ''} />
                  </a>
                  {photo.caption ? <span>{photo.caption}</span> : null}
                  <form action={removePhoto}>
                    <input name="venue" type="hidden" value={venue} />
                    <input name="event" type="hidden" value={type.value} />
                    <input name="photo" type="hidden" value={photo.id} />
                    <button className={infoStyles.quiet} type="submit">
                      Remove photo
                    </button>
                  </form>
                </li>
              ))}
            </ul>
          ) : null}
          <form action={`${PATH}/photos`} className={styles.form} encType="multipart/form-data" method="post">
            <input name="venue" type="hidden" value={venue} />
            <input name="event" type="hidden" value={type.value} />
            <label className={styles.inlineField}>
              <span>Choose up to {PHOTOS_PER_UPLOAD} photos</span>
              <input accept={PHOTO_TYPES.join(',')} multiple name="photos" required type="file" />
            </label>
            <label className={styles.inlineField}>
              <span>What do they show? (optional)</span>
              <input maxLength={240} name="caption" type="text" />
            </label>
            <label className={styles.publish}>
              <input name="permission" required type="checkbox" />
              <span>
                <strong>We have permission to use these photos in marketing</strong>
                <small>From everyone who can be recognized, and from a parent for anyone under 18</small>
              </span>
            </label>
            <div>
              <button className={infoStyles.quiet} type="submit">
                Add photos
              </button>
            </div>
          </form>
        </section>

        {venueOnly || !doc ? null : (
          <details className={styles.row} style={{ marginTop: 16 }}>
            <summary className={styles.summary}>
              <span className={styles.summaryText}>
                <strong>All answers as text</strong>
                <span>To copy into a page brief. Saved answers only.</span>
              </span>
            </summary>
            <div className={`${styles.body} ${styles.fact}`}>
              <label>
                <span>Answers</span>
                <textarea
                  defaultValue={eventInfoText({ answers: doc.answers, page: type.value, venue: venueName(venue) })}
                  readOnly
                  rows={20}
                />
              </label>
            </div>
          </details>
        )}
      </section>
      <CharCounters />
    </main>
  );
}
