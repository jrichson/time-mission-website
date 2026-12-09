import { describe, expect, it } from 'vitest';

import {
  dayNameFromDate,
  formatTimeLabel,
  isAutomaticLabel,
  labelFromTimes,
  resolveHoursLabel,
  timesInLabel,
} from '../cms/lib/hours-labels';
import hoursCopy from '../cms/lib/hours-copy-i18n.js';

describe('hours labels written from the times', () => {
  it('uses the house style already on the site', () => {
    expect(labelFromTimes('11:00', '21:00')).toBe('11am - 9pm');
    expect(labelFromTimes('12:00', '00:00')).toBe('12pm - Midnight');
    expect(labelFromTimes('09:30', '01:00')).toBe('9:30am - 1am');
    expect(labelFromTimes('00:30', '12:45')).toBe('12:30am - 12:45pm');
    expect(formatTimeLabel('24:00')).toBe('');
    expect(labelFromTimes('11:00', '')).toBe('');
  });

  it('produces labels the translated sites can translate', () => {
    for (const [open, close] of [['11:00', '21:00'], ['12:00', '00:00'], ['09:30', '01:00']]) {
      expect(hoursCopy.translate(labelFromTimes(open, close), 'es')).not.toBeNull();
    }
  });

  it('reads the times a label states', () => {
    expect(timesInLabel('11am - 9pm')).toEqual({ open: '11:00', close: '21:00' });
    expect(timesInLabel('Noon - Midnight')).toEqual({ open: '12:00', close: '00:00' });
    expect(timesInLabel('Temporarily closed')).toBeNull();
  });

  it('knows a label the times produced from a custom one', () => {
    expect(isAutomaticLabel('12pm - 9pm', '12:00', '21:00')).toBe(true);
    expect(isAutomaticLabel('Noon - 9pm', '12:00', '21:00')).toBe(false);
  });

  it('fills a blank label from the times', () => {
    expect(resolveHoursLabel({ label: '', open: '10:00', close: '22:00' })).toEqual({ error: null, label: '10am - 10pm' });
    expect(resolveHoursLabel({ label: '', open: '', close: '' })).toEqual({ error: null, label: '' });
  });

  it('rewrites an automatic label when the times change', () => {
    const previous = { label: '12pm - 9pm', open: '12:00', close: '21:00' };
    expect(resolveHoursLabel({ label: '12pm - 9pm', open: '11:00', close: '21:00' }, previous).label).toBe('11am - 9pm');
  });

  it('keeps a custom label', () => {
    const previous = { label: 'Closed', open: '', close: '' };
    expect(resolveHoursLabel({ label: 'Closed', open: '', close: '' }, previous)).toEqual({ error: null, label: 'Closed' });
    expect(resolveHoursLabel({ label: 'Noon - 9pm', open: '12:00', close: '21:00' }).error).toBeNull();
  });

  it('refuses a label that contradicts the times', () => {
    const result = resolveHoursLabel({ label: '11am - 8pm', open: '11:00', close: '21:00' });
    expect(result.error?.field).toBe('label');
    expect(result.error?.message).toContain('11am - 9pm');
    expect(resolveHoursLabel({ label: 'Closed', open: '11:00', close: '21:00' }).error?.field).toBe('label');
  });

  it('asks for both times', () => {
    expect(resolveHoursLabel({ label: '', open: '11:00', close: '' }).error?.field).toBe('close');
    expect(resolveHoursLabel({ label: '', open: '9pm', close: '' }).error?.field).toBe('open');
  });

  it('never blocks a row nobody changed', () => {
    const saved = { label: '11am - 8pm', open: '11:00', close: '21:00' };
    expect(resolveHoursLabel(saved, saved)).toEqual({ error: null, label: '11am - 8pm' });
    expect(resolveHoursLabel({ ...saved, label: '' }, { label: '11am - 9pm', open: '11:00', close: '21:00' }).label).toBe(
      '11am - 9pm',
    );
  });

  it('names a holiday row from its date', () => {
    expect(dayNameFromDate('2026-12-21')).toBe('Mon, Dec 21');
    expect(hoursCopy.translate(dayNameFromDate('2026-12-21'), 'fr')).not.toBeNull();
    expect(dayNameFromDate('2026-02-30')).toBe('');
  });
});

describe('the page shows automatic labels as a blank box', () => {
  it('treats a blank, untouched box as the times', () => {
    const shownOnPage = { label: '', open: '11:00', close: '21:00' };
    expect(resolveHoursLabel(shownOnPage, shownOnPage)).toEqual({ error: null, label: '11am - 9pm' });
  });
});
