import { describe, expect, it } from 'vitest';
import { translationPath } from '../scripts/lib/regional-html-routes.mjs';

describe('where a page looks up its translations', () => {
  it('uses the venue path on a group page that names the national page as canonical', () => {
    expect(translationPath({ outputFile: 'manassas/groups/birthdays.html', canonicalPath: '/groups/birthdays' })).toBe('/manassas/groups/birthdays');
    expect(translationPath({ outputFile: 'manassas/groups/index.html', canonicalPath: '/groups' })).toBe('/manassas/groups');
  });

  it('uses the canonical path everywhere else', () => {
    expect(translationPath({ outputFile: 'groups/birthdays.html', canonicalPath: '/groups/birthdays' })).toBe('/groups/birthdays');
    expect(translationPath({ outputFile: 'antwerp/about.html', canonicalPath: '/about' })).toBe('/about');
  });
});
