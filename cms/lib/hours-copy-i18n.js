// GENERATED from js/hours-copy-i18n.js by scripts/sync-hours-copy-i18n.mjs. Do not edit.
const module = { exports: {} };

// Translates venue hours copy (holiday names and hours text) for the localized sites.
//
// Venue managers type this text in the CMS, so it can change without a code release.
// Instead of needing a catalog entry for every string, this recognizes the formats the
// CMS asks for and builds the translation:
//   hours text: "Closed", "11am - 9pm", "Noon - Midnight", "10:00 - 22:00", "1:30pm to 9pm"
//   names:      "Mon, Dec 21", "Dec 21", "Christmas Eve", "Christmas Eve, Dec 24"
// translate() returns null when the text is not in a recognized format; callers then show
// the English text, so an unrecognized label never blocks a release.
//
// Loaded as a plain script in the browser (window.TMHoursCopy) and required by the build.
(function (root, factory) {
    var api = factory();
    if (typeof module === 'object' && module && module.exports) module.exports = api;
    if (root) root.TMHoursCopy = api;
})(typeof window !== 'undefined' ? window : null, function () {
    'use strict';

    var LOCALES = ['es', 'nl', 'fr'];

    var MONTHS = {
        es: ['ene.', 'feb.', 'mar.', 'abr.', 'may.', 'jun.', 'jul.', 'ago.', 'sept.', 'oct.', 'nov.', 'dic.'],
        nl: ['jan.', 'feb.', 'mrt.', 'apr.', 'mei', 'jun.', 'jul.', 'aug.', 'sep.', 'okt.', 'nov.', 'dec.'],
        fr: ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'],
    };

    // Monday first, matching WEEKDAY_PATTERNS.
    var WEEKDAYS = {
        es: ['Lun.', 'Mar.', 'Mié.', 'Jue.', 'Vie.', 'Sáb.', 'Dom.'],
        nl: ['Ma', 'Di', 'Wo', 'Do', 'Vr', 'Za', 'Zo'],
        fr: ['Lun.', 'Mar.', 'Mer.', 'Jeu.', 'Ven.', 'Sam.', 'Dim.'],
    };

    var CLOSED = { es: 'Cerrado', nl: 'Gesloten', fr: 'Fermé' };
    var NOON = { es: 'mediodía', nl: '12:00', fr: '12:00' };
    var MIDNIGHT = { es: 'medianoche', nl: '00:00', fr: '00:00' };

    var MONTH_PATTERN = /^(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?$/i;
    var MONTH_KEYS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
    var WEEKDAY_PATTERNS = [
        /^mon(day)?\.?$/i,
        /^tue(s|sday)?\.?$/i,
        /^wed(nesday)?\.?$/i,
        /^thu(r|rs|rsday)?\.?$/i,
        /^fri(day)?\.?$/i,
        /^sat(urday)?\.?$/i,
        /^sun(day)?\.?$/i,
    ];

    // English name (lowercase) -> [es, nl, fr].
    var HOLIDAYS = {
        'thanksgiving': ['Acción de Gracias', 'Thanksgiving', 'Thanksgiving'],
        'thanksgiving day': ['Acción de Gracias', 'Thanksgiving', 'Thanksgiving'],
        'black friday': ['Black Friday', 'Black Friday', 'Black Friday'],
        'christmas eve': ['Nochebuena', 'Kerstavond', 'Réveillon de Noël'],
        'christmas': ['Navidad', 'Kerstmis', 'Noël'],
        'christmas day': ['Navidad', 'Eerste Kerstdag', 'Noël'],
        'boxing day': ['San Esteban', 'Tweede Kerstdag', 'Saint-Étienne'],
        "new year's eve": ['Nochevieja', 'Oudejaarsavond', 'Réveillon du Nouvel An'],
        "new year's day": ['Año Nuevo', 'Nieuwjaarsdag', "Jour de l'An"],
        'good friday': ['Viernes Santo', 'Goede Vrijdag', 'Vendredi saint'],
        'easter': ['Pascua', 'Pasen', 'Pâques'],
        'easter sunday': ['Domingo de Pascua', 'Eerste Paasdag', 'Dimanche de Pâques'],
        'easter monday': ['Lunes de Pascua', 'Tweede Paasdag', 'Lundi de Pâques'],
        "valentine's day": ['Día de San Valentín', 'Valentijnsdag', 'Saint-Valentin'],
        "st. patrick's day": ['Día de San Patricio', 'Sint-Patricksdag', 'Saint-Patrick'],
        "mother's day": ['Día de la Madre', 'Moederdag', 'Fête des mères'],
        "father's day": ['Día del Padre', 'Vaderdag', 'Fête des pères'],
        'halloween': ['Halloween', 'Halloween', 'Halloween'],
        'martin luther king jr. day': ['Día de Martin Luther King Jr.', 'Martin Luther King Jr. Day', 'Martin Luther King Jr. Day'],
        'mlk day': ['Día de Martin Luther King Jr.', 'Martin Luther King Jr. Day', 'Martin Luther King Jr. Day'],
        "presidents' day": ['Día de los Presidentes', "Presidents' Day", "Presidents' Day"],
        'memorial day': ['Día de los Caídos', 'Memorial Day', 'Memorial Day'],
        'juneteenth': ['Juneteenth', 'Juneteenth', 'Juneteenth'],
        'independence day': ['Día de la Independencia', 'Onafhankelijkheidsdag', "Fête de l'Indépendance"],
        'fourth of july': ['Día de la Independencia', 'Onafhankelijkheidsdag', "Fête de l'Indépendance"],
        'labor day': ['Día del Trabajo', 'Labor Day', 'Labor Day'],
        'columbus day': ['Día de Colón', 'Columbus Day', 'Columbus Day'],
        'veterans day': ['Día de los Veteranos', 'Veterans Day', 'Veterans Day'],
        'labour day': ['Día del Trabajo', 'Dag van de Arbeid', 'Fête du Travail'],
        "king's day": ['Día del Rey', 'Koningsdag', 'Fête du Roi'],
        'liberation day': ['Día de la Liberación', 'Bevrijdingsdag', 'Jour de la Libération'],
        'ascension day': ['Día de la Ascensión', 'Hemelvaartsdag', 'Ascension'],
        'pentecost': ['Pentecostés', 'Pinksteren', 'Pentecôte'],
        'whit monday': ['Lunes de Pentecostés', 'Tweede Pinksterdag', 'Lundi de Pentecôte'],
        'belgian national day': ['Día Nacional de Bélgica', 'Nationale feestdag', 'Fête nationale'],
        'assumption day': ['Asunción', 'Onze-Lieve-Vrouw-Hemelvaart', 'Assomption'],
        "all saints' day": ['Día de Todos los Santos', 'Allerheiligen', 'Toussaint'],
        'armistice day': ['Día del Armisticio', 'Wapenstilstand', 'Armistice'],
    };
    var HOLIDAY_ALIASES = {
        'xmas': 'christmas',
        'xmas eve': 'christmas eve',
        'nye': "new year's eve",
        'new years eve': "new year's eve",
        'new years day': "new year's day",
        "new year's": "new year's day",
        'new years': "new year's day",
        'july 4th': 'fourth of july',
        '4th of july': 'fourth of july',
        'mlk jr. day': 'mlk day',
        'martin luther king day': 'martin luther king jr. day',
        'martin luther king jr day': 'martin luther king jr. day',
        'presidents day': "presidents' day",
        "president's day": "presidents' day",
        'veterans’ day': 'veterans day',
        "veterans' day": 'veterans day',
        'valentines day': "valentine's day",
        "st patrick's day": "st. patrick's day",
        'st patricks day': "st. patrick's day",
        "saint patrick's day": "st. patrick's day",
        'mothers day': "mother's day",
        'fathers day': "father's day",
        'kings day': "king's day",
        'koningsdag': "king's day",
        'may day': 'labour day',
        'whitsun': 'pentecost',
        'pentecost monday': 'whit monday',
        'all saints day': "all saints' day",
        'easter day': 'easter sunday',
    };

    function supported(locale) {
        return LOCALES.indexOf(String(locale || '').toLowerCase()) !== -1;
    }

    function clean(value) {
        return String(value == null ? '' : value)
            .replace(/[‘’ʼ]/g, "'")
            .replace(/\s+/g, ' ')
            .trim();
    }

    function localeIndex(locale) {
        return LOCALES.indexOf(locale);
    }

    function pad(value) {
        return (value < 10 ? '0' : '') + value;
    }

    // Returns { hour (0-23), minute } or 'noon' / 'midnight', or null.
    function parseTime(token) {
        var text = clean(token).toLowerCase();
        if (text === 'noon' || text === '12 noon' || text === 'midday') return 'noon';
        if (text === 'midnight' || text === '12 midnight') return 'midnight';
        var twelve = text.match(/^(\d{1,2})(?::(\d{2}))?\s*(a|p)\.?\s*m\.?$/);
        if (twelve) {
            var hour = Number(twelve[1]);
            var minute = twelve[2] ? Number(twelve[2]) : 0;
            if (hour < 1 || hour > 12 || minute > 59) return null;
            var isPm = twelve[3] === 'p';
            return { hour: (hour % 12) + (isPm ? 12 : 0), minute: minute, twelveHour: true };
        }
        var twentyFour = text.match(/^(\d{1,2})[:.h](\d{2})$/);
        if (twentyFour) {
            var h = Number(twentyFour[1]);
            var m = Number(twentyFour[2]);
            if (h > 24 || m > 59) return null;
            return { hour: h % 24, minute: m, twelveHour: false };
        }
        return null;
    }

    function formatTime(time, locale) {
        if (time === 'noon') return NOON[locale];
        if (time === 'midnight') return MIDNIGHT[locale];
        if (locale === 'es' && time.twelveHour) {
            var hour12 = time.hour % 12 || 12;
            var minutes = time.minute ? ':' + pad(time.minute) : '';
            return hour12 + minutes + (time.hour < 12 ? ' a. m.' : ' p. m.');
        }
        return pad(time.hour) + ':' + pad(time.minute);
    }

    function translateHoursText(text, locale) {
        if (/^closed\.?$/i.test(text)) return CLOSED[locale];
        var range = text.match(/^(.+?)\s*(?:[-–—]|\bto\b)\s*(.+)$/i);
        if (!range) return null;
        var open = parseTime(range[1]);
        var close = parseTime(range[2]);
        if (!open || !close) return null;
        return formatTime(open, locale) + ' - ' + formatTime(close, locale);
    }

    // "Dec 24", "December 24", "Dec. 24th" -> { month: 0-11, day }.
    function parseDate(text) {
        var match = clean(text).match(/^([A-Za-z]+\.?)\s+(\d{1,2})(?:st|nd|rd|th)?$/);
        if (!match || !MONTH_PATTERN.test(match[1])) return null;
        var day = Number(match[2]);
        if (day < 1 || day > 31) return null;
        return { month: MONTH_KEYS.indexOf(match[1].slice(0, 3).toLowerCase()), day: day };
    }

    function formatDate(date, locale) {
        return date.day + ' ' + MONTHS[locale][date.month];
    }

    function weekdayIndex(text) {
        for (var i = 0; i < WEEKDAY_PATTERNS.length; i += 1) {
            if (WEEKDAY_PATTERNS[i].test(text)) return i;
        }
        return -1;
    }

    function holidayName(text, locale) {
        var key = clean(text).toLowerCase().replace(/\.$/, '');
        if (Object.prototype.hasOwnProperty.call(HOLIDAY_ALIASES, key)) key = HOLIDAY_ALIASES[key];
        if (!key || !Object.prototype.hasOwnProperty.call(HOLIDAYS, key)) return null;
        return HOLIDAYS[key][localeIndex(locale)];
    }

    function translateName(text, locale) {
        var holiday = holidayName(text, locale);
        if (holiday) return holiday;

        var dateOnly = parseDate(text);
        if (dateOnly) return formatDate(dateOnly, locale);

        // "<prefix>, <Mon D>" or "<prefix> <Mon D>"
        var match = text.match(/^(.+?),?\s+([A-Za-z]+\.?\s+\d{1,2}(?:st|nd|rd|th)?)$/);
        if (!match) return null;
        var date = parseDate(match[2]);
        if (!date) return null;
        var prefix = clean(match[1]);
        var weekday = weekdayIndex(prefix);
        if (weekday !== -1) {
            var day = WEEKDAYS[locale][weekday];
            return day + (locale === 'es' ? ', ' : ' ') + formatDate(date, locale);
        }
        var name = holidayName(prefix, locale);
        return name ? name + ', ' + formatDate(date, locale) : null;
    }

    // The translation of a holiday name or hours text, or null when the text is not in a
    // recognized format (or the locale has no translations).
    function translate(value, locale) {
        var text = clean(value);
        var code = String(locale || '').toLowerCase();
        if (!text || !supported(code)) return null;
        if (!/[A-Za-z]/.test(text)) return text;
        return translateHoursText(text, code) || translateName(text, code);
    }

    // What to show: the translation, or the original text when there is none.
    function display(value, locale) {
        var code = String(locale || '').toLowerCase();
        if (!supported(code)) return String(value == null ? '' : value);
        var translated = translate(value, code);
        return translated == null ? String(value == null ? '' : value) : translated;
    }

    return {
        locales: LOCALES.slice(),
        translate: translate,
        display: display,
    };
});

export default module.exports;
