/* Fills the Google rating line on venue pages from /api/venue-rating. If the request
   fails for any reason the line stays hidden: no rating is ever stored in the page. */
(function () {
    'use strict';
    var line = document.querySelector('[data-tm-venue-rating]');
    if (!line || !window.fetch) return;
    var value = line.querySelector('[data-tm-rating-value]');
    var count = line.querySelector('[data-tm-rating-count]');
    if (!value || !count) return;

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
