/**
 * Homepage hero tagline (shown on phones in place of the subtitle).
 * "{City}'s Real-Life Video Game" for the visitor's selected location,
 * "The Real-Life Video Game" when none is selected. Follows location and language changes.
 */
(function () {
    'use strict';

    var el = document.querySelector('[data-tm-hero-tagline]');
    if (!el) return;

    var GENERIC = 'The Real-Life Video Game';
    var CITY = "{city}'s Real-Life Video Game";

    function t(key, fallback, replacements) {
        if (window.TMI18n && typeof window.TMI18n.text === 'function') {
            return window.TMI18n.text(key, fallback, replacements);
        }
        return fallback.replace(/\{city\}/g, (replacements && replacements.city) || '');
    }

    function currentCity() {
        var ctx = window.LocationContext;
        var loc = ctx && typeof ctx.getCurrent === 'function' ? ctx.getCurrent() : null;
        var tm = window.TM;
        var slug = tm && typeof tm.getSavedSlug === 'function' ? tm.getSavedSlug() : '';
        if (!loc || !slug) return '';
        var plain = String(loc.shortName || loc.name || '').trim();
        return plain ? t('location.name.' + slug, plain) : '';
    }

    function render() {
        var city = currentCity();
        el.textContent = city ? t('home.hero.taglineCity', CITY, { city: city }) : t('home.hero.tagline', GENERIC);
    }

    document.addEventListener('tm:locations-ready', render);
    document.addEventListener('tm:location-changed', render);
    document.addEventListener('tm:language-changed', render);
    if (window.TM && window.TM.ready && typeof window.TM.ready.then === 'function') {
        window.TM.ready.then(render, function () {});
    }
})();
