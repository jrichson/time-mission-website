import fs from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { areaIsOn, VENUE_AREAS, venueAreaValues } from '../lib/venue-areas';

function form(entries: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(entries)) data.append(key, value);
  return data;
}

describe('People and access venue manager ticks', () => {
  it('saves exactly what was ticked on a venue manager row', () => {
    const data = form({ 'user:7:areas': '1', 'user:7:canEditHours': 'on', 'user:7:canEditBookingLinks': 'on' });
    expect(venueAreaValues(data, '7', 'venue_manager')).toEqual({
      canEditAnnouncements: false,
      canEditBlog: false,
      canEditBookingLinks: true,
      canEditEventInfo: false,
      canEditGroupPages: false,
      canEditHours: true,
      canEditLocalFacts: false,
    });
  });

  it('saves the defaults when the row had no ticks or is not a venue manager', () => {
    const defaults = {
      canEditAnnouncements: true,
      canEditBlog: true,
      canEditBookingLinks: false,
      canEditEventInfo: false,
      canEditGroupPages: false,
      canEditHours: true,
      canEditLocalFacts: false,
    };
    // Just switched to venue manager in this save: no ticks were on the form.
    expect(venueAreaValues(form({}), '7', 'venue_manager')).toEqual(defaults);
    // Editors and admins: ticks are ignored even if sent.
    expect(venueAreaValues(form({ 'user:3:areas': '1' }), '3', 'editor')).toEqual(defaults);
  });

  it('shows unset switches with their defaults', () => {
    const [hours, , , links] = VENUE_AREAS;
    expect(areaIsOn({}, hours)).toBe(true);
    expect(areaIsOn({ canEditHours: false }, hours)).toBe(false);
    expect(areaIsOn({}, links)).toBe(false);
    expect(areaIsOn({ canEditBookingLinks: true }, links)).toBe(true);
  });
});

describe('People and access save', () => {
  it('saves the ticks with role, venues and deploy access', () => {
    const page = fs.readFileSync(path.resolve(__dirname, '../app/access/page.tsx'), 'utf8');
    expect(page).toContain('...venueAreaValues(formData, id, role)');
    expect(page).toContain("canDeploy: role !== 'editor' && formData.has(userKey(id, 'canDeploy'))");
    expect(page).toContain("cmsUser.role === VENUE_MANAGER_ROLE");
  });
});
