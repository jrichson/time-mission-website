import { redirect } from 'next/navigation';

import { CmsTopbar, PageIntro } from '../../components/CmsChrome';
import type { AnnouncementBanner } from '../../payload-types';
import { requireCmsUser } from '../../lib/cms-auth';
import { announcementDataChanged, announcementDateForSave } from '../../lib/announcement-authoring';
import { LOCATION_DETAIL_OPTIONS } from '../../lib/location-details-options.js';
import { isVenueManager, managedVenues, managesAllVenues } from '../../lib/venue-scope.js';
import styles from './page.module.css';

export const dynamic = 'force-dynamic';

type PageProps = {
  searchParams: Promise<{
    count?: string;
    status?: string;
  }>;
};

const scopes = new Set(['global', 'locations', 'regions']);
const behaviors = new Set(['animated', 'auto', 'static']);
const regions = new Set(['europe', 'us']);
const locationSlugs = new Set(LOCATION_DETAIL_OPTIONS.map((option) => option.value));
type BannerLocationSlug = NonNullable<AnnouncementBanner['targetLocations']>[number]['locationSlug'];

function key(id: number | string, field: string): string {
  return `announcement:${id}:${field}`;
}

function text(formData: FormData, id: number | string, field: string, maxLength = 2048): string {
  const value = formData.get(key(id, field));
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : '';
}

function dateValue(value: unknown): string {
  if (typeof value !== 'string' || !value) return '';
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toISOString().slice(0, 10) : '';
}

function isoDate(value: string, endOfDay = false): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const suffix = endOfDay ? 'T23:59:59.999Z' : 'T00:00:00.000Z';
  const parsed = new Date(`${value}${suffix}`);
  return Number.isFinite(parsed.getTime()) ? parsed.toISOString() : null;
}

type CmsUser = Awaited<ReturnType<typeof requireCmsUser>>['user'];

// A venue manager may change a banner only when it targets their venues alone.
function venueManagerCanEdit(user: CmsUser, announcement: AnnouncementBanner): boolean {
  return (
    announcement.targetScope === 'locations' &&
    managesAllVenues(user, (announcement.targetLocations || []).map((row) => row.locationSlug))
  );
}

async function runSave(operation: () => Promise<unknown>) {
  try {
    await operation();
    return true;
  } catch (error) {
    console.error('[announcements] save refused', error);
    return false;
  }
}

function safeLink(value: string): string {
  if (!value || value.length > 2048 || /[<>"'\\\s]/.test(value)) return '';
  if (/^\/$|^\/[a-z0-9]+(?:-[a-z0-9]+)*(?:\/[a-z0-9]+(?:-[a-z0-9]+)*)*$/.test(value)) {
    return value;
  }
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password ? url.toString() : '';
  } catch {
    return '';
  }
}

async function saveAnnouncements(formData: FormData) {
  'use server';

  const { payload, user } = await requireCmsUser('/announcements');
  const venueOnly = isVenueManager(user);
  const ids = formData
    .getAll('announcementId')
    .map((value) => String(value).trim())
    .filter(Boolean);
  let changeCount = 0;

  for (const id of ids) {
    const title = text(formData, id, 'title', 120);
    const message = text(formData, id, 'message', 180);
    if (id === 'new' && !title && !message) continue;
    if (!title || !message) {
      redirect('/announcements?status=required-fields');
    }

    if (formData.has(key(id, 'remove'))) {
      const removed = await runSave(() =>
        payload.delete({
          collection: 'announcement-banners',
          id,
          overrideAccess: false,
          user,
        }),
      );
      if (!removed) redirect('/announcements?status=forbidden');
      changeCount += 1;
      continue;
    }

    const targetScopeRaw = venueOnly ? 'locations' : text(formData, id, 'targetScope', 20);
    const targetScope: AnnouncementBanner['targetScope'] = scopes.has(targetScopeRaw)
      ? targetScopeRaw as AnnouncementBanner['targetScope']
      : 'global';
    const tickerRaw = text(formData, id, 'tickerBehavior', 20);
    const tickerBehavior: AnnouncementBanner['tickerBehavior'] = behaviors.has(tickerRaw)
      ? tickerRaw as AnnouncementBanner['tickerBehavior']
      : 'auto';
    const previous = id === 'new' ? null : await payload.findByID({
      collection: 'announcement-banners', id, depth: 0, overrideAccess: false, user,
    });
    const startInput = text(formData, id, 'startsAt', 10);
    const endInput = text(formData, id, 'endsAt', 10);
    const start = announcementDateForSave(startInput, previous?.startsAt, isoDate(startInput));
    const end = announcementDateForSave(endInput, previous?.endsAt, isoDate(endInput, true));
    const linkUrlRaw = text(formData, id, 'linkUrl', 2048);
    const linkUrl = safeLink(linkUrlRaw);
    if (linkUrlRaw && !linkUrl) redirect('/announcements?status=link-url');
    if (start && end && new Date(end).getTime() <= new Date(start).getTime()) {
      redirect('/announcements?status=date-order');
    }

    const data = {
      endsAt: end,
      linkLabel: text(formData, id, 'linkLabel', 80),
      linkUrl,
      message,
      // Venue managers cannot publish or reprioritize; the CMS owner does that on review.
      ...(venueOnly
        ? {}
        : {
            priority: Math.max(-1000, Math.min(1000, Number.parseInt(text(formData, id, 'priority', 8), 10) || 0)),
            published: formData.has(key(id, 'published')),
          }),
      startsAt: start,
      targetLocations: targetScope === 'locations'
        ? formData
            .getAll(key(id, 'targetLocations'))
            .map(String)
            .filter((slug) => locationSlugs.has(slug))
            .map((locationSlug) => ({ locationSlug: locationSlug as BannerLocationSlug }))
        : [],
      targetRegions: targetScope === 'regions'
        ? formData
            .getAll(key(id, 'targetRegions'))
            .map(String)
            .filter((region) => regions.has(region))
            .map((region) => ({ region: region as 'europe' | 'us' }))
        : [],
      targetScope,
      tickerBehavior,
      title,
    };

    if (previous && !announcementDataChanged(previous, data)) continue;

    const saved = await runSave(() =>
      id === 'new'
        ? payload.create({
            collection: 'announcement-banners',
            data,
            overrideAccess: false,
            user,
          })
        : payload.update({
            collection: 'announcement-banners',
            data,
            id,
            overrideAccess: false,
            user,
          }),
    );
    if (!saved) redirect(venueOnly ? '/announcements?status=venue-scope' : '/announcements?status=save-failed');
    changeCount += 1;
  }

  redirect(`/announcements?status=saved&count=${changeCount}`);
}

function statusMessage(status: string | undefined, count: string | undefined) {
  if (status === 'saved') {
    const total = Number.parseInt(count || '0', 10) || 0;
    return { tone: 'success', text: `${total} ${total === 1 ? 'announcement' : 'announcements'} saved.` };
  }
  if (status === 'required-fields') return { tone: 'error', text: 'Every announcement needs a name and a message.' };
  if (status === 'link-url') return { tone: 'error', text: 'Use a page on this site (like /manassas) or a full https:// link.' };
  if (status === 'date-order') return { tone: 'error', text: 'The end date must come after the start date.' };
  if (status === 'venue-scope') return { tone: 'error', text: 'Choose at least one of your venues for every announcement you save.' };
  if (status === 'forbidden') return { tone: 'error', text: 'You can only remove unpublished announcements for your venues.' };
  if (status === 'save-failed') return { tone: 'error', text: 'One announcement could not be saved. Check its fields and try again.' };
  return null;
}

function targetSet(items: AnnouncementBanner['targetLocations']): Set<string> {
  return new Set(items?.map((item) => item.locationSlug) || []);
}

const venueLabel = (slug: string) =>
  (LOCATION_DETAIL_OPTIONS.find((option) => option.value === slug)?.label || slug).replace('Time Mission ', '');

function audienceSummary(announcement: AnnouncementBanner): string {
  if (announcement.targetScope === 'locations') {
    const names = (announcement.targetLocations || []).map((row) => venueLabel(row.locationSlug));
    return names.length ? names.join(', ') : 'No venues chosen';
  }
  if (announcement.targetScope === 'regions') {
    const names = (announcement.targetRegions || []).map((row) => (row.region === 'us' ? 'United States' : 'Europe'));
    return names.length ? names.join(', ') : 'No regions chosen';
  }
  return 'All visitors';
}

function AnnouncementFields({
  announcement,
  id,
  venueOptions,
}: {
  announcement?: AnnouncementBanner;
  id: number | string;
  // Set for venue managers: the only venues they can target. Hides audience,
  // region, priority and publish controls.
  venueOptions?: typeof LOCATION_DETAIL_OPTIONS;
}) {
  const selectedLocations = targetSet(announcement?.targetLocations);
  const selectedRegions = new Set(announcement?.targetRegions?.map((item) => item.region) || []);
  const venueOnly = Boolean(venueOptions);
  const locationOptions = venueOptions || LOCATION_DETAIL_OPTIONS;

  return (
    <div className={styles.body}>
      <input name="announcementId" type="hidden" value={String(id)} />

      <div className={styles.fields}>
        <label>
          <span>Name <small>Only seen in the CMS</small></span>
          <input defaultValue={announcement?.title || ''} maxLength={120} name={key(id, 'title')} />
        </label>
        <label className={styles.message}>
          <span>Message <small>Shown on the website</small></span>
          <input defaultValue={announcement?.message || ''} maxLength={180} name={key(id, 'message')} />
        </label>
        {venueOnly ? null : (
          <label>
            <span>Who sees it</span>
            <select defaultValue={announcement?.targetScope || 'global'} name={key(id, 'targetScope')}>
              <option value="global">All visitors</option>
              <option value="regions">Selected regions</option>
              <option value="locations">Selected venues</option>
            </select>
          </label>
        )}
        <label>
          <span>Starts <small>Optional</small></span>
          <input defaultValue={dateValue(announcement?.startsAt)} name={key(id, 'startsAt')} type="date" />
        </label>
        <label>
          <span>Ends <small>Optional</small></span>
          <input defaultValue={dateValue(announcement?.endsAt)} name={key(id, 'endsAt')} type="date" />
        </label>
        <label>
          <span>Link text <small>Optional</small></span>
          <input defaultValue={announcement?.linkLabel || ''} maxLength={80} name={key(id, 'linkLabel')} />
        </label>
        <label>
          <span>Link goes to <small>Optional</small></span>
          <input
            defaultValue={announcement?.linkUrl || ''}
            maxLength={2048}
            name={key(id, 'linkUrl')}
            placeholder="/manassas or https://"
          />
        </label>
      </div>

      <div className={styles.targets}>
        <details open={venueOnly}>
          <summary>{venueOnly ? 'Show on these venues' : 'Venues (when “Selected venues” is chosen)'}</summary>
          <div>
            {locationOptions.map((location) => (
              <label key={location.value}>
                <input
                  defaultChecked={selectedLocations.has(location.value) || (venueOnly && locationOptions.length === 1)}
                  name={key(id, 'targetLocations')}
                  type="checkbox"
                  value={location.value}
                />
                <span>{location.label.replace('Time Mission ', '')}</span>
              </label>
            ))}
          </div>
        </details>

        <details>
          <summary>More options</summary>
          <div className={styles.moreOptions}>
            <label className={styles.inlineField}>
              <span>Movement</span>
              <select defaultValue={announcement?.tickerBehavior || 'auto'} name={key(id, 'tickerBehavior')}>
                <option value="auto">Automatic</option>
                <option value="static">Keep centered</option>
                <option value="animated">Scroll across screen</option>
              </select>
            </label>
            {venueOnly ? null : (
              <>
                <label className={styles.inlineField}>
                  <span>Priority <small>Higher wins when two messages apply</small></span>
                  <input
                    defaultValue={announcement?.priority || 0}
                    max={1000}
                    min={-1000}
                    name={key(id, 'priority')}
                    type="number"
                  />
                </label>
                <fieldset className={styles.regionList}>
                  <legend>Regions (when “Selected regions” is chosen)</legend>
                  {[['us', 'United States'], ['europe', 'Europe']].map(([value, label]) => (
                    <label key={value}>
                      <input
                        defaultChecked={selectedRegions.has(value as 'us' | 'europe')}
                        name={key(id, 'targetRegions')}
                        type="checkbox"
                        value={value}
                      />
                      <span>{label}</span>
                    </label>
                  ))}
                </fieldset>
              </>
            )}
          </div>
        </details>
      </div>

      <div className={styles.footerRow}>
        {venueOnly ? (
          <p className={styles.publish}>
            <span>
              <strong>{announcement?.published ? 'On the website' : 'Waiting for Time Mission'}</strong>
              <small>Every change you save goes to Time Mission to approve before it appears.</small>
            </span>
          </p>
        ) : (
          <label className={styles.publish}>
            <input
              defaultChecked={announcement?.published === true}
              name={key(id, 'published')}
              type="checkbox"
            />
            <span>
              <strong>Approved</strong>
              <small>Goes live at the next deploy</small>
            </span>
          </label>
        )}
        {announcement && !(venueOnly && announcement.published) ? (
          <label className={styles.remove}>
            <input name={key(id, 'remove')} type="checkbox" />
            <span>Delete when I save</span>
          </label>
        ) : null}
      </div>
    </div>
  );
}

function SavedAnnouncement({
  announcement,
  venueOptions,
}: {
  announcement: AnnouncementBanner;
  venueOptions?: typeof LOCATION_DETAIL_OPTIONS;
}) {
  return (
    <details className={styles.row}>
      <summary className={styles.summary}>
        <span className={styles.summaryText}>
          <strong>{announcement.title}</strong>
          <span>{announcement.message}</span>
        </span>
        <span className={styles.summaryMeta}>{audienceSummary(announcement)}</span>
        <span className={announcement.published ? styles.badgeOn : styles.badgeOff}>
          {announcement.published ? 'Approved' : 'Draft'}
        </span>
      </summary>
      <AnnouncementFields announcement={announcement} id={announcement.id} venueOptions={venueOptions} />
    </details>
  );
}

export const metadata = {
  title: 'Website announcements - Time Mission CMS',
};

export default async function AnnouncementsPage({ searchParams }: PageProps) {
  const [{ payload, user }, query] = await Promise.all([
    requireCmsUser('/announcements'),
    searchParams,
  ]);
  const result = await payload.find({
    collection: 'announcement-banners',
    depth: 0,
    limit: 100,
    overrideAccess: false,
    sort: '-priority',
    user,
  });
  const venueOnly = isVenueManager(user);
  const venues = new Set(managedVenues(user));
  const venueOptions = venueOnly ? LOCATION_DETAIL_OPTIONS.filter((option) => venues.has(option.value)) : undefined;
  const allAnnouncements = result.docs as AnnouncementBanner[];
  // Venue managers also see banners shared with other venues, read-only.
  const announcements = venueOnly
    ? allAnnouncements.filter((announcement) => venueManagerCanEdit(user, announcement))
    : allAnnouncements;
  const sharedAnnouncements = venueOnly
    ? allAnnouncements.filter((announcement) => !venueManagerCanEdit(user, announcement))
    : [];
  const notice = statusMessage(query.status, query.count);

  return (
    <main className={styles.shell}>
      <CmsTopbar crumbs={[{ label: 'Announcements' }]} user={user} />

      <PageIntro
        fact={{ label: 'Saved', value: announcements.length }}
        title={venueOnly ? 'Announcements for your venues' : 'Website announcements'}
      >
        {venueOnly
          ? 'Short messages at the top of your venue pages. Time Mission approves each one before it goes live.'
          : 'Short messages shown at the top of the website. Open one to edit it.'}
      </PageIntro>

      <section className={styles.workspace}>
        {notice ? (
          <p className={notice.tone === 'error' ? styles.error : styles.success} role={notice.tone === 'error' ? 'alert' : 'status'}>
            {notice.text}
          </p>
        ) : null}

        <form action={saveAnnouncements} className={styles.form}>
          {venueOnly && !venueOptions?.length ? null : (
            <section className={`${styles.row} ${styles.newRow}`} aria-labelledby="new-announcement-title">
              <h2 id="new-announcement-title">Add an announcement</h2>
              <AnnouncementFields id="new" venueOptions={venueOptions} />
            </section>
          )}

          {announcements.length ? <h2 className={styles.listTitle}>Saved announcements</h2> : null}
          {announcements.map((announcement) => (
            <SavedAnnouncement announcement={announcement} key={announcement.id} venueOptions={venueOptions} />
          ))}

          {sharedAnnouncements.length ? (
            <>
              <h2 className={styles.listTitle}>Shared with other venues</h2>
              <p className={styles.listNote}>Only Time Mission can change these.</p>
              {sharedAnnouncements.map((announcement) => (
                <section className={`${styles.row} ${styles.readOnly}`} key={announcement.id}>
                  <span className={styles.summaryText}>
                    <strong>{announcement.title}</strong>
                    <span>{announcement.message}</span>
                  </span>
                </section>
              ))}
            </>
          ) : null}

          <footer className={styles.actions}>
            <span>
              {venueOnly
                ? 'Time Mission approves saved messages before they appear.'
                : 'Only approved messages appear, after the next deploy.'}
            </span>
            <button type="submit">Save changes</button>
          </footer>
        </form>
      </section>
    </main>
  );
}
