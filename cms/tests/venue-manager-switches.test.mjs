import { describe, expect, it } from 'vitest';

import { AnnouncementBanners } from '../collections/AnnouncementBanners.js';
import { BlogPosts } from '../collections/BlogPosts.js';
import { LocationDetails } from '../collections/LocationDetails.js';
import { Media } from '../collections/Media.js';
import { Users } from '../collections/Users.js';
import { pendingReviewCount } from '../lib/cms-deploy-gate.js';
import { venueManagerCan } from '../lib/venue-scope.js';

const manager = { collection: 'users', id: 7, role: 'venue_manager', venues: ['manassas'] };
const editor = { collection: 'users', id: 3, role: 'editor' };
const admin = { collection: 'users', id: 1, role: 'admin' };
const ownBanner = { targetScope: 'locations', targetLocations: [{ locationSlug: 'manassas' }], published: false };
const ownPost = { locationSlug: 'manassas', published: false };

function reqFor(user, stored = null) {
  return { user, payload: { find: async () => ({ docs: [{ id: 1 }] }), findByID: async () => stored } };
}

function fieldNamed(fields, name) {
  for (const field of fields) {
    if (field.name === name) return field;
    const nested = field.fields || field.tabs?.flatMap((tab) => tab.fields);
    const found = nested && fieldNamed(nested, name);
    if (found) return found;
  }
  return null;
}

async function allowed(fn, args) {
  const result = await fn(args);
  return result !== false && result != null;
}

describe('venue manager switches', () => {
  it('default to hours, announcements and blog on, booking links off', () => {
    expect(venueManagerCan(manager, 'hours')).toBe(true);
    expect(venueManagerCan(manager, 'announcements')).toBe(true);
    expect(venueManagerCan(manager, 'blog')).toBe(true);
    expect(venueManagerCan(manager, 'bookingLinks')).toBe(false);
    expect(venueManagerCan({ ...manager, canEditBookingLinks: true }, 'bookingLinks')).toBe(true);
    expect(venueManagerCan({ ...manager, canEditHours: false }, 'hours')).toBe(false);
    // Switches mean nothing for other roles.
    expect(venueManagerCan({ ...editor, canEditHours: true }, 'hours')).toBe(false);
  });

  it('are owner-only fields with the right defaults, shown only for venue managers', async () => {
    process.env.CMS_OWNER_EMAIL = 'owner@example.com';
    const expected = { canEditHours: true, canEditAnnouncements: true, canEditBlog: true, canEditBookingLinks: false };
    for (const [name, defaultValue] of Object.entries(expected)) {
      const field = fieldNamed(Users.fields, name);
      expect(field.defaultValue, name).toBe(defaultValue);
      expect(field.admin.condition({ role: 'venue_manager' }), name).toBe(true);
      expect(field.admin.condition({ role: 'editor' }), name).toBe(false);
      await expect(field.access.update({ req: reqFor({ ...manager, email: 'vm@example.com' }) }), name).resolves.toBe(false);
      await expect(field.access.update({ req: reqFor({ ...admin, email: 'owner@example.com' }) }), name).resolves.toBe(true);
    }
    delete process.env.CMS_OWNER_EMAIL;
  });

  it('turning hours off stops hours writes; booking links need their own switch', () => {
    const off = { ...manager, canEditHours: false };
    const linksOnly = { ...off, canEditBookingLinks: true };
    const hours = fieldNamed(LocationDetails.fields, 'hours');
    const special = fieldNamed(LocationDetails.fields, 'specialHours');
    const links = fieldNamed(LocationDetails.fields, 'externalLinks');
    const groupForms = fieldNamed(LocationDetails.fields, 'groupFormUrls');

    expect(LocationDetails.access.update({ req: reqFor(off) })).toBe(false);
    expect(LocationDetails.access.update({ req: reqFor(linksOnly) })).toEqual({ locationSlug: { in: ['manassas'] } });
    expect(hours.access.update({ req: reqFor(off) })).toBe(false);
    expect(special.access.update({ req: reqFor(off) })).toBe(false);
    expect(links.access.update({ req: reqFor(manager) })).toBe(false);
    expect(links.access.update({ req: reqFor(linksOnly) })).toBe(true);
    expect(links.access.update({ req: reqFor(admin) })).toBe(true);
    expect(links.access.update({ req: reqFor(editor) })).toBe(false);
    // Group inquiry destinations stay admin-only.
    expect(groupForms.access.update({ req: reqFor(linksOnly) })).toBe(false);
    // Read stays open so a manager still sees their venue.
    expect(LocationDetails.access.read({ req: reqFor(off) })).toEqual({ locationSlug: { in: ['manassas'] } });
  });

  it('a booking-link save is flagged for review like hours', () => {
    const guard = LocationDetails.hooks.beforeChange.at(-1);
    const data = { externalLinks: { waiverUrl: 'https://example.com/waiver' } };
    expect(
      guard({ data, operation: 'update', originalDoc: { locationSlug: 'manassas' }, req: reqFor({ ...manager, canEditBookingLinks: true }) }),
    ).toEqual({ ...data, needsReview: true });
  });

  it('announcements need the announcements switch', async () => {
    const off = { ...manager, canEditAnnouncements: false };
    expect(AnnouncementBanners.access.create({ req: reqFor(manager) })).toBe(true);
    expect(AnnouncementBanners.access.create({ req: reqFor(off) })).toBe(false);
    await expect(AnnouncementBanners.access.update({ id: 1, req: reqFor(off, ownBanner) })).resolves.toBe(false);
    await expect(AnnouncementBanners.access.delete({ id: 1, req: reqFor(off, ownBanner) })).resolves.toBe(false);
    await expect(AnnouncementBanners.access.update({ id: 1, req: reqFor(manager, ownBanner) })).resolves.toBe(true);
  });

  it('blog posts and image uploads need the blog switch', async () => {
    const off = { ...manager, canEditBlog: false };
    expect(BlogPosts.access.create({ req: reqFor(manager) })).toBe(true);
    expect(BlogPosts.access.create({ req: reqFor(off) })).toBe(false);
    expect(BlogPosts.access.update({ req: reqFor(off) })).toBe(false);
    await expect(BlogPosts.access.delete({ id: 1, req: reqFor(off, ownPost) })).resolves.toBe(false);
    expect(Media.access.create({ req: reqFor(manager) })).toBe(true);
    expect(Media.access.create({ req: reqFor(off) })).toBe(false);
  });
});

describe('an approved item keeps its live version while a change waits', () => {
  it('a venue manager edit to an approved banner stays approved and is flagged', () => {
    const guard = AnnouncementBanners.hooks.beforeChange.at(-1);
    const stored = { ...ownBanner, published: true };
    expect(guard({ data: { message: 'New text' }, operation: 'update', originalDoc: stored, req: reqFor(manager) })).toMatchObject({
      message: 'New text',
      needsReview: true,
      published: true,
    });
    // A draft stays a draft, even if the form sends published.
    expect(
      guard({ data: { published: true }, operation: 'update', originalDoc: ownBanner, req: reqFor(manager) }),
    ).toMatchObject({ needsReview: true, published: false });
  });

  it('a venue manager edit to an approved post keeps it approved and in the Press Room', () => {
    const guard = BlogPosts.hooks.beforeChange.at(-1);
    const stored = { locationSlug: 'manassas', published: true, showInPressRoom: true };
    expect(
      guard({ data: { title: 'New', published: false, showInPressRoom: false }, operation: 'update', originalDoc: stored, req: reqFor(manager) }),
    ).toMatchObject({ needsReview: true, published: true, showInPressRoom: true, title: 'New' });
  });

  it('deploys wait for flagged approved items in every venue-manager collection, not for flagged drafts', async () => {
    const seen = [];
    const flagged = { 'location-details': 0, 'announcement-banners': 1, 'blog-posts': 2 };
    const payload = {
      count: async ({ collection, where }) => {
        seen.push({ collection, where });
        return { totalDocs: flagged[collection] ?? 0 };
      },
      findGlobal: async () => ({ showLocalFacts: true }),
    };
    await expect(pendingReviewCount({ payload })).resolves.toBe(3);
    expect(seen.map((entry) => entry.collection).sort()).toEqual([
      'announcement-banners',
      'blog-posts',
      'local-facts',
      'local-group-pages',
      'location-details',
    ]);
    for (const { where } of seen) {
      expect(where).toEqual({ and: [{ needsReview: { equals: true } }, { published: { equals: true } }] });
    }
  });

  it('hidden local facts do not hold up deploys', async () => {
    const seen = [];
    const payload = {
      count: async ({ collection }) => {
        seen.push(collection);
        return { totalDocs: collection === 'local-facts' ? 4 : 0 };
      },
      findGlobal: async () => ({ showLocalFacts: false }),
    };
    await expect(pendingReviewCount({ payload })).resolves.toBe(0);
    expect(seen).not.toContain('local-facts');
  });
});

// Venue managers can change only hours/links, local facts, announcements, blog
// posts and image uploads. Page copy and every other collection stay closed, so new
// collections must be opened to them deliberately.
describe('venue managers cannot change page copy or any other collection', () => {
  const ALLOWED = {
    'location-details': ['update'],
    'local-facts': ['update'],
    'announcement-banners': ['create', 'update', 'delete'],
    'blog-posts': ['create', 'update', 'delete'],
    media: ['create'],
    // Private answers and photos; the website never reads them.
    'event-info': ['create', 'update'],
    'event-info-photos': ['create', 'delete'],
  };
  const everythingOn = { ...manager, canEditBookingLinks: true, canEditEventInfo: true, canEditLocalFacts: true, canDeploy: true };
  const everythingOff = {
    ...manager,
    canEditAnnouncements: false,
    canEditBlog: false,
    canEditBookingLinks: false,
    canEditHours: false,
    canEditLocalFacts: false,
  };

  it('enumerates every collection in the CMS', async () => {
    // Loading the config needs these set; nothing connects to a database here.
    process.env.PAYLOAD_SECRET ||= 'x'.repeat(40);
    process.env.DATABASE_URL ||= 'postgres://localhost/unused';
    const { default: config } = await import('../payload.config.ts');
    const resolved = await config;
    const slugs = resolved.collections.map((collection) => collection.slug);
    expect(slugs).toEqual(expect.arrayContaining(['landings', 'site-pages', 'users', 'user-invites', 'cms-deploys', 'local-facts']));

    // Payload's own bookkeeping (document locks, preferences, migrations) is
    // open to every signed-in user by design and holds no website content.
    const content = resolved.collections.filter((collection) => !collection.slug.startsWith('payload-'));
    expect(content.length).toBeGreaterThanOrEqual(10);

    for (const collection of content) {
      for (const operation of ['create', 'update', 'delete']) {
        const fn = collection.access?.[operation];
        if (!fn) continue;
        const stored = collection.slug === 'announcement-banners' ? ownBanner : ownPost;
        const withAll = await allowed(fn, { id: 1, req: reqFor(everythingOn, stored) });
        const withNone = await allowed(fn, { id: 1, req: reqFor(everythingOff, stored) });
        const expected = (ALLOWED[collection.slug] || []).includes(operation);
        expect(withAll, `${collection.slug} ${operation} with every switch on`).toBe(expected);
        expect(withNone, `${collection.slug} ${operation} with every switch off`).toBe(false);
      }
    }
  });
});
