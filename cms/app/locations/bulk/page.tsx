import { redirect } from 'next/navigation';

import {
  LOCATION_HOUR_DAYS,
  LOCATION_MISSION_OPTIONS,
} from '../../../lib/location-details-options.js';
import { CmsTopbar, PageIntro } from '../../../components/CmsChrome';
import { requireCmsUser, requireVenueArea } from '../../../lib/cms-auth';
import { HOURS_COPY_FORMATS, untranslatedHoursCopy } from '../../../lib/hours-copy-check';
import { dayNameFromDate, isAutomaticLabel, labelFromTimes, resolveHoursLabel } from '../../../lib/hours-labels';
import { fieldElementId, firstPayloadError, rowErrorFromParams, rowErrorQuery, type RowError } from '../../../lib/row-errors';
import { BulkFormGuard } from '../../../components/BulkFormGuard';
import { isVenueManager, venueManagerCan } from '../../../lib/venue-scope.js';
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
    field?: string;
    message?: string;
    row?: string;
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

type SubmittedSpecialRow = { formIndex: number; row: SpecialHourRow };

// Existing rows keep their order; a row marked Delete or left fully blank is dropped.
function submittedSpecialHours(formData: FormData, doc: LocationDocument, errors: RowError[]): SubmittedSpecialRow[] {
  const count = Number.parseInt(formText(formData, doc.id, 'special.count'), 10) || 0;
  const saved = normalizedSpecialHours(doc);
  const rows: SubmittedSpecialRow[] = [];
  for (let index = 0; index < Math.min(count, 64); index += 1) {
    if (formData.has(inputName(doc.id, `special.${index}.remove`))) continue;
    const row = specialHourRow(
      Object.fromEntries(
        specialHourFields.map((field) => [field, formText(formData, doc.id, `special.${index}.${field}`)]),
      ),
    );
    if (!specialHourFields.some((field) => row[field])) continue;

    const previous = saved[index];
    const resolved = resolveHoursLabel(
      { close: row.close || '', label: row.label || '', open: row.open || '' },
      previous ? { close: previous.close || '', label: previous.label || '', open: previous.open || '' } : null,
    );
    row.label = resolved.label;
    if (!row.name && row.date) row.name = dayNameFromDate(row.date);
    const error = resolved.error
      ? { field: `special.${index}.${resolved.error.field}`, message: resolved.error.message }
      : !row.date
        ? { field: `special.${index}.date`, message: 'Add the date.' }
        : !row.label
          ? { field: `special.${index}.label`, message: 'Add opening and closing times, or write Closed.' }
          : null;
    if (error) errors.push({ ...error, row: String(doc.id) });
    rows.push({ formIndex: index, row });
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

type VenueManagerScope = { hours: boolean; links: boolean } | null;

function venueManagerScope(user: unknown): VenueManagerScope {
  if (!isVenueManager(user)) return null;
  return { hours: venueManagerCan(user, 'hours'), links: venueManagerCan(user, 'bookingLinks') };
}

function submittedLinks(formData: FormData, doc: LocationDocument) {
  return Object.fromEntries(linkFields.map((field) => [field, formText(formData, doc.id, `externalLinks.${field}`)]));
}

function buildSubmittedData(
  formData: FormData,
  doc: LocationDocument,
  canEditProtectedLinks: boolean,
  venueManager: VenueManagerScope,
) {
  const errors: RowError[] = [];
  // Venue managers send only the areas the owner switched on for them.
  if (venueManager && !venueManager.hours) {
    const data: Record<string, unknown> = venueManager.links ? { externalLinks: submittedLinks(formData, doc) } : {};
    return { data, errors, specialFormIndex: [] as number[] };
  }
  const address = Object.fromEntries(
    textFields.map((field) => [field, formText(formData, doc.id, `address.${field}`)]),
  );
  const savedHours = normalizedHours(doc) as Record<string, { close: string; label: string; open: string }>;
  const hours = Object.fromEntries(
    LOCATION_HOUR_DAYS.map((day) => {
      const submitted = {
        label: formText(formData, doc.id, `hours.${day.name}.label`),
        open: formText(formData, doc.id, `hours.${day.name}.open`),
        close: formText(formData, doc.id, `hours.${day.name}.close`),
      };
      const resolved = resolveHoursLabel(submitted, savedHours[day.name]);
      if (resolved.error) {
        errors.push({
          field: `hours.${day.name}.${resolved.error.field}`,
          message: `${day.label}: ${resolved.error.message}`,
          row: String(doc.id),
        });
      }
      return [day.name, { ...submitted, label: resolved.label }];
    }),
  );
  const specialRows = submittedSpecialHours(formData, doc, errors);
  const specialHours = specialRows.map(({ row }) => row);
  // Payload reports errors by saved position; the form names rows by their on-screen position.
  const specialFormIndex = specialRows.map(({ formIndex }) => formIndex);

  if (venueManager) {
    const data: Record<string, unknown> = { hours, specialHours };
    if (venueManager.links) data.externalLinks = submittedLinks(formData, doc);
    return { data, errors, specialFormIndex };
  }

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

  if (!address.city) errors.push({ field: 'address.city', message: 'Add the city.', row: String(doc.id) });
  if (!address.country) errors.push({ field: 'address.country', message: 'Add the country.', row: String(doc.id) });

  if (canEditProtectedLinks) {
    data.externalLinks = submittedLinks(formData, doc);
  }

  return { data, errors, specialFormIndex };
}

function locationChanged(doc: LocationDocument, data: Record<string, unknown>): boolean {
  const current: Record<string, unknown> = {
    address: normalizedAddress(doc),
    externalLinks: normalizedLinks(doc),
    hiddenMissionIds: normalizedMissionIds(doc).map((missionId) => ({ missionId })),
    hours: normalizedHours(doc),
    published: doc.published === true,
    specialHours: normalizedSpecialHours(doc),
  };
  // Compare only the fields this user submitted (venue managers send hours only).
  const compared = Object.fromEntries(Object.keys(data).map((key) => [key, current[key]]));

  return JSON.stringify(compared) !== JSON.stringify(data);
}

async function saveBulkLocations(formData: FormData) {
  'use server';

  const { payload, user } = await requireCmsUser('/locations/bulk');
  requireVenueArea(user, 'hours', 'bookingLinks');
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

  const venueManager = venueManagerScope(user);
  const canEditProtectedLinks = user.role === 'admin' || Boolean(venueManager?.links);
  const built = docs.map((doc) => ({ doc, ...buildSubmittedData(formData, doc, canEditProtectedLinks, venueManager) }));
  const updates = built.filter(({ data, doc }) => Object.keys(data).length > 0 && locationChanged(doc, data));
  const firstError = updates.flatMap(({ errors }) => errors)[0];

  if (firstError) {
    redirect(`/locations/bulk?${rowErrorQuery(firstError)}`);
  }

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

  let failure: RowError | null = null;
  for (const { data, doc, specialFormIndex } of updates) {
    try {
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
    } catch (error) {
      console.error('[locations] bulk save failed', error);
      const reported = firstPayloadError(error);
      // specialHours.<saved position>.<field> -> special.<form position>.<field>
      const field = reported?.path
        .replace(/^specialHours\.(\d+)\./, (_, index) => `special.${specialFormIndex[Number(index)] ?? index}.`)
        .replace(/^externalLinks\./, 'externalLinks.');
      failure = {
        field: field || '',
        message: reported?.message || 'This venue could not be saved. Check its fields and try again.',
        row: String(doc.id),
      };
      break;
    }
  }

  if (failure) {
    await payload.db.rollbackTransaction(transactionID);
    redirect(`/locations/bulk?${rowErrorQuery(failure)}`);
  }

  try {
    await payload.db.commitTransaction(transactionID);
  } catch (error) {
    await payload.db.rollbackTransaction(transactionID);
    console.error('[locations] bulk commit failed', error);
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
  requireVenueArea(user, 'hours', 'bookingLinks');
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
  const venueManager = venueManagerScope(user);
  const canEditProtectedLinks = user.role === 'admin' || Boolean(venueManager?.links);
  // Venue managers see only their venue's hours and/or links, never address or missions.
  const hoursOnly = Boolean(venueManager);
  const showHours = !venueManager || venueManager.hours;
  const venueTitle = !venueManager
    ? 'Venue hours and details'
    : !showHours
      ? 'Your venue booking links'
      : canEditProtectedLinks
        ? 'Your venue hours and links'
        : 'Your venue hours';
  const error = rowErrorFromParams(params);
  const message = error ? null : statusMessage(params.status, params.count);
  const errorLocation = error ? locations.find((location) => String(location.id) === error.row) : undefined;
  const errorFieldName = error && errorLocation ? inputName(errorLocation.id, error.field) : '';
  const errorTargetId = error && errorLocation ? fieldElementId('location', error.row, error.field) : '';
  const errorIn = (location: LocationDocument, prefix: string) =>
    error?.row === String(location.id) && error.field.startsWith(prefix);
  // Dates already past still save as before; they are only shown dimmed.
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });

  return (
    <main className={styles.shell}>
      <CmsTopbar crumbs={[{ label: venueTitle }]} user={user} />

      <PageIntro
        fact={hoursOnly ? undefined : { label: 'Venues', value: locations.length }}
        title={venueTitle}
      >
        {hoursOnly
          ? 'Make your changes, then save. Time Mission checks every change before it goes live, and the website keeps the current version until then.'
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

      {error ? (
        <section className={`${styles.notice} ${styles.notice_error}`} id="form-errors" role="alert" tabIndex={-1}>
          <strong>Nothing was saved. One entry needs fixing.</strong>
          <p>
            {errorLocation ? `${errorLocation.title}: ` : ''}
            {errorTargetId ? <a href={`#${errorTargetId}`}>{error.message}</a> : error.message}
          </p>
        </section>
      ) : null}

      <BulkFormGuard
        errorFieldName={errorFieldName}
        errorMessage={error?.message || ''}
        errorTargetId={errorTargetId}
        formId="bulk-locations"
        kind="hours"
      />

      <form action={saveBulkLocations} className={styles.editor} id="bulk-locations" noValidate>
        <div className={styles.locationList}>
          {locations.map((location) => {
            const hiddenMissionIds = new Set(normalizedMissionIds(location));

            return (
              <section
                className={`${styles.locationRow} ${error?.row === String(location.id) ? styles.rowInvalid : ''}`}
                key={location.id}
              >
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
                  {showHours ? (
                  <>
                  <details open={hoursOnly || errorIn(location, 'hours.')}>
                    <summary>
                      <span>Hours</span>
                      <small>Weekly schedule</small>
                    </summary>
                    <div className={styles.hoursTable}>
                      <div className={styles.hoursHead} aria-hidden="true">
                        <span>Day</span>
                        <span>Opens</span>
                        <span>Closes</span>
                        <span>Shown on the website (leave blank to use the times)</span>
                      </div>
                      {LOCATION_HOUR_DAYS.map((day) => {
                        const hours = location.hours?.[day.name];
                        const generated = labelFromTimes(hours?.open, hours?.close);
                        const automatic = isAutomaticLabel(hours?.label, hours?.open, hours?.close);
                        return (
                          <div className={styles.hoursRow} key={day.name}>
                            <strong>{day.label}</strong>
                            <label>
                              <span>{day.label} opens</span>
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
                              <span>{day.label} closes</span>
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
                            <label className={styles.hoursLabel}>
                              <span>{day.label}: shown on the website (leave blank to use the times)</span>
                              <input
                                data-hours-label=""
                                defaultValue={automatic ? '' : cleanText(hours?.label)}
                                maxLength={80}
                                name={inputName(location.id, `hours.${day.name}.label`)}
                                placeholder={generated || 'Closed'}
                                type="text"
                              />
                            </label>
                          </div>
                        );
                      })}
                    </div>
                  </details>

                  <details open={hoursOnly || errorIn(location, 'special.')}>
                    <summary>
                      <span>Holiday and special hours</span>
                      <small>
                        {(() => {
                          const upcomingCount = (location.specialHours ?? []).filter(
                            (row) => !(row?.date && row.date.slice(0, 10) < today),
                          ).length;
                          return upcomingCount
                            ? `${upcomingCount} upcoming ${upcomingCount === 1 ? 'date' : 'dates'}`
                            : 'None upcoming';
                        })()}
                      </small>
                    </summary>
                    <input
                      name={inputName(location.id, 'special.count')}
                      type="hidden"
                      value={String((location.specialHours?.length ?? 0) + SPECIAL_HOUR_BLANK_ROWS)}
                    />
                    <p className={styles.specialHelp}>
                      These show above the weekly hours until the date passes. Enter the times, or write Closed for a
                      closed day. Fill in an empty row to add a date.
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
                    {(() => {
                      const rows = [
                        ...normalizedSpecialHours(location).map((row, rowIndex) => ({ row, rowIndex })),
                        ...Array.from({ length: SPECIAL_HOUR_BLANK_ROWS }, (_, offset) => ({
                          row: null,
                          rowIndex: (location.specialHours?.length ?? 0) + offset,
                        })),
                      ];
                      const isPast = (row: SpecialHourRow | null) => Boolean(row?.date && row.date.slice(0, 10) < today);
                      const upcoming = rows.filter(({ row }) => !isPast(row));
                      const past = rows.filter(({ row }) => isPast(row));
                      const head = (
                        <div className={`${styles.specialRow} ${styles.specialHead}`} aria-hidden="true">
                          <span>Date</span>
                          <span>Day name</span>
                          <span>Opens</span>
                          <span>Closes</span>
                          <span>Shown on the website</span>
                          <span>Delete</span>
                        </div>
                      );
                      const renderRow = ({ row, rowIndex }: { row: SpecialHourRow | null; rowIndex: number }) => {
                        const generated = labelFromTimes(row?.open, row?.close);
                        const automatic = isAutomaticLabel(row?.label, row?.open, row?.close);
                        return (
                          <div className={styles.specialRow} key={rowIndex}>
                            <label>
                              <span>Date</span>
                              <input
                                defaultValue={row?.date || ''}
                                name={inputName(location.id, `special.${rowIndex}.date`)}
                                type="date"
                              />
                            </label>
                            <label>
                              <span>Day name (leave blank to use the date)</span>
                              <input
                                defaultValue={row?.name || ''}
                                maxLength={80}
                                name={inputName(location.id, `special.${rowIndex}.name`)}
                                placeholder={row ? 'Christmas Eve, Dec 24' : 'Christmas Eve, or leave blank'}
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
                            <label>
                              <span>Shown on the website (leave blank to use the times)</span>
                              <input
                                data-hours-label=""
                                defaultValue={automatic ? '' : row?.label || ''}
                                maxLength={80}
                                name={inputName(location.id, `special.${rowIndex}.label`)}
                                placeholder={generated || 'Closed'}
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
                        );
                      };
                      return (
                        <>
                          <div className={styles.specialTable}>
                            {head}
                            {upcoming.map(renderRow)}
                          </div>
                          {past.length ? (
                            <details className={styles.pastDates} open={Boolean(error?.row === String(location.id) && past.some(({ rowIndex }) => error.field.startsWith(`special.${rowIndex}.`)))}>
                              <summary>Past dates ({past.length})</summary>
                              <p className={styles.specialHelp}>These dates have passed and no longer show on the website. They are kept so nothing is lost.</p>
                              <div className={styles.specialTable}>
                                {head}
                                {past.map(renderRow)}
                              </div>
                            </details>
                          ) : null}
                        </>
                      );
                    })()}
                  </details>

                  </>
                  ) : null}

                  {hoursOnly ? null : (
                    <details open={errorIn(location, 'mission.')}>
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
                    <details open={(hoursOnly && !showHours) || errorIn(location, 'externalLinks.')}>
                      <summary>
                        <span>Booking links</span>
                        <small>{hoursOnly ? 'Time Mission checks link changes before they go live' : 'Admins, and venue managers you allow'}</small>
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
