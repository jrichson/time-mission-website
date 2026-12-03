/* Fills each venue's Google rating line on the About page from /api/venue-rating. If a
   request fails for any reason that line stays hidden: no rating is ever stored in the page. */
(function () {
    'use strict';
    if (!window.fetch) return;
    // Ratings only appear on the US site, so Spanish follows US usage ("3,640"), matching
    // the "5.0" rating and dollar prices beside it. Plain "es" would print "3640".
    var lang = document.documentElement.lang || 'en';
    var locale = lang === 'es' ? 'es-US' : lang;

    Array.prototype.forEach.call(document.querySelectorAll('[data-tm-venue-rating]'), function (line) {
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
                count.textContent = data.count.toLocaleString(locale);
                line.hidden = false;
            })
            .catch(function () {});
    });
})();
