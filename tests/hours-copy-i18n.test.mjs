import fs from 'node:fs';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

import pageI18n from '../src/data/site/page-i18n.json';
import { hoursCopyTranslation, localizeHoursCopy } from '../scripts/lib/hours-copy.mjs';
import { pageTranslationsFor } from '../scripts/lib/page-i18n.mjs';
import { TARGET, cmsHoursCopyModule } from '../scripts/sync-hours-copy-i18n.mjs';
import { untranslatedHoursCopy } from '../cms/lib/hours-copy-check';
import { createBrowserContext, runScript } from './browser-contract-helpers.mjs';

const require = createRequire(import.meta.url);
const hoursCopy = require('../js/hours-copy-i18n.js');

describe('hours copy translator', () => {
  it('matches every hand-written Spanish hours and holiday entry', () => {
    const catalog = pageTranslationsFor(pageI18n, 'es', { profileId: 'us' });
    const handWritten = Object.entries(catalog).filter(([source]) =>
      /^(?:Closed|\d.*(?:am|pm|Midnight)|(?:Mon|Tue|Wed|Thanksgiving|Black Friday|Christmas|New Year).*\d)$/.test(source));
    expect(handWritten.length).toBeGreaterThan(15);
    for (const [source, translation] of handWritten) {
      expect(hoursCopy.translate(source, 'es'), source).toBe(translation);
    }
  });

  it.each([
    ['Closed', 'Cerrado', 'Gesloten', 'Fermé'],
    ['11am - 9pm', '11 a. m. - 9 p. m.', '11:00 - 21:00', '11:00 - 21:00'],
    ['Noon to 1:30pm', 'mediodía - 1:30 p. m.', '12:00 - 13:30', '12:00 - 13:30'],
    ['10am – Midnight', '10 a. m. - medianoche', '10:00 - 00:00', '10:00 - 00:00'],
    ['Fri, Dec 18', 'Vie., 18 dic.', 'Vr 18 dec.', 'Ven. 18 déc.'],
    ['Saturday Jan 2nd', 'Sáb., 2 ene.', 'Za 2 jan.', 'Sam. 2 janv.'],
    ['Dec 18', '18 dic.', '18 dec.', '18 déc.'],
    ['Labor Day', 'Día del Trabajo', 'Labor Day', 'Labor Day'],
    ['New Year’s Eve, Dec 31', 'Nochevieja, 31 dic.', 'Oudejaarsavond, 31 dec.', 'Réveillon du Nouvel An, 31 déc.'],
    ['4th of July', 'Día de la Independencia', 'Onafhankelijkheidsdag', "Fête de l'Indépendance"],
  ])('translates %s', (source, es, nl, fr) => {
    expect(hoursCopy.translate(source, 'es')).toBe(es);
    expect(hoursCopy.translate(source, 'nl')).toBe(nl);
    expect(hoursCopy.translate(source, 'fr')).toBe(fr);
  });

  it('keeps text without letters and returns null for text it does not recognize', () => {
    expect(hoursCopy.translate('14:00 – 20:00', 'nl')).toBe('14:00 – 20:00');
    expect(hoursCopy.translate('Staff Party, Dec 18', 'es')).toBeNull();
    expect(hoursCopy.translate('Open late for members', 'es')).toBeNull();
    expect(hoursCopy.translate('13pm - 9pm', 'es')).toBeNull();
    expect(hoursCopy.translate('Closed', 'en')).toBeNull();
    expect(hoursCopy.display('Open late for members', 'es')).toBe('Open late for members');
    expect(hoursCopy.display('Closed', 'en')).toBe('Closed');
  });
});

describe('build-time hours copy', () => {
  const footer = [
    '<div class="footer-hours-row"><span data-i18n-hours>Christmas Eve, Dec 24</span><span data-i18n-hours>11am - 8pm</span></div>',
    '<div class="footer-hours-row"><span data-i18n-hours>Staff Party, Dec 18</span><span data-i18n-hours>Closed</span></div>',
    '<div class="footer-hours-row"><span data-i18n-hours>New Year&#39;s Day, Jan 1</span><span data-i18n-hours="">Noon - Midnight</span></div>',
    '<li><span class="local-hours-day">Monday</span> <span class="local-hours-time" data-i18n-hours>12pm - 9pm</span></li>',
  ].join('');

  it('translates marked elements, prefers the catalog, and reports what it could not translate', () => {
    const missing = new Set();
    const html = localizeHoursCopy(footer, 'es', { 'Closed': 'Cerrado hoy' }, missing);
    expect(html).toContain('<span data-i18n-hours>Nochebuena, 24 dic.</span><span data-i18n-hours>11 a. m. - 8 p. m.</span>');
    expect(html).toContain('<span data-i18n-hours>Staff Party, Dec 18</span><span data-i18n-hours>Cerrado hoy</span>');
    expect(html).toContain('<span data-i18n-hours>Año Nuevo, 1 ene.</span><span data-i18n-hours="">mediodía - medianoche</span>');
    expect(html).toContain('<span class="local-hours-day">Monday</span>');
    expect(html).toContain('data-i18n-hours>12 p. m. - 9 p. m.</span>');
    expect([...missing]).toEqual(['Staff Party, Dec 18']);
  });

  it('leaves the default language alone', () => {
    expect(localizeHoursCopy(footer, 'en')).toBe(footer);
    expect(hoursCopyTranslation('Closed', 'fr')).toBe('Fermé');
  });
});

describe('footer hours in the browser', () => {
  it('translates holiday rows and hours text when it renders a venue', () => {
    const { context, window } = createBrowserContext({
      TMI18n: {
        getLanguage: () => 'es',
        text: (key, fallback) => (key === 'location.day.mon' ? 'Lun' : fallback),
      },
    });
    runScript('js/hours-copy-i18n.js', context);
    runScript('js/booking-journey.js', context);
    runScript('js/location-catalog-view.js', context);

    const container = window.document.createElement('div');
    window.TMLocationViews.renderHoursTable(
      container,
      { mon: { label: '12pm - 9pm' } },
      '',
      [
        { date: '2026-12-24', name: 'Christmas Eve, Dec 24', label: '11am - 8pm' },
        { date: '2026-12-26', name: 'Staff Party', label: 'Private event' },
      ],
      'America/New_York',
      new Date('2026-12-20T12:00:00Z'),
    );
    const rows = container.children.map((row) => row.children.map((cell) => cell.textContent));
    expect(rows).toEqual([
      ['Lun', '12 p. m. – 9 p. m.'],
      [], // "Special hours" heading
      ['Nochebuena, 24 dic.', '11 a. m. – 8 p. m.'],
      ['Staff Party', 'Private event'],
    ]);
  });

  it('lists weekday-named overrides after the weekly rows, inside the 20-day window only', () => {
    const { context, window } = createBrowserContext({});
    runScript('js/hours-copy-i18n.js', context);
    runScript('js/booking-journey.js', context);
    runScript('js/location-catalog-view.js', context);

    const location = {
      status: 'open',
      timeZone: 'America/New_York',
      hours: { mon: { label: '12pm - 9pm' } },
      specialHours: [
        { date: '2026-12-31', name: "New Year's Eve, Dec 31", label: '11am - 6pm' },
        { date: '2026-12-24', name: 'Thu, Dec 24', label: 'Closed' },
        { date: '2027-01-14', name: 'Thu, Jan 14', label: '2pm - 6pm' },
        { date: '2026-12-17', name: 'Thu, Dec 17', label: 'Closed' },
      ],
    };
    const now = new Date('2026-12-20T12:00:00Z');
    const container = window.document.createElement('div');
    window.TMLocationViews.renderHoursTable(container, location.hours, '', location.specialHours, location.timeZone, now);
    expect(container.children.map((row) => [row.className, ...row.children.map((cell) => cell.textContent)])).toEqual([
      ['footer-hours-row', 'Mon', '12pm – 9pm'],
      ['footer-hours-heading'],
      ['footer-hours-row footer-hours-row--special', 'Thu, Dec 24', 'Closed'],
      ['footer-hours-row footer-hours-row--special', "New Year's Eve, Dec 31", '11am – 6pm'],
    ]);
    expect(window.TMLocationViews.hoursTextForLocation(location, now))
      .toBe("Mon: 12pm - 9pm\nThu, Dec 24: Closed\nNew Year's Eve, Dec 31: 11am - 6pm");
  });
});

describe('CMS copy of the translator', () => {
  it('is up to date with js/hours-copy-i18n.js (run node scripts/sync-hours-copy-i18n.mjs)', () => {
    expect(fs.readFileSync(TARGET, 'utf8')).toBe(cmsHoursCopyModule());
  });

  it('lists upcoming hours text that translated pages will show in English', () => {
    const doc = {
      hours: { mon: { label: '12pm - 9pm' }, tue: { label: 'Open late' }, wed: { label: '' } },
      specialHours: [
        { date: '2026-12-01', name: 'Old party', label: 'Private' },
        { date: '2026-12-24', name: 'Christmas Eve, Dec 24', label: '11am - 8pm' },
        { date: '2026-12-26', name: 'Staff Party', label: 'Closed' },
      ],
    };
    expect(untranslatedHoursCopy(doc, '2026-12-20')).toEqual(['Open late', 'Staff Party']);
    expect(untranslatedHoursCopy(null)).toEqual([]);
  });
});
