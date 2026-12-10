(function () {
    'use strict';

    var widgets = window.TMPageWidgets = window.TMPageWidgets || {};
    var shouldLimitAutoplayMedia = widgets.shouldLimitAutoplayMedia;

    // ==========================================
    // HERO VIDEO + REDUCED MOTION / DATA SAVER
    // Keep the static experience photo as the first paint and fallback, then
    // reveal the hero video only after playback can paint.
    // ==========================================
    function initHeroVideo() {
        var heroVideoEl = document.getElementById('heroVideo');
        if (!heroVideoEl) return;
        var heroVideoShell = heroVideoEl.closest ? heroVideoEl.closest('.hero-video-container') : null;

        function revealHeroVideo() {
            if (heroVideoShell) {
                heroVideoShell.classList.remove('is-video-fallback');
                heroVideoShell.classList.add('is-video-ready');
            }
        }

        function revealHeroFallback() {
            if (heroVideoShell) {
                heroVideoShell.classList.remove('is-video-ready');
                heroVideoShell.classList.add('is-video-fallback');
            }
        }

        function runAfterHeroPaint(callback) {
            window.requestAnimationFrame(function () {
                window.requestAnimationFrame(callback);
            });
        }

        // Data saver, slow connections and reduced motion keep the poster only.
        if (shouldLimitAutoplayMedia()) {
            heroVideoEl.removeAttribute('autoplay');
            heroVideoEl.removeAttribute('loop');
            heroVideoEl.preload = 'none';
            heroVideoEl.pause();
            revealHeroFallback();
            return;
        }

        // Phones show the poster first; the lighter mobile video starts on the first touch (see below).
        var phoneAtStart = window.matchMedia('(max-width: 768px)').matches;
        if (phoneAtStart) {
            // The markup ships with autoplay; without this the video would start by itself
            // as soon as its source is attached, even with motion paused.
            heroVideoEl.autoplay = false;
            heroVideoEl.removeAttribute('autoplay');
            revealHeroFallback();
        } else {
            heroVideoEl.autoplay = true;
            heroVideoEl.setAttribute('autoplay', '');
        }
        heroVideoEl.muted = true;
        heroVideoEl.defaultMuted = true;
        heroVideoEl.setAttribute('muted', '');
        heroVideoEl.loop = true;
        heroVideoEl.setAttribute('loop', '');
        heroVideoEl.playsInline = true;
        heroVideoEl.setAttribute('playsinline', '');
        heroVideoEl.setAttribute('webkit-playsinline', '');
        heroVideoEl.preload = 'none';

        // On phones the video, not the poster, is the largest paint and put mobile LCP at
        // 8-12 s. There it starts on the visitor's first touch, wheel or key press, so the
        // poster is the largest paint. Attaching it after load and idle was tried and made
        // LCP later, because lab tools keep measuring until the network goes quiet.
        function whenHeroVideoMayStart(callback) {
            var narrow = window.matchMedia && window.matchMedia('(max-width: 768px)').matches;
            if (!narrow) {
                runAfterHeroPaint(callback);
                return;
            }
            // Real input only: a programmatic scroll (from a script or a lab tool) does not count.
            var events = ['pointerdown', 'touchstart', 'wheel', 'keydown'];
            var started = false;
            function start() {
                if (started) return;
                started = true;
                events.forEach(function (name) { window.removeEventListener(name, start, true); });
                callback();
            }
            events.forEach(function (name) { window.addEventListener(name, start, { capture: true, passive: true }); });
        }

        whenHeroVideoMayStart(function () {
            if (shouldLimitAutoplayMedia()) {
                heroVideoEl.autoplay = false;
                return;
            }
            heroVideoEl.querySelectorAll('source[data-src]').forEach(function (source) {
                if (source.hasAttribute('data-media') && !source.hasAttribute('media')) {
                    source.setAttribute('media', source.getAttribute('data-media'));
                }
                if (!source.getAttribute('src')) source.setAttribute('src', source.getAttribute('data-src'));
            });

            var attempted = false;
            function kickHeroPlayback() {
                if (attempted) return;
                attempted = true;
                var playAttempt = heroVideoEl.play();
                if (playAttempt && typeof playAttempt.then === 'function') {
                    playAttempt.then(revealHeroVideo).catch(revealHeroFallback);
                } else {
                    revealHeroVideo();
                }
            }

            heroVideoEl.addEventListener('playing', revealHeroVideo, { once: true });
            heroVideoEl.preload = 'auto';
            heroVideoEl.load();
            if (!widgets.motionIsPaused()) kickHeroPlayback();
        });
    }

    widgets.initHeroVideo = initHeroVideo;
})();
