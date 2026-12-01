import { describe, expect, it } from 'vitest';

import { diffDocs, docTitle, isReviewCollection } from '../cms/lib/review-diff';
import { canReadHistory, stampEditor } from '../cms/lib/change-tracking.js';
import { canReview } from '../cms/lib/review-queue';

const richText = (text: string) => ({
  root: { type: 'root', children: [{ type: 'paragraph', children: [{ type: 'text', text }] }] },
});

describe('review diff', () => {
  it('lists only the location fields that changed, in plain language', () => {
    const before = {
      locationSlug: 'manassas',
      hours: { mon: { label: '10am - 9pm', open: '10:00', close: '21:00' } },
      specialHours: [],
      address: { line1: '1 Main St', city: 'Manassas' },
    };
    const after = {
      ...before,
      hours: { mon: { label: '11am - 8pm', open: '11:00', close: '20:00' } },
      specialHours: [{ date: '2026-12-24', name: 'Christmas Eve, Dec 24', label: 'Closed' }],
    };

    expect(diffDocs('location-details', before, after)).toEqual([
      { label: 'Monday hours', before: '10am - 9pm (10:00–21:00)', after: '11am - 8pm (11:00–20:00)' },
      { label: 'Holiday and special hours', before: '', after: '2026-12-24 Christmas Eve, Dec 24: Closed' },
    ]);
    expect(docTitle('location-details', after)).toBe('Manassas');
  });

  it('describes announcement audiences and blog text', () => {
    const banner = { title: 'Promo', message: 'Hi', targetScope: 'locations', targetLocations: [{ locationSlug: 'orland-park' }] };
    expect(diffDocs('announcement-banners', null, banner)).toEqual(
      expect.arrayContaining([{ label: 'Audience', before: '', after: 'Venues: Orland Park' }]),
    );

    const post = { title: 'News', slug: 'news', locationSlug: 'manassas', excerpt: richText('Old') };
    const changed = diffDocs('blog-posts', post, { ...post, excerpt: richText('New summary') });
    expect(changed).toEqual([{ label: 'Short summary', before: 'Old', after: 'New summary' }]);
  });

  it('accepts only the reviewed collections', () => {
    expect(isReviewCollection('blog-posts')).toBe(true);
    expect(isReviewCollection('users')).toBe(false);
  });
});

describe('edit history access', () => {
  const editor = { collection: 'users', id: 3, role: 'editor' };
  const manager = { collection: 'users', id: 7, role: 'venue_manager', venues: ['manassas'] };

  it('lets admins and editors, not venue managers, review and read history', () => {
    expect(canReview(editor)).toBe(true);
    expect(canReview(manager)).toBe(false);
    expect(canReadHistory({ req: { user: editor } })).toBe(true);
    expect(canReadHistory({ req: { user: manager } })).toBe(false);
  });

  it('stamps every save with the account that made it', () => {
    expect(stampEditor({ data: { hours: {} }, req: { user: manager } })).toEqual({ hours: {}, lastEditedBy: 7 });
    expect(stampEditor({ data: { hours: {} }, req: {} })).toEqual({ hours: {} });
  });
});
