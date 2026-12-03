/* On a venue's About page (/dallas/about, /es/dallas/about) shows that venue's block and
   fills its Google rating line from /api/venue-rating. The plain /about shows no venue.
   If the rating request fails the line stays hidden: no rating is ever stored in the page. */
(function () {
    'use strict';
    var profile = window.__TM_SITE_PROFILE__ || {};
    var segments = window.location.pathname.split('/').filter(Boolean);
    if (profile.localizedRoutes && (profile.locales || []).indexOf(segments[0]) !== -1) segments.shift();
    if (segments.length < 2) return;
    var slug = segments[0].toLowerCase().replace(/\.html$/, '').replace(/[^a-z0-9-]/g, '');

    var block = slug && document.querySelector('[data-tm-venue-about="' + slug + '"]');
    if (!block) return;
    block.hidden = false;

    var line = block.querySelector('[data-tm-venue-rating]');
    var value = line && line.querySelector('[data-tm-rating-value]');
    var count = line && line.querySelector('[data-tm-rating-count]');
    if (!value || !count || !window.fetch) return;

    fetch('/api/venue-rating?location=' + encodeURIComponent(line.getAttribute('data-tm-venue-rating')), {
        headers: { accept: 'application/json' },
    })
        .then(function (response) { return response.ok ? response.json() : null; })
        .then(function (data) {
            if (!data || typeof data.rating !== 'number' || typeof data.count !== 'number') return;
            value.textContent = data.rating.toFixed(1);
            // Ratings only appear on the US site, so Spanish follows US usage ("3,640"), matching
            // the "5.0" rating and dollar prices beside it. Plain "es" would print "3640".
            var lang = document.documentElement.lang || 'en';
            count.textContent = data.count.toLocaleString(lang === 'es' ? 'es-US' : lang);
            line.hidden = false;
        })
        .catch(function () {});
})();
