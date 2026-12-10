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

    // Background video and the ticker loop. A small pause/play icon lets visitors
    // stop them (WCAG 2.2.2); visitors who ask for reduced motion never get motion.
    var PAUSE_ICON = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1"></rect><rect x="14" y="5" width="4" height="14" rx="1"></rect></svg>';
    var PLAY_ICON = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z"></path></svg>';

    function initMotionControl() {
        var preference = window.matchMedia('(prefers-reduced-motion: reduce)');
        var video = document.querySelector('#heroVideo, video[data-background-video]');
        var ticker = document.querySelector('.ticker-bar');
        var tickerMoves = Boolean(ticker && ticker.querySelector('.ticker-track:not(.ticker-track--static)'));
        var host = (video && video.closest('.hero, section')) || (tickerMoves ? ticker : null);
        var paused = false;
        var button = null;

        function updateButton() {
            if (!button) return;
            var label = paused
                ? translate('a11y.resumeMotion', 'Play animations')
                : translate('a11y.pauseMotion', 'Pause animations');
            button.setAttribute('aria-label', label);
            button.innerHTML = paused ? PLAY_ICON : PAUSE_ICON;
        }

        function syncMotion() {
            var stopped = paused || preference.matches;
            document.documentElement.classList.toggle('motion-paused', stopped);
            if (button) button.hidden = preference.matches;
            if (!video) return;
            if (stopped) {
                video.autoplay = false;
                video.pause();
            } else if (video.currentSrc || video.hasAttribute('data-background-video')) {
                video.play().catch(function () {});
            }
        }

        if (host) {
            button = document.createElement('button');
            button.type = 'button';
            button.className = 'motion-toggle' + (host === ticker ? ' motion-toggle--ticker' : '');
            button.addEventListener('click', function () {
                paused = !paused;
                updateButton();
                syncMotion();
            });
            host.appendChild(button);
            document.addEventListener('tm:language-changed', updateButton);
            updateButton();
        }

        preference.addEventListener('change', syncMotion);
        syncMotion();
    }

    function init() {
        ensureSkipLink();
        enhanceLocationDialog();
        enhanceTicketDialog();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
        document.addEventListener('DOMContentLoaded', initMotionControl, { once: true });
    } else {
        init();
        initMotionControl();
    }
    document.addEventListener('tm:language-changed', init);
    if (window.TMI18n && window.TMI18n.ready && typeof window.TMI18n.ready.then === 'function') {
        window.TMI18n.ready.then(init);
    }
})();
