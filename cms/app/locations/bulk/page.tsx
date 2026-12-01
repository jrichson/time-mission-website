import { redirect } from 'next/navigation';

import {
  LOCATION_HOUR_DAYS,
  LOCATION_MISSION_OPTIONS,
} from '../../../lib/location-details-options.js';
import { CmsTopbar, PageIntro } from '../../../components/CmsChrome';
import { requireCmsUser } from '../../../lib/cms-auth';
import { HOURS_COPY_FORMATS, untranslatedHoursCopy } from '../../../lib/hours-copy-check';
import { isVenueManager } from '../../../lib/venue-scope.js';
import styles from './page.module.css';

export const dynamic = 'force-dynamic';

type LocationHour = {
  close?: string | null;
  label?: string | null;
  open?: string | null;
};

type LocationDocument = {
  address?: {
    city?: string | null;
    country?: string | null;
    line1?: string | null;
    line2?: string | null;
    state?: string | null;
    zip?: string | null;
  } | null;
  externalLinks?: {
    bookingUrl?: string | null;
    externalUrl?: string | null;
    giftCardUrl?: string | null;
    rollerCheckoutUrl?: string | null;
    waiverUrl?: string | null;
  } | null;
  hiddenMissionIds?: Array<{
    missionId?: string | null;
  }> | null;
  hours?: Record<string, LocationHour | null | undefined> | null;
  id: number | string;
  specialHours?: Array<{
    close?: string | null;
    date?: string | null;
    label?: string | null;
    name?: string | null;
    open?: string | null;
  }> | null;
  locationSlug: string;
  published?: boolean | null;
  title: string;
};

type PageProps = {
  searchParams: Promise<{
    count?: string;
    status?: string;
  }>;
};

const textFields = ['line1', 'line2', 'city', 'state', 'zip', 'country'] as const;
const linkFields = [
  'bookingUrl',
  'rollerCheckoutUrl',
  'giftCardUrl',
  'waiverUrl',
  'externalUrl',
] as const;

function cleanText(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function inputName(id: LocationDocument['id'], path: string): string {
  return `location:${id}:${path}`;
}

function formText(formData: FormData, id: LocationDocument['id'], path: string): string {
  return cleanText(formData.get(inputName(id, path)));
}

function normalizedAddress(doc: LocationDocument) {
  return Object.fromEntries(textFields.map((field) => [field, cleanText(doc.address?.[field])]));
}

function normalizedHours(doc: LocationDocument) {
  return Object.fromEntries(
    LOCATION_HOUR_DAYS.map((day) => [
      day.name,
      {
        label: cleanText(doc.hours?.[day.name]?.label),
        open: cleanText(doc.hours?.[day.name]?.open),
        close: cleanText(doc.hours?.[day.name]?.close),
      },
    ]),
  );
}

const SPECIAL_HOUR_BLANK_ROWS = 3;
const specialHourFields = ['date', 'name', 'label', 'open', 'close'] as const;

type SpecialHourRow = Record<(typeof specialHourFields)[number], string | null>;

function specialHourRow(values: Record<string, unknown>): SpecialHourRow {
  return {
    date: cleanText(values.date),
    name: cleanText(values.name),
    label: cleanText(values.label),
    open: cleanText(values.open) || null,
    close: cleanText(values.close) || null,
  };
}

function normalizedSpecialHours(doc: LocationDocument): SpecialHourRow[] {
  return (doc.specialHours ?? []).map((row) => specialHourRow(row ?? {}));
}

// Existing rows keep their order; a row marked Remove or left fully blank is dropped.
function submittedSpecialHours(formData: FormData, doc: LocationDocument): SpecialHourRow[] {
  const count = Number.parseInt(formText(formData, doc.id, 'special.count'), 10) || 0;
  const rows: SpecialHourRow[] = [];
  for (let index = 0; index < Math.min(count, 64); index += 1) {
    if (formData.has(inputName(doc.id, `special.${index}.remove`))) continue;
    const row = specialHourRow(
      Object.fromEntries(
        specialHourFields.map((field) => [field, formText(formData, doc.id, `special.${index}.${field}`)]),
      ),
    );
    if (specialHourFields.some((field) => row[field])) rows.push(row);
  }
  return rows;
}

function normalizedLinks(doc: LocationDocument) {
  return Object.fromEntries(linkFields.map((field) => [field, cleanText(doc.externalLinks?.[field])]));
}

function normalizedMissionIds(doc: LocationDocument): string[] {
  const selected = new Set(
    (doc.hiddenMissionIds ?? [])
      .map((row) => cleanText(row?.missionId))
      .filter(Boolean),
  );

  return LOCATION_MISSION_OPTIONS
    .map((option) => option.value)
    .filter((missionId) => selected.has(missionId));
}

function buildSubmittedData(
  formData: FormData,
  doc: LocationDocument,
  canEditProtectedLinks: boolean,
  hoursOnly: boolean,
) {
  const address = Object.fromEntries(
    textFields.map((field) => [field, formText(formData, doc.id, `address.${field}`)]),
  );
  const hours = Object.fromEntries(
    LOCATION_HOUR_DAYS.map((day) => [
      day.name,
      {
        label: formText(formData, doc.id, `hours.${day.name}.label`),
        open: formText(formData, doc.id, `hours.${day.name}.open`),
        close: formText(formData, doc.id, `hours.${day.name}.close`),
      },
    ]),
  );
  const specialHours = submittedSpecialHours(formData, doc);

  // Venue managers edit hours only; the CMS ignores their other fields.
  if (hoursOnly) return { hours, specialHours } as Record<string, unknown>;

  const hiddenMissionIds = LOCATION_MISSION_OPTIONS
    .filter((option) => formData.has(inputName(doc.id, `mission.${option.value}`)))
    .map((option) => ({ missionId: option.value }));
  const data: Record<string, unknown> = {
    address,
    hiddenMissionIds,
    hours,
    published: formData.has(inputName(doc.id, 'published')),
    specialHours,
  };

  if (canEditProtectedLinks) {
    data.externalLinks = Object.fromEntries(
      linkFields.map((field) => [field, formText(formData, doc.id, `externalLinks.${field}`)]),
    );
  }

  return data;
}

function locationChanged(
  doc: LocationDocument,
  data: Record<string, unknown>,
  canEditProtectedLinks: boolean,
): boolean {
  const current: Record<string, unknown> = {
    address: normalizedAddress(doc),
    hiddenMissionIds: normalizedMissionIds(doc).map((missionId) => ({ missionId })),
    hours: normalizedHours(doc),
    published: doc.published === true,
    specialHours: normalizedSpecialHours(doc),
    ...(canEditProtectedLinks ? { externalLinks: normalizedLinks(doc) } : {}),
  };
  // Compare only the fields this user submitted (venue managers send hours only).
  const compared = Object.fromEntries(Object.keys(data).map((key) => [key, current[key]]));

  return JSON.stringify(compared) !== JSON.stringify(data);
}

async function saveBulkLocations(formData: FormData) {
  'use server';

  const { payload, user } = await requireCmsUser('/locations/bulk');
  const submittedIds = formData
    .getAll('locationId')
    .map(cleanText)
    .filter(Boolean);

  if (!submittedIds.length) {
    redirect('/locations/bulk?status=no-locations');
  }

  const found = await payload
    .find({
      collection: 'location-details' as never,
      depth: 0,
      limit: submittedIds.length,
      overrideAccess: false,
      sort: 'locationSlug',
      user,
      where: {
        id: {
          in: submittedIds,
        },
      },
    })
    .catch((error: unknown) => {
      console.error('[locations] bulk lookup failed', error);
      redirect('/locations/bulk?status=lookup-failed');
    });
  const docs = found.docs as unknown as LocationDocument[];

  if (docs.length !== new Set(submittedIds).size) {
    redirect('/locations/bulk?status=location-mismatch');
  }

  const canEditProtectedLinks = user.role === 'admin';
  const hoursOnly = isVenueManager(user);
  const updates = docs
    .map((doc) => ({
      data: buildSubmittedData(formData, doc, canEditProtectedLinks, hoursOnly),
      doc,
    }))
    .filter(({ data, doc }) => locationChanged(doc, data, canEditProtectedLinks));

  if (!updates.length) {
    redirect('/locations/bulk?status=no-changes');
  }

  const transactionID = await payload.db.beginTransaction().catch((error: unknown) => {
    console.error('[locations] bulk transaction failed to start', error);
    redirect('/locations/bulk?status=transaction-unavailable');
  });

  if (!transactionID) {
    redirect('/locations/bulk?status=transaction-unavailable');
  }

  try {
    for (const { data, doc } of updates) {
      await payload.update({
        collection: 'location-details' as never,
        data: data as never,
        id: doc.id,
        overrideAccess: false,
        req: {
          payload,
          transactionID,
          user,
        } as never,
        user,
      });
    }

    await payload.db.commitTransaction(transactionID);
  } catch (error) {
    await payload.db.rollbackTransaction(transactionID);
    console.error('[locations] bulk save failed', error);
    redirect('/locations/bulk?status=save-failed');
  }

  redirect(`/locations/bulk?status=saved&count=${updates.length}`);
}

function statusMessage(status: string | undefined, count: string | undefined) {
  if (status === 'saved') {
    const total = Number.parseInt(count || '', 10);
    const label = Number.isInteger(total) && total > 0 ? `${total} ${total === 1 ? 'location' : 'locations'}` : 'Your locations';
    return {
      body: `${label} saved. Changes go live at the next deploy.`,
      tone: 'success',
      title: 'Location changes saved',
    };
  }
  if (status === 'no-changes') {
    return {
      body: 'Nothing was different from what was already saved.',
      tone: 'neutral',
      title: 'No changes to save',
    };
  }
  if (status) {
    return {
      body: 'Nothing was saved. Check that required fields are filled and times use the 24-hour format (21:00), then try again.',
      tone: 'error',
      title: 'Changes not saved',
    };
  }
  return null;
}

function addressSummary(doc: LocationDocument): string {
  const parts = [
    cleanText(doc.address?.line1),
    cleanText(doc.address?.city),
    cleanText(doc.address?.state),
  ].filter(Boolean);

  return parts.length ? parts.join(', ') : 'No address yet';
}

export const metadata = {
  title: 'Venue hours and details - Time Mission CMS',
  robots: {
    follow: false,
    index: false,
  },
};

export default async function BulkLocationsPage({ searchParams }: PageProps) {
  const { payload, user } = await requireCmsUser('/locations/bulk');
  const params = await searchParams;
  const result = await payload.find({
    collection: 'location-details' as never,
    depth: 0,
    limit: 100,
    overrideAccess: false,
    sort: 'locationSlug',
    user,
  });
  const locations = result.docs as unknown as LocationDocument[];
  const canEditProtectedLinks = user.role === 'admin';
  const hoursOnly = isVenueManager(user);
  const message = statusMessage(params.status, params.count);
  // Dates already past still save as before; they are only shown dimmed.
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });

  return (
    <main className={styles.shell}>
      <CmsTopbar crumbs={[{ label: hoursOnly ? 'Your venue hours' : 'Venues' }]} user={user} />

      <PageIntro
        fact={hoursOnly ? undefined : { label: 'Venues', value: locations.length }}
        title={hoursOnly ? 'Your venue hours' : 'Venue hours and details'}
      >
        {hoursOnly
          ? 'Change weekly or holiday hours, then save. Time Mission checks every change before it goes live.'
          : 'Open a section to edit it, then save once at the bottom.'}
      </PageIntro>

      {message ? (
        <section
          className={`${styles.notice} ${styles[`notice_${message.tone}`]}`}
          role={message.tone === 'error' ? 'alert' : 'status'}
        >
          <strong>{message.title}</strong>
          <p>{message.body}</p>
        </section>
      ) : null}

      <form action={saveBulkLocations} className={styles.editor}>
        <div className={styles.locationList}>
          {locations.map((location) => {
            const hiddenMissionIds = new Set(normalizedMissionIds(location));

            return (
              <section className={styles.locationRow} key={location.id}>
                <input name="locationId" type="hidden" value={String(location.id)} />

                <div className={styles.locationIdentity}>
                  <h2>{location.title}</h2>
                  <p>{addressSummary(location)}</p>
                </div>

                {hoursOnly ? null : (
                  <div className={styles.quickGrid}>
                    <label className={styles.publishField}>
                      <input
                        defaultChecked={location.published === true}
                        name={inputName(location.id, 'published')}
                        type="checkbox"
                      />
                      <span>
                        <strong>Approved</strong>
                        <small>Goes live at the next deploy</small>
                      </span>
                    </label>

                    <label>
                      <span>Address line 1</span>
                      <input
                        defaultValue={cleanText(location.address?.line1)}
                        maxLength={160}
                        name={inputName(location.id, 'address.line1')}
                        placeholder="Street address"
                        type="text"
                      />
                    </label>
                    <label>
                      <span>Address line 2</span>
                      <input
                        defaultValue={cleanText(location.address?.line2)}
                        maxLength={120}
                        name={inputName(location.id, 'address.line2')}
                        placeholder="Suite, level, or unit"
                        type="text"
                      />
                    </label>
                    <label>
                      <span>City</span>
                      <input
                        defaultValue={cleanText(location.address?.city)}
                        maxLength={120}
                        name={inputName(location.id, 'address.city')}
                        required
                        type="text"
                      />
                    </label>
                    <label>
                      <span>State / province</span>
                      <input
                        defaultValue={cleanText(location.address?.state)}
                        maxLength={80}
                        name={inputName(location.id, 'address.state')}
                        type="text"
                      />
                    </label>
                    <label>
                      <span>ZIP / postal code</span>
                      <input
                        defaultValue={cleanText(location.address?.zip)}
                        maxLength={32}
                        name={inputName(location.id, 'address.zip')}
                        type="text"
                      />
                    </label>
                    <label>
                      <span>Country</span>
                      <input
                        defaultValue={cleanText(location.address?.country)}
                        maxLength={80}
                        name={inputName(location.id, 'address.country')}
                        required
                        type="text"
                      />
                    </label>
                  </div>
                )}

                <div className={styles.detailGrid}>
                  <details open={hoursOnly}>
                    <summary>
                      <span>Hours</span>
                      <small>Weekly schedule</small>
                    </summary>
                    <div className={styles.hoursTable}>
                      <div className={styles.hoursHead} aria-hidden="true">
                        <span>Day</span>
                        <span>Public label</span>
                        <span>Opens</span>
                        <span>Closes</span>
                      </div>
                      {LOCATION_HOUR_DAYS.map((day) => {
                        const hours = location.hours?.[day.name];
                        return (
                          <div className={styles.hoursRow} key={day.name}>
                            <strong>{day.label}</strong>
                            <label>
                              <span>Public label</span>
                              <input
                                defaultValue={cleanText(hours?.label)}
                                maxLength={80}
                                name={inputName(location.id, `hours.${day.name}.label`)}
                                placeholder="12pm – 9pm or Closed"
                                type="text"
                              />
                            </label>
                            <label>
                              <span>Opens</span>
                              <input
                                defaultValue={cleanText(hours?.open)}
                                inputMode="numeric"
                                maxLength={5}
                                name={inputName(location.id, `hours.${day.name}.open`)}
                                pattern="(?:[01]\d|2[0-3]):[0-5]\d"
                                placeholder="12:00"
                                type="text"
                              />
                            </label>
                            <label>
                              <span>Closes</span>
                              <input
                                defaultValue={cleanText(hours?.close)}
                                inputMode="numeric"
                                maxLength={5}
                                name={inputName(location.id, `hours.${day.name}.close`)}
                                pattern="(?:[01]\d|2[0-3]):[0-5]\d"
                                placeholder="21:00"
                                type="text"
                              />
                            </label>
                          </div>
                        );
                      })}
                    </div>
                  </details>

                  <details open={hoursOnly}>
                    <summary>
                      <span>Holiday and special hours</span>
                      <small>
                        {location.specialHours?.length
                          ? `${location.specialHours.length} ${location.specialHours.length === 1 ? 'date' : 'dates'}`
                          : 'None scheduled'}
                      </small>
                    </summary>
                    <input
                      name={inputName(location.id, 'special.count')}
                      type="hidden"
                      value={String((location.specialHours?.length ?? 0) + SPECIAL_HOUR_BLANK_ROWS)}
                    />
                    <p className={styles.specialHelp}>
                      These show above the weekly hours until the date passes. For a closed day, write Closed and leave
                      Opens and Closes blank. Fill in an empty row to add a date.
                    </p>
                    <p className={styles.specialHelp}>{HOURS_COPY_FORMATS}</p>
                    {(() => {
                      const english = untranslatedHoursCopy(location);
                      return english.length ? (
                        <p className={styles.specialHelp} role="note">
                          <strong>Shows in English on translated pages:</strong>{' '}
                          {english.map((value) => `"${value}"`).join(', ')}
                        </p>
                      ) : null;
                    })()}
                    <div className={styles.specialTable}>
                      <div className={`${styles.specialRow} ${styles.specialHead}`} aria-hidden="true">
                        <span>Date</span>
                        <span>Day name</span>
                        <span>Public label</span>
                        <span>Opens</span>
                        <span>Closes</span>
                        <span>Delete</span>
                      </div>
                      {[
                        ...normalizedSpecialHours(location),
                        ...Array.from({ length: SPECIAL_HOUR_BLANK_ROWS }, () => null),
                      ].map((row, rowIndex) => (
                        <div
                          className={`${styles.specialRow} ${row?.date && row.date.slice(0, 10) < today ? styles.specialPast : ''}`}
                          key={rowIndex}
                        >
                          <label>
                            <span>Date</span>
                            <input
                              defaultValue={row?.date || ''}
                              name={inputName(location.id, `special.${rowIndex}.date`)}
                              type="date"
                            />
                          </label>
                          <label>
                            <span>Day name</span>
                            <input
                              defaultValue={row?.name || ''}
                              maxLength={80}
                              name={inputName(location.id, `special.${rowIndex}.name`)}
                              placeholder="Christmas Eve, Dec 24"
                              type="text"
                            />
                          </label>
                          <label>
                            <span>Public label</span>
                            <input
                              defaultValue={row?.label || ''}
                              maxLength={80}
                              name={inputName(location.id, `special.${rowIndex}.label`)}
                              placeholder="11am - 8pm or Closed"
                              type="text"
                            />
                          </label>
                          <label>
                            <span>Opens</span>
                            <input
                              defaultValue={row?.open || ''}
                              inputMode="numeric"
                              maxLength={5}
                              name={inputName(location.id, `special.${rowIndex}.open`)}
                              pattern="(?:[01]\d|2[0-3]):[0-5]\d"
                              placeholder="11:00"
                              type="text"
                            />
                          </label>
                          <label>
                            <span>Closes</span>
                            <input
                              defaultValue={row?.close || ''}
                              inputMode="numeric"
                              maxLength={5}
                              name={inputName(location.id, `special.${rowIndex}.close`)}
                              pattern="(?:[01]\d|2[0-3]):[0-5]\d"
                              placeholder="20:00"
                              type="text"
                            />
                          </label>
                          {row ? (
                            <label className={styles.specialRemove}>
                              <input name={inputName(location.id, `special.${rowIndex}.remove`)} type="checkbox" />
                              <span>Delete</span>
                            </label>
                          ) : (
                            <span className={styles.specialRemove} aria-hidden="true" />
                          )}
                        </div>
                      ))}
                    </div>
                  </details>

                  {hoursOnly ? null : (
                    <details>
                      <summary>
                        <span>Unavailable missions</span>
                        <small>{hiddenMissionIds.size ? `${hiddenMissionIds.size} hidden` : 'All missions shown'}</small>
                      </summary>
                      <fieldset className={styles.missionGrid}>
                        <legend>Select missions to hide from this location</legend>
                        {LOCATION_MISSION_OPTIONS.map((option) => (
                          <label key={option.value}>
                            <input
                              defaultChecked={hiddenMissionIds.has(option.value)}
                              name={inputName(location.id, `mission.${option.value}`)}
                              type="checkbox"
                            />
                            <span>{option.label}</span>
                          </label>
                        ))}
                      </fieldset>
                    </details>
                  )}

                  {canEditProtectedLinks ? (
                    <details>
                      <summary>
                        <span>Booking links</span>
                        <small>Only admins can change these</small>
                      </summary>
                      <div className={styles.linkGrid}>
                        <label>
                          <span>Ticket booking URL</span>
                          <input
                            defaultValue={cleanText(location.externalLinks?.bookingUrl)}
                            maxLength={2048}
                            name={inputName(location.id, 'externalLinks.bookingUrl')}
                            placeholder="https://"
                            type="url"
                          />
                        </label>
                        <label>
                          <span>Roller checkout override</span>
                          <input
                            defaultValue={cleanText(location.externalLinks?.rollerCheckoutUrl)}
                            maxLength={2048}
                            name={inputName(location.id, 'externalLinks.rollerCheckoutUrl')}
                            placeholder="https://"
                            type="url"
                          />
                        </label>
                        <label>
                          <span>Gift card URL</span>
                          <input
                            defaultValue={cleanText(location.externalLinks?.giftCardUrl)}
                            maxLength={2048}
                            name={inputName(location.id, 'externalLinks.giftCardUrl')}
                            placeholder="https://"
                            type="url"
                          />
                        </label>
                        <label>
                          <span>Waiver URL</span>
                          <input
                            defaultValue={cleanText(location.externalLinks?.waiverUrl)}
                            maxLength={2048}
                            name={inputName(location.id, 'externalLinks.waiverUrl')}
                            placeholder="https://"
                            type="url"
                          />
                        </label>
                        <label className={styles.fullField}>
                          <span>External location page URL</span>
                          <input
                            defaultValue={cleanText(location.externalLinks?.externalUrl)}
                            maxLength={2048}
                            name={inputName(location.id, 'externalLinks.externalUrl')}
                            placeholder="https://"
                            type="url"
                          />
                        </label>
                      </div>
                    </details>
                  ) : null}
                </div>
              </section>
            );
          })}
        </div>

        <footer className={styles.saveBar}>
          <div>
            <strong>Save your changes</strong>
            <p>
              {hoursOnly
                ? 'Time Mission checks them before they go live.'
                : 'Only venues you changed are saved. If one has a problem, nothing is saved.'}
            </p>
          </div>
          <button type="submit">Save changes</button>
        </footer>
      </form>
    </main>
  );
}
