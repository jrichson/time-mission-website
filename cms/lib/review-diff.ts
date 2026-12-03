// Plain-language before/after for the review queue and edit history. Each
// collection is flattened into labelled display strings; a change is any
// label whose text differs between two snapshots.
import { lexicalPlainText } from './blog-authoring';
import { FACT_LANGUAGES, TEXT_FACTS } from './local-facts.js';
import { groupPagePhoto } from './group-page-photos.js';
import { MAX_POINTS, MAX_QUESTIONS, groupPageLabel } from './local-group-pages.js';
import { LOCATION_DETAIL_OPTIONS, LOCATION_HOUR_DAYS } from './location-details-options.js';

export const REVIEW_COLLECTIONS = [
  'location-details',
  'local-facts',
  'local-group-pages',
  'announcement-banners',
  'blog-posts',
] as const;
export type ReviewCollection = (typeof REVIEW_COLLECTIONS)[number];

export const REVIEW_COLLECTION_LABELS: Record<ReviewCollection, string> = {
  'announcement-banners': 'Announcement',
  'blog-posts': 'Blog post',
  'local-facts': 'Local facts',
  'local-group-pages': 'Group page',
  'location-details': 'Venue hours and details',
};

/** One record per venue that always exists: approving never publishes, and reverting never deletes. */
export function isVenueRecordCollection(collection: ReviewCollection): boolean {
  return collection === 'location-details' || collection === 'local-facts';
}

export function isReviewCollection(value: unknown): value is ReviewCollection {
  return typeof value === 'string' && (REVIEW_COLLECTIONS as readonly string[]).includes(value);
}

type Doc = Record<string, unknown> | null | undefined;

export type FieldChange = {
  after: string;
  before: string;
  label: string;
};

const venueNames = new Map<string, string>(
  LOCATION_DETAIL_OPTIONS.map((option) => [option.value, option.label.replace('Time Mission ', '')]),
);

function text(value: unknown): string {
  if (value == null) return '';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  return String(value).trim();
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function rows(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? value.map(record) : [];
}

function venue(slug: unknown): string {
  const value = text(slug);
  return venueNames.get(value) || value;
}

function day(value: unknown): string {
  const hours = record(value);
  const label = text(hours.label);
  const times = [text(hours.open), text(hours.close)].filter(Boolean).join('–');
  if (!label && !times) return '';
  return times ? `${label || '(no label)'} (${times})` : label;
}

function dateOnly(value: unknown): string {
  const raw = text(value);
  if (!raw) return '';
  const date = new Date(raw);
  return Number.isFinite(date.getTime()) ? date.toISOString().slice(0, 10) : raw;
}

function locationFields(doc: Doc): Array<[string, string]> {
  const data = record(doc);
  const address = record(data.address);
  const links = record(data.externalLinks);
  return [
    ['Venue name (internal)', text(data.title)],
    ['Approved', text(data.published)],
    ...LOCATION_HOUR_DAYS.map((entry): [string, string] => [`${entry.label} hours`, day(record(data.hours)[entry.name])]),
    [
      'Holiday and special hours',
      rows(data.specialHours)
        .map((row) => `${text(row.date)} ${text(row.name)}: ${day(row)}`)
        .join('\n'),
    ],
    [
      'Address',
      ['line1', 'line2', 'city', 'state', 'zip', 'country'].map((key) => text(address[key])).filter(Boolean).join(', '),
    ],
    [
      'Hidden missions',
      rows(data.hiddenMissionIds)
        .map((row) => text(row.missionId))
        .join(', '),
    ],
    ...(['bookingUrl', 'rollerCheckoutUrl', 'giftCardUrl', 'waiverUrl', 'externalUrl'] as const).map(
      (key): [string, string] => [`Link: ${key}`, text(links[key])],
    ),
    [
      'Group form links',
      rows(data.groupFormUrls)
        .map((row) => `${text(row.formKey)} ${text(row.url)}`.trim())
        .join('\n'),
    ],
  ];
}

function localFactsFields(doc: Doc): Array<[string, string]> {
  const data = record(doc);
  const texts = TEXT_FACTS.flatMap(({ label, name }): Array<[string, string]> => {
    const group = record(data[name]);
    return [
      [label, text(group.text)],
      ...FACT_LANGUAGES.map(({ code, label: language }): [string, string] => [`${label} (${language})`, text(group[code])]),
    ];
  });
  return [
    ['Approved', text(data.published)],
    ['Landmark', text(data.landmark)],
    ['Inside the landmark', text(data.landmarkIsInside)],
    ...texts,
    [
      'Nearby towns and areas',
      rows(data.nearbyTowns)
        .map((row) => text(row.name))
        .filter(Boolean)
        .join(', '),
    ],
  ];
}

function translatedBox(label: string, group: unknown): Array<[string, string]> {
  const data = record(group);
  return [
    [label, text(data.text)],
    ...FACT_LANGUAGES.map(({ code, label: language }): [string, string] => [`${label} (${language})`, text(data[code])]),
  ];
}

function localGroupPageFields(doc: Doc): Array<[string, string]> {
  const data = record(doc);
  const points = rows(data.points);
  const questions = rows(data.questions);
  return [
    ['Approved', text(data.published)],
    ...translatedBox('Intro', data.intro),
    ...Array.from({ length: MAX_POINTS }, (_, index) => translatedBox(`Point ${index + 1}`, points[index]?.point)).flat(),
    ...Array.from({ length: MAX_QUESTIONS }, (_, index) => [
      ...translatedBox(`Question ${index + 1}`, questions[index]?.question),
      ...translatedBox(`Answer ${index + 1}`, questions[index]?.answer),
    ]).flat(),
    ['Hero photo', groupPagePhoto(data.heroPhoto)?.label ?? text(data.heroPhoto)],
    ['Largest group', text(data.maxGroupSize)],
  ];
}

function bannerAudience(data: Record<string, unknown>): string {
  if (data.targetScope === 'locations') {
    return `Venues: ${rows(data.targetLocations).map((row) => venue(row.locationSlug)).join(', ')}`;
  }
  if (data.targetScope === 'regions') {
    return `Regions: ${rows(data.targetRegions).map((row) => text(row.region)).join(', ')}`;
  }
  return 'All visitors';
}

function bannerFields(doc: Doc): Array<[string, string]> {
  const data = record(doc);
  return [
    ['Internal title', text(data.title)],
    ['Message', text(data.message)],
    ['Approved', text(data.published)],
    ['Audience', bannerAudience(data)],
    ['Starts', dateOnly(data.startsAt)],
    ['Ends', dateOnly(data.endsAt)],
    ['Link text', text(data.linkLabel)],
    ['Link destination', text(data.linkUrl)],
    ['Priority', text(data.priority)],
    ['Movement', text(data.tickerBehavior)],
  ];
}

function blogFields(doc: Doc): Array<[string, string]> {
  const data = record(doc);
  const seo = record(data.seo);
  const hero = data.heroMedia;
  return [
    ['Title', text(data.title)],
    ['Post URL', text(data.slug) ? `/blog/${text(data.slug)}` : ''],
    ['Venue', venue(data.locationSlug) || 'Company-wide'],
    ['Approved', text(data.published)],
    ['Press Room', text(data.showInPressRoom)],
    ['Publish date', dateOnly(data.publishDate)],
    ['Post type', text(data.postType)],
    ['Short summary', lexicalPlainText(data.excerpt)],
    ['Article', lexicalPlainText(data.body)],
    ['Source URL', text(data.externalUrl)],
    ['Hero image', text(hero && typeof hero === 'object' ? record(hero).id : hero)],
    ['Search title', text(seo.metaTitle)],
    ['Search description', text(seo.metaDescription)],
    ['Search visibility', text(seo.robots)],
    ['In sitemap', text(data.includeInSitemap)],
  ];
}

export function reviewFields(collection: ReviewCollection, doc: Doc): Array<[string, string]> {
  if (collection === 'location-details') return locationFields(doc);
  if (collection === 'local-facts') return localFactsFields(doc);
  if (collection === 'local-group-pages') return localGroupPageFields(doc);
  if (collection === 'announcement-banners') return bannerFields(doc);
  return blogFields(doc);
}

// Fields that changed between two snapshots. With no "before" (a new record),
// every field that has a value is listed.
export function diffDocs(collection: ReviewCollection, before: Doc, after: Doc): FieldChange[] {
  const previous = new Map(before ? reviewFields(collection, before) : []);
  return reviewFields(collection, after)
    .map(([label, value]) => ({ after: value, before: previous.get(label) ?? '', label }))
    .filter((change) => change.before !== change.after);
}

export function docTitle(collection: ReviewCollection, doc: Doc): string {
  const data = record(doc);
  if (collection === 'location-details') return venue(data.locationSlug) || text(data.title);
  if (collection === 'local-facts') return `${venue(data.locationSlug)} local facts`;
  if (collection === 'local-group-pages') return `${venue(data.locationSlug)} ${groupPageLabel(data.page).toLowerCase()} page`;
  return text(data.title) || 'Untitled';
}
