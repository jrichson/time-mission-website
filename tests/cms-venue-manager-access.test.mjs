import { describe, expect, it } from 'vitest';

import { AnnouncementBanners } from '../cms/collections/AnnouncementBanners.js';
import { BlogPosts } from '../cms/collections/BlogPosts.js';
import { LocationDetails } from '../cms/collections/LocationDetails.js';
import { Media } from '../cms/collections/Media.js';
import { SitePages } from '../cms/collections/SitePages.js';
import { Landings } from '../cms/collections/Landings.js';
import { Users, canTriggerCmsDeploy } from '../cms/collections/Users.js';
import { managedVenues, venueWhere } from '../cms/lib/venue-scope.js';

const manager = { collection: 'users', id: 7, role: 'venue_manager', venues: ['manassas'] };
const unassigned = { collection: 'users', id: 8, role: 'venue_manager', venues: [] };
const editor = { collection: 'users', id: 3, role: 'editor' };

function reqFor(user, stored = null) {
  return {
    user,
    payload: {
      find: async () => ({ docs: [{ id: 1 }] }),
      findByID: async () => stored,
    },
  };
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

function bannerHook(name) {
  return AnnouncementBanners.hooks[name].at(-1);
}

describe('venue manager scope helpers', () => {
  it('reads venues only for venue managers', () => {
    expect(managedVenues(manager)).toEqual(['manassas']);
    expect(managedVenues({ ...editor, venues: ['manassas'] })).toEqual([]);
  });

  it('matches nothing when no venue is assigned', () => {
    expect(venueWhere(manager, 'locationSlug')).toEqual({ locationSlug: { in: ['manassas'] } });
    expect(venueWhere(unassigned, 'locationSlug')).toEqual({
      and: [{ id: { exists: true } }, { id: { exists: false } }],
    });
  });
});

describe('venue manager access', () => {
  it('opens the admin and deploys only when the owner grants it', async () => {
    expect(Users.access.admin({ req: reqFor(manager) })).toBe(true);
    await expect(canTriggerCmsDeploy({ req: reqFor(manager) })).resolves.toBe(false);
    await expect(canTriggerCmsDeploy({ req: reqFor({ ...manager, canDeploy: false }) })).resolves.toBe(false);
    await expect(canTriggerCmsDeploy({ req: reqFor({ ...manager, canDeploy: true }) })).resolves.toBe(true);
    // A venue manager with no venues assigned cannot deploy, even with the permission.
    await expect(canTriggerCmsDeploy({ req: reqFor({ ...unassigned, canDeploy: true }) })).resolves.toBe(false);
  });

  it('lets only the owner grant deploy permission', () => {
    const canDeploy = fieldNamed(Users.fields, 'canDeploy');
    expect(canDeploy.access.update).toBe(fieldNamed(Users.fields, 'role').access.update);
    expect(canDeploy.admin.condition({ role: 'venue_manager' })).toBe(true);
    expect(canDeploy.admin.condition({ role: 'admin' })).toBe(true);
    expect(canDeploy.admin.condition({ role: 'editor' })).toBe(false);
  });

  it('limits location details to assigned venues and hours', () => {
    expect(LocationDetails.access.read({ req: reqFor(manager) })).toEqual({ locationSlug: { in: ['manassas'] } });
    expect(LocationDetails.access.update({ req: reqFor(manager) })).toEqual({ locationSlug: { in: ['manassas'] } });
    expect(LocationDetails.access.create({ req: reqFor(manager) })).toBe(false);
    expect(LocationDetails.access.delete({ req: reqFor(manager) })).toBe(false);

    for (const name of ['title', 'published', 'address', 'hiddenMissionIds']) {
      expect(fieldNamed(LocationDetails.fields, name).access.update({ req: reqFor(manager) }), name).toBe(false);
      expect(fieldNamed(LocationDetails.fields, name).access.update({ req: reqFor(editor) }), name).toBe(true);
    }
    // Hours stay writable for venue managers unless the owner switches hours off.
    for (const name of ['hours', 'specialHours']) {
      expect(fieldNamed(LocationDetails.fields, name).access.update({ req: reqFor(manager) }), name).toBe(true);
      expect(fieldNamed(LocationDetails.fields, name).access.update({ req: reqFor(editor) }), name).toBe(true);
    }
  });

  it('flags a venue manager location save and refuses other venues', () => {
    const guard = LocationDetails.hooks.beforeChange.at(-1);
    const data = { hours: {} };

    expect(guard({ data, operation: 'update', originalDoc: { locationSlug: 'manassas' }, req: reqFor(manager) }))
      .toEqual({ hours: {}, needsReview: true });
    expect(() => guard({ data, operation: 'update', originalDoc: { locationSlug: 'boston' }, req: reqFor(manager) }))
      .toThrow(/venues assigned to you/);
    expect(guard({ data, operation: 'update', originalDoc: { locationSlug: 'boston' }, req: reqFor(editor) })).toBe(data);
  });

  it('keeps new announcements on the manager venues, unpublished', () => {
    const guard = bannerHook('beforeChange');
    const own = { targetScope: 'locations', targetLocations: [{ locationSlug: 'manassas' }], published: true };

    expect(guard({ data: own, operation: 'create', req: reqFor(manager) })).toMatchObject({
      needsReview: true,
      published: false,
    });
    expect(() => guard({ data: { targetScope: 'global' }, operation: 'create', req: reqFor(manager) })).toThrow();
    expect(() =>
      guard({
        data: { targetScope: 'locations', targetLocations: [{ locationSlug: 'manassas' }, { locationSlug: 'boston' }] },
        operation: 'create',
        req: reqFor(manager),
      }),
    ).toThrow();
    // Narrowing a shared banner to the manager's venue is still refused.
    expect(() =>
      guard({
        data: own,
        operation: 'update',
        originalDoc: { targetScope: 'locations', targetLocations: [{ locationSlug: 'manassas' }, { locationSlug: 'boston' }] },
        req: reqFor(manager),
      }),
    ).toThrow();
    expect(guard({ data: { targetScope: 'global' }, operation: 'create', req: reqFor(editor) })).toEqual({ targetScope: 'global' });
  });

  it('checks every target of a stored banner before an update or delete', async () => {
    const shared = { targetScope: 'locations', targetLocations: [{ locationSlug: 'manassas' }, { locationSlug: 'boston' }] };
    const own = { targetScope: 'locations', targetLocations: [{ locationSlug: 'manassas' }], published: false };

    await expect(AnnouncementBanners.access.update({ id: 1, req: reqFor(manager, shared) })).resolves.toBe(false);
    await expect(AnnouncementBanners.access.update({ id: 1, req: reqFor(manager, own) })).resolves.toBe(true);
    await expect(AnnouncementBanners.access.delete({ id: 1, req: reqFor(manager, own) })).resolves.toBe(true);
    await expect(
      AnnouncementBanners.access.delete({ id: 1, req: reqFor(manager, { ...own, published: true }) }),
    ).resolves.toBe(false);
    expect(fieldNamed(AnnouncementBanners.fields, 'published').access.update({ req: reqFor(manager) })).toBe(false);
    expect(fieldNamed(AnnouncementBanners.fields, 'priority').access.update({ req: reqFor(manager) })).toBe(false);
  });

  it('keeps new blog posts as unpublished drafts on the manager venues', async () => {
    const guard = BlogPosts.hooks.beforeChange.at(-1);

    expect(
      guard({ data: { locationSlug: 'manassas', published: true, showInPressRoom: true }, operation: 'create', req: reqFor(manager) }),
    ).toMatchObject({ needsReview: true, published: false, showInPressRoom: false });
    expect(() => guard({ data: { locationSlug: 'boston' }, operation: 'create', req: reqFor(manager) })).toThrow();
    expect(() => guard({ data: { locationSlug: null }, operation: 'create', req: reqFor(manager) })).toThrow();
    expect(() =>
      guard({ data: { locationSlug: 'boston' }, operation: 'update', originalDoc: { locationSlug: 'manassas' }, req: reqFor(manager) }),
    ).toThrow();

    expect(BlogPosts.access.read({ req: reqFor(manager) })).toEqual({ locationSlug: { in: ['manassas'] } });
    await expect(
      BlogPosts.access.delete({ id: 1, req: reqFor(manager, { locationSlug: 'manassas', published: true }) }),
    ).resolves.toBe(false);
    await expect(
      BlogPosts.access.delete({ id: 1, req: reqFor(manager, { locationSlug: 'manassas', published: false }) }),
    ).resolves.toBe(true);
    for (const name of ['published', 'showInPressRoom', 'robots']) {
      expect(fieldNamed(BlogPosts.fields, name).access.update({ req: reqFor(manager) }), name).toBe(false);
    }
  });

  it('lets venue managers upload images but not change the library or other content', () => {
    expect(Media.access.create({ req: reqFor(manager) })).toBe(true);
    expect(Media.access.update({ req: reqFor(manager) })).toBe(false);
    expect(Media.access.delete({ req: reqFor(manager) })).toBe(false);
    expect(SitePages.access.update({ req: reqFor(manager) })).toBe(false);
    expect(SitePages.access.create({ req: reqFor(manager) })).toBe(false);
    expect(Landings.access.create({ req: reqFor(manager) })).toBe(false);
    expect(Landings.access.update({ req: reqFor(manager) })).toBe(false);
  });

  it('lets only the owner assign roles and venues', async () => {
    process.env.CMS_OWNER_EMAIL = 'owner@example.com';
    const venuesField = fieldNamed(Users.fields, 'venues');
    await expect(venuesField.access.update({ req: reqFor(manager) })).resolves.toBe(false);
    await expect(
      venuesField.access.update({ req: reqFor({ collection: 'users', email: 'owner@example.com', id: 1, role: 'admin' }) }),
    ).resolves.toBe(true);
    delete process.env.CMS_OWNER_EMAIL;
  });
});
