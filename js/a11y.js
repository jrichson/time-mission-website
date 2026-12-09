(function () {
    'use strict';

    function translate(key, fallback) {
        if (window.TMI18n && typeof window.TMI18n.text === 'function') {
            return window.TMI18n.text(key, fallback);
        }
        return fallback;
    }

    function ensureSkipLink() {
        var existing = document.querySelector('.skip-link');
        if (existing) {
            existing.textContent = translate('a11y.skipToMain', 'Skip to main content');
            return;
        }

        var target = document.querySelector('main, [role="main"], .page-header, .hero, .hero-section, .contact-section');
        if (!target) return;

        if (!target.id) target.id = 'main-content';
        if (!target.hasAttribute('role') && target.tagName.toLowerCase() !== 'main') {
            target.setAttribute('role', 'main');
        }
        if (!target.hasAttribute('tabindex')) {
            target.setAttribute('tabindex', '-1');
        }

        var link = document.createElement('a');
        link.className = 'skip-link';
        link.href = '#' + target.id;
        link.textContent = translate('a11y.skipToMain', 'Skip to main content');
        document.body.insertBefore(link, document.body.firstChild);
    }

    function getFocusable(container) {
        return Array.from(container.querySelectorAll([
            'a[href]',
            'button:not([disabled])',
            'input:not([disabled])',
            'select:not([disabled])',
            'textarea:not([disabled])',
            '[tabindex]:not([tabindex="-1"])',
            'iframe'
        ].join(','))).filter(function (element) {
            return element.tabIndex >= 0 && element.getClientRects().length > 0
                && getComputedStyle(element).visibility === 'visible' && !element.closest('[inert]');
        });
    }

    function inertOutside(dialog) {
        var background = [];
        for (var region = dialog; region !== document.body; region = region.parentElement) {
            Array.from(region.parentElement.children).forEach(function (sibling) {
                if (sibling === region || sibling.inert || sibling.id === 'ticketOverlay') return;
                sibling.inert = true;
                background.push(sibling);
            });
        }
        return function () {
            background.forEach(function (sibling) { sibling.inert = false; });
        };
    }

    window.TMA11y = { inertOutside: inertOutside };

    function trapFocus(container, isOpen) {
        if (container.getAttribute('data-tm-focus-trap') === 'true') return;
        container.setAttribute('data-tm-focus-trap', 'true');
        container.addEventListener('keydown', function (event) {
            if (event.key !== 'Tab' || !isOpen()) return;

            var focusable = getFocusable(container);
            if (!focusable.length) return;

            var first = focusable[0];
            var last = focusable[focusable.length - 1];

            if (event.shiftKey && document.activeElement === first) {
                event.preventDefault();
                last.focus();
            } else if (!event.shiftKey && document.activeElement === last) {
                event.preventDefault();
                first.focus();
            }
        });
    }

    function enhanceLocationDialog() {
        var dialog = document.getElementById('locationDropdown');
        if (!dialog) return;

        dialog.setAttribute('role', 'dialog');
        dialog.setAttribute('aria-modal', 'true');
        dialog.setAttribute('aria-label', translate('a11y.selectLocationDialog', 'Select your location'));

        var closeButton = dialog.querySelector('.location-dropdown-close');
        if (closeButton) closeButton.setAttribute(
            'aria-label',
            translate('a11y.closeLocationSelector', 'Close location selector')
        );

        trapFocus(dialog, function () {
            return dialog.classList.contains('open');
        });
    }

    function enhanceTicketDialog() {
        var dialog = document.getElementById('ticketPanel');
        if (!dialog) return;

        var heading = dialog.querySelector('.ticket-panel-header h2');
        if (heading && !heading.id) heading.id = 'ticket-panel-title';

        dialog.setAttribute('role', 'dialog');
        dialog.setAttribute('aria-modal', 'true');
        if (heading) dialog.setAttribute('aria-labelledby', heading.id);

        trapFocus(dialog, function () {
            return dialog.classList.contains('active');
        });
    }

    // Background motion (hero video, tickers, counters) keeps playing. A small
    // pause/play button in the hero's corner stops it all (WCAG 2.2.2), and the
    // choice is remembered. Reduced-motion visitors start paused.
    function limitAutomaticMotion() {
        var preference = window.matchMedia('(prefers-reduced-motion: reduce)');
        var video = document.querySelector('#heroVideo, video[data-background-video]');
        var root = document.documentElement;
        var storageKey = 'tm_motion_paused';
        var userPaused = false;
        try { userPaused = window.localStorage.getItem(storageKey) === '1'; } catch (e) { /* storage off */ }

        function isPaused() {
            return preference.matches || userPaused;
        }

        function heroInView() {
            if (!video) return false;
            var rect = video.getBoundingClientRect();
            return rect.bottom > 0 && rect.top < window.innerHeight;
        }

        function resumeVideo() {
            if (!video || isPaused() || document.hidden || !video.currentSrc || !heroInView()) return;
            if (video.paused) {
                var attempt = video.play();
                if (attempt && typeof attempt.catch === 'function') attempt.catch(function () {});
            }
        }

        var button = null;
        function syncButton() {
            if (!button) return;
            var paused = isPaused();
            var spanish = (root.lang || '').toLowerCase().indexOf('es') === 0;
            var label = paused
                ? (spanish ? 'Reproducir movimiento de fondo' : 'Play background motion')
                : (spanish ? 'Pausar movimiento de fondo' : 'Pause background motion');
            button.setAttribute('aria-label', label);
            button.setAttribute('aria-pressed', paused ? 'true' : 'false');
            button.innerHTML = paused
                ? '<svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>'
                : '<svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="currentColor"><path d="M7 5h4v14H7zM13 5h4v14h-4z"/></svg>';
        }

        function apply() {
            if (isPaused()) {
                root.classList.add('motion-paused');
                if (video) {
                    video.autoplay = false;
                    video.pause();
                }
            } else {
                root.classList.remove('motion-paused');
                if (video) video.autoplay = true;
                resumeVideo();
            }
            syncButton();
        }

        var hero = video && video.closest ? video.closest('section, .hero') : null;
        if (hero) {
            button = document.createElement('button');
            button.type = 'button';
            button.className = 'motion-toggle';
            button.addEventListener('click', function () {
                userPaused = !isPaused();
                try { window.localStorage.setItem(storageKey, userPaused ? '1' : '0'); } catch (e) { /* storage off */ }
                apply();
            });
            hero.appendChild(button);
        }

        preference.addEventListener('change', apply);

        if (video) {
            // Browsers can pause off-screen or background-tab video; pick it back up when it returns.
            if ('IntersectionObserver' in window) {
                new IntersectionObserver(function (entries) {
                    if (entries[0] && entries[0].isIntersecting) resumeVideo();
                }).observe(video);
            }
            document.addEventListener('visibilitychange', resumeVideo);
            window.addEventListener('pageshow', resumeVideo);
            video.addEventListener('pause', function () {
                // An unexpected pause while visible (not from the button): try again shortly.
                window.setTimeout(resumeVideo, 1000);
            });
            if (video.hasAttribute('data-background-video') && !isPaused()) video.play().catch(function () {});
        }

        apply();
    }

    function init() {
        ensureSkipLink();
        enhanceLocationDialog();
        enhanceTicketDialog();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
        document.addEventListener('DOMContentLoaded', limitAutomaticMotion, { once: true });
    } else {
        init();
        limitAutomaticMotion();
    }
    document.addEventListener('tm:language-changed', init);
    if (window.TMI18n && window.TMI18n.ready && typeof window.TMI18n.ready.then === 'function') {
        window.TMI18n.ready.then(init);
    }
})();
