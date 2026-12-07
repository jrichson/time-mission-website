import { describe, expect, it } from 'vitest';

import { announcementHasEnded, announcementRowError, safeAnnouncementLink } from '../cms/lib/announcement-checks';
import { fieldElementId, firstPayloadError, rowErrorFromParams, rowErrorQuery } from '../cms/lib/row-errors';

const blank = { endsAt: '', linkUrl: '', message: '', startsAt: '', title: '' };

describe('bulk form errors point at one row and field', () => {
  it('round-trips a row error through the page address', () => {
    const query = rowErrorQuery({ field: 'hours.mon.label', message: 'Monday: check this', row: '12' });
    const params = Object.fromEntries(new URLSearchParams(query));
    expect(rowErrorFromParams(params)).toEqual({ field: 'hours.mon.label', message: 'Monday: check this', row: '12' });
  });

  it('ignores malformed error addresses', () => {
    expect(rowErrorFromParams({ status: 'invalid', row: '../x' })).toBeNull();
    expect(rowErrorFromParams({ status: 'saved', row: '1' })).toBeNull();
    expect(rowErrorFromParams({ status: 'invalid', row: '1', field: 'a b"' })?.field).toBe('');
  });

  it('reads the field from a Payload validation error', () => {
    const error = { data: { errors: [{ message: 'Use YYYY-MM-DD', path: 'specialHours.2.date' }] } };
    expect(firstPayloadError(error)).toEqual({ message: 'Use YYYY-MM-DD', path: 'specialHours.2.date' });
    expect(firstPayloadError(new Error('boom'))).toBeNull();
  });

  it('makes element ids safe', () => {
    expect(fieldElementId('location', '3', 'special.1.label')).toBe('location-3-special-1-label');
  });
});

describe('announcement row checks', () => {
  it('skips an untouched new row', () => {
    expect(announcementRowError('new', blank)).toBeNull();
  });

  it('names the missing field', () => {
    expect(announcementRowError('5', { ...blank, message: 'Hi' })?.field).toBe('title');
    expect(announcementRowError('5', { ...blank, title: 'Sale' })).toMatchObject({ field: 'message' });
  });

  it('checks links and date order', () => {
    const row = { ...blank, message: 'Hi', title: 'Sale' };
    expect(announcementRowError('5', { ...row, linkUrl: 'http://x.com' })?.field).toBe('linkUrl');
    expect(announcementRowError('5', { ...row, linkUrl: '/manassas' })).toBeNull();
    expect(announcementRowError('5', { ...row, endsAt: '2026-01-01', startsAt: '2026-02-01' })?.field).toBe('endsAt');
    expect(announcementRowError('5', { ...row, endsAt: '2026-02-01', startsAt: '2026-02-01' })).toBeNull();
    expect(safeAnnouncementLink('https://user:pw@x.com')).toBe('');
  });

  it('knows when an announcement has ended', () => {
    const now = new Date('2026-12-01T12:00:00Z');
    expect(announcementHasEnded('2026-11-30T23:59:59.999Z', now)).toBe(true);
    expect(announcementHasEnded('2026-12-01T23:59:59.999Z', now)).toBe(false);
    expect(announcementHasEnded(null, now)).toBe(false);
  });
});
