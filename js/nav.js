// ==========================================
// SHARED NAVIGATION JS
// Mobile menu toggle, location picker, scroll effect
// ==========================================

(function() {
    const siteProfile = window.__TM_SITE_PROFILE__ || {};

    function normalizeLocation(value) {
        const context = getLocationContext();
        if (context && typeof context.normalizeSlug === 'function') {
            return context.normalizeSlug(value);
        }
        return (value || '').toLowerCase().trim().replace(/\s+/g, '-');
    }

    function getLocationContext() {
        if (window.LocationContext) return window.LocationContext;
        if (!window.TM) return null;
        return {
            ready: window.TM.ready,
            getCurrent: function() { return window.TM.current || null; },
            getSavedSlug: typeof window.TM.getSavedSlug === 'function' ? window.TM.getSavedSlug.bind(window.TM) : function () { return ''; },
            getOverlayView: typeof window.TM.getOverlayView === 'function' ? window.TM.getOverlayView.bind(window.TM) : null,
            applyBookingCtaView: typeof window.TM.applyBookingCtaView === 'function' ? window.TM.applyBookingCtaView.bind(window.TM) : null,
            normalizeSlug: typeof window.TM.normalizeSlug === 'function' ? window.TM.normalizeSlug.bind(window.TM) : null,
            isIndexPath: typeof window.TM.isIndexPath === 'function' ? window.TM.isIndexPath.bind(window.TM) : null,
            subscribe: typeof window.TM.onChange === 'function' ? window.TM.onChange.bind(window.TM) : null,
            select: function (slug, opts) {
                if (typeof window.TM.select === 'function') window.TM.select(slug, opts);
            }
        };
    }

    function translate(key, fallback, replacements) {
        if (window.TMI18n && typeof window.TMI18n.text === 'function') {
            return window.TMI18n.text(key, fallback, replacements);
        }
        let value = fallback;
        Object.keys(replacements || {}).forEach(function (token) {
            value = String(value || '').replace(new RegExp('\\{' + token + '\\}', 'g'), replacements[token]);
        });
        return value;
    }

    function translateHoursText(value) {
        const raw = String(value || '');
        if (!raw) return '';
        if (raw === 'Coming Soon') return translate('location.comingSoon', 'Coming Soon');

        const dayKeys = {
            Mon: 'location.day.mon',
            Tue: 'location.day.tue',
            Wed: 'location.day.wed',
            Thu: 'location.day.thu',
            Fri: 'location.day.fri',
            Sat: 'location.day.sat',
            Sun: 'location.day.sun',
        };
        return raw.replace(/^(Mon|Tue|Wed|Thu|Fri|Sat|Sun):/gm, function (match, day) {
            return translate(dayKeys[day], day) + ':';
        });
    }

    function localizedLocationName(loc, fallback) {
        const slug = normalizeLocation(loc && (loc.slug || loc.id));
        return slug ? translate('location.name.' + slug, fallback) : fallback;
    }

    function setAddressText(el, value, locationName) {
        if (!el) return;
        el.textContent = '';
        String(value || '').split('\n').forEach(function (line, index) {
            if (index > 0) el.appendChild(document.createElement('br'));
            el.appendChild(document.createTextNode(line));
        });
        const directions = document.createElement('span');
        directions.className = 'location-info-directions';
        directions.setAttribute('data-i18n', 'location.getDirections');
        directions.textContent = translate('location.getDirections', 'Get Directions ↗');
        el.appendChild(directions);
        el.setAttribute('aria-label', translate(
            'location.getDirectionsTo',
            'Get directions to {location}',
            { location: locationName || translate('location.selectedLocation', 'your selected location') }
        ));
    }

    const menuBtn = document.querySelector('.nav-menu-btn');
    const mobileMenu = document.getElementById('mobileMenu');
    const navEl = document.getElementById('nav');
    let activeLocationInfoRef = '';

    function locationScopedPaths() {
        const contract = window.__TM_SITE_CONTRACT__ || {};
        const runtime = contract.runtime || {};
        return Array.isArray(runtime.locationScopedPaths) ? runtime.locationScopedPaths : [];
    }

    function safeDecode(value) {
        try {
            return decodeURIComponent(String(value || ''));
        } catch (e) {
            return String(value || '');
        }
    }

    function trimTrailingSlash(pathname) {
        return pathname.replace(/\/+$/, '') || '/';
    }

    function normalizeHrefPath(pathname) {
        const clean = String(pathname || '/').startsWith('/') ? String(pathname || '/') : '/' + String(pathname || '');
        return trimTrailingSlash(clean.replace(/\/+/g, '/'));
    }

    function compactPath(value) {
        return normalizeHrefPath(safeDecode(value)).toLowerCase().replace(/\.html$/i, '').replace(/-/g, '');
    }

    const scopedPathByCompact = locationScopedPaths().reduce(function (map, path) {
        map[compactPath(path)] = path;
        map[compactPath(path + '.html')] = path;
        return map;
    }, {});

    function compactLocation(value) {
        return safeDecode(value).toLowerCase().trim().replace(/\.html$/i, '').replace(/-/g, '');
    }

    function localizedPathContext(pathname) {
        const normalized = normalizeHrefPath(pathname);
        if (!siteProfile.localizedRoutes) {
            return { localePrefix: '', pathname: normalized };
        }

        const supportedLocales = Array.isArray(siteProfile.locales) ? siteProfile.locales : [];
        const defaultLocale = String(siteProfile.defaultLocale || supportedLocales[0] || 'en').toLowerCase();
        const parts = normalized.split('/').filter(Boolean);
        const firstSegment = String(parts[0] || '').toLowerCase();
        const matchedLocale = supportedLocales.find(function (locale) {
            return String(locale || '').toLowerCase() === firstSegment;
        });
        if (!matchedLocale || firstSegment === defaultLocale) {
            return { localePrefix: '', pathname: normalized };
        }

        const unprefixedPath = parts.length > 1 ? '/' + parts.slice(1).join('/') : '/';
        return {
            localePrefix: '/' + String(matchedLocale).toLowerCase(),
            pathname: unprefixedPath,
        };
    }

    function getCurrentLocationSlug() {
        const context = getLocationContext();
        const loc = context && typeof context.getCurrent === 'function' ? context.getCurrent() : null;
        if (!loc) return '';
        if (loc.externalUrl) return '';
        return normalizeLocation(loc.slug || loc.id || loc.shortName || loc.name || '');
    }

    function isKnownLocationPath(pathname) {
        const firstSegment = normalizeHrefPath(pathname).split('/')[1] || '';
        if (!firstSegment) return false;
        const compactSegment = compactLocation(firstSegment);
        const known = (window.TM && Array.isArray(window.TM.locations)) ? window.TM.locations : [];
        return known.some(function (loc) {
            return compactLocation(loc.id) === compactSegment
                || compactLocation(loc.slug) === compactSegment
                || compactLocation(loc.shortName) === compactSegment
                || compactLocation(loc.name) === compactSegment;
        });
    }

    function getScopedCanonicalPath(pathname) {
        return scopedPathByCompact[compactPath(pathname)] || '';
    }

    function getPathWithoutLocationPrefix(pathname) {
        const normalized = normalizeHrefPath(pathname);
        const parts = normalized.split('/').filter(Boolean);
        if (!parts.length) return '/';
        const compactFirst = compactLocation(parts[0]);
        const known = (window.TM && Array.isArray(window.TM.locations)) ? window.TM.locations : [];
        const firstIsLocation = known.some(function (loc) {
            return compactLocation(loc.id) === compactFirst
                || compactLocation(loc.slug) === compactFirst
                || compactLocation(loc.shortName) === compactFirst
                || compactLocation(loc.name) === compactFirst;
        });
        if (!firstIsLocation) return normalized;
        return parts.length > 1 ? '/' + parts.slice(1).join('/') : '/';
    }

    function currentScopedCanonicalPath() {
        const localizedPath = localizedPathContext(window.location.pathname || '/');
        if (window.TMNavigation) {
            const path = getPathWithoutLocationPrefix(localizedPath.pathname);
            const policy = (window.__TM_SITE_CONTRACT__.runtime || {}).navigation || {};
            if ((policy.dynamicSharedPrefixes || []).some(prefix => path.startsWith(prefix + '/'))) return path;
            return getScopedCanonicalPath(path);
        }
        if (siteProfile.localizedRoutes
            && localizedPath.localePrefix
            && !isKnownLocationPath(localizedPath.pathname)) {
            return '';
        }
        const withoutLocation = getPathWithoutLocationPrefix(localizedPath.pathname);
        return getScopedCanonicalPath(withoutLocation);
    }

    function currentSearchForLocationSelection(slug) {
        const raw = (window.location && window.location.search) || '';
        if (!raw) return '';
        const params = new URLSearchParams(raw);
        if (params.has('location')) params.set('location', slug);
        const query = params.toString();
        return query ? '?' + query : '';
    }

    function appendTrackingToExternalLocation(href) {
        const journey = window.TMBookingJourney;
        if (journey && typeof journey.appendTrackingParams === 'function') {
            return journey.appendTrackingParams(href);
        }
        return href;
    }

    function locationSelectionHref(slug) {
        const normalized = normalizeLocation(slug);
        if (!normalized) return '';
        const localizedPath = localizedPathContext(window.location.pathname || '/');
        const canonicalPath = currentScopedCanonicalPath();
        const destinationPath = canonicalPath
            ? (canonicalPath === '/' ? '/' + normalized : '/' + normalized + canonicalPath)
            : '/' + normalized;
        return localizedPath.localePrefix
            + destinationPath
            + currentSearchForLocationSelection(normalized)
            + ((window.location && window.location.hash) || '');
    }

    function syncLocationSelectionLinks() {
        const links = getLocationLinks();
        if (!links.length) return;
        links.forEach(function (link) {
            if (isExternalLocationLink(link)) {
                const href = link.getAttribute('data-tm-location-base-href') || link.getAttribute('href') || '';
                if (href && !link.getAttribute('data-tm-location-base-href')) {
                    link.setAttribute('data-tm-location-base-href', href);
                }
                link.setAttribute('href', appendTrackingToExternalLocation(href));
                return;
            }
            const slug = getLocationSlug(link);
            const href = locationSelectionHref(slug);
            if (href) {
                if (!link.getAttribute('data-tm-location-base-href')) {
                    link.setAttribute('data-tm-location-base-href', link.getAttribute('href') || href);
                }
                link.setAttribute('href', href);
            }
        });
    }

    function shouldSkipLocationScopedLink(link, url) {
        if (!link || !url) return true;
        const rawHref = (link.getAttribute('href') || '').trim();
        if (!rawHref || rawHref.charAt(0) === '#') return true;
        if (/^(mailto|tel|sms|javascript):/i.test(rawHref)) return true;
        if (url.origin !== window.location.origin) return true;
        if (link.hasAttribute('download')) return true;
        const target = (link.getAttribute('target') || '').toLowerCase();
        if (target && target !== '_self') return true;
        if (link.hasAttribute('data-tm-no-location-scope')) return true;
        if (link.dataset && (link.dataset.city || link.dataset.tmLocationSlug)) return true;
        if (link.hasAttribute('data-tm-href') || link.hasAttribute('data-tm-booking-kind')) return true;
        if (link.classList && (
            link.classList.contains('btn-tickets')
            || link.classList.contains('btn-book-now')
            || link.classList.contains('footer-loc-map')
            || link.classList.contains('footer-loc-phone')
            || link.classList.contains('location-info-book')
        )) return true;
        if (typeof link.closest === 'function' && link.closest('.footer-location-list')) return true;
        const pathname = localizedPathContext(url.pathname).pathname;
        if (/^\/(assets|css|data|fonts|js|api|c)\b/i.test(pathname)) return true;
        if (/^\/(_headers|_redirects|favicon\.ico|license\.xml|robots\.txt|sitemap\.xml|llms\.txt|ai-context\.md|pricing\.md)$/i.test(pathname)) return true;
        return isKnownLocationPath(pathname);
    }

    function updateLocationScopedLinks() {
        if (window.TMNavigation) {
            window.TMNavigation.refresh();
            return;
        }
        const slug = getCurrentLocationSlug();
        document.querySelectorAll('a[href]').forEach(function (link) {
            let baseHref = link.getAttribute('data-tm-location-base-href') || link.getAttribute('href') || '';

            let url;
            try {
                url = new URL(baseHref, window.location.origin);
            } catch (e) {
                return;
            }

            if (shouldSkipLocationScopedLink(link, url)) {
                return;
            }

            if (!link.getAttribute('data-tm-location-base-href')) {
                link.setAttribute('data-tm-location-base-href', baseHref);
            }

            const localizedPath = localizedPathContext(url.pathname);
            const canonicalPath = getScopedCanonicalPath(localizedPath.pathname);
            if (!slug || !canonicalPath) {
                link.setAttribute('href', baseHref);
                return;
            }

            const scopedPath = canonicalPath === '/' ? '/' + slug : '/' + slug + canonicalPath;
            const localePrefix = localizedPathContext(window.location.pathname || '/').localePrefix;
            link.setAttribute('href', localePrefix + scopedPath + url.search + url.hash);
        });
    }

    // Mobile menu toggle
    const tickerBar = document.querySelector('.ticker-bar');

    if (menuBtn && mobileMenu && navEl) {
        function setMenuOpen(open) {
            menuBtn.classList.toggle('active', open);
            menuBtn.setAttribute('aria-expanded', String(open));
            mobileMenu.classList.toggle('open', open);
            mobileMenu.inert = !open;
            navEl.classList.toggle('menu-open', open);
            if (tickerBar) tickerBar.classList.toggle('menu-hidden', open);
        }

        menuBtn.addEventListener('click', () => setMenuOpen(!mobileMenu.classList.contains('open')));
        document.addEventListener('keydown', (event) => {
            if (event.key !== 'Escape' || event.defaultPrevented || !mobileMenu.classList.contains('open')
                || mobileMenu.closest('[inert]')) return;
            setMenuOpen(false);
            menuBtn.focus();
        });
        document.addEventListener('focusin', (event) => {
            if (mobileMenu.classList.contains('open') && !mobileMenu.closest('[inert]')
                && !mobileMenu.contains(event.target) && !navEl.contains(event.target)) setMenuOpen(false);
        });
        mobileMenu.querySelectorAll('.mobile-menu-links a').forEach(link => {
            link.addEventListener('click', () => setMenuOpen(false));
        });
        window.matchMedia('(max-width: 1024px)').addEventListener('change', (event) => {
            if (!event.matches) setMenuOpen(false);
        });
    }

    function syncLocationDisplay(city) {
        const mainLocText = document.getElementById('locationText');
        if (mainLocText) mainLocText.textContent = city;
        if (window.updateEyebrowLocation) window.updateEyebrowLocation(city);
    }

    function syncAllLocations(city, slug, selectOpts) {
        const normalized = normalizeLocation(slug || city);
        syncLocationDisplay(city);
        const context = getLocationContext();
        if (context && typeof context.select === 'function') {
            context.select(normalized, selectOpts);
        }
        updateLocationScopedLinks();
    }

    // Navigation scroll effect
    if (navEl) {
        let scrollTicking = false;
        let navScrolled = navEl.classList.contains('scrolled');
        function syncNavScrollState() {
            const shouldBeScrolled = window.scrollY > 50;
            if (shouldBeScrolled !== navScrolled) {
                navScrolled = shouldBeScrolled;
                navEl.classList.toggle('scrolled', shouldBeScrolled);
            }
            scrollTicking = false;
        }
        window.addEventListener('scroll', () => {
            if (scrollTicking) return;
            scrollTicking = true;
            requestAnimationFrame(syncNavScrollState);
        }, { passive: true });
        syncNavScrollState();
    }

    // Location overlay toggle and selection
    const locationBtn = document.getElementById('locationBtn');
    const locationOverlay = document.getElementById('locationDropdown');
    const narrowPickerQuery = window.matchMedia('(max-width: 768px)');

    function getLocationLinks() {
        return locationOverlay ? Array.from(locationOverlay.querySelectorAll('a')) : [];
    }

    function getLocationLinkFromEvent(target) {
        const link = target && typeof target.closest === 'function' ? target.closest('a') : null;
        if (!link || !locationOverlay || !locationOverlay.contains(link)) return null;
        return link;
    }

    if (locationBtn && locationOverlay) {
        const closeBtn = locationOverlay.querySelector('.location-dropdown-close');
        let opener;
        let restoreBackground;
        let previousOverflow;

        function openLocationOverlay(trigger) {
            if (restoreBackground) return;
            opener = trigger;
            previousOverflow = document.body.style.overflow;
            locationOverlay.classList.add('open');
            if (navEl) navEl.classList.add('location-open');
            requestAnimationFrame(syncLocationSelectionLinks);
            restoreBackground = window.TMA11y.inertOutside(locationOverlay);
            document.body.style.overflow = 'hidden';
            closeBtn?.focus({ preventScroll: true });
        }
        function closeLocationOverlay() {
            if (!restoreBackground) return;
            locationOverlay.classList.remove('open');
            if (navEl) navEl.classList.remove('location-open');
            restoreBackground();
            restoreBackground = null;
            document.body.style.overflow = previousOverflow;
            opener?.focus({ preventScroll: true });
        }

        locationBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            openLocationOverlay(locationBtn);
        });
        document.addEventListener('tm:location-picker:open', (event) => {
            openLocationOverlay(event.detail?.trigger || document.activeElement);
        });
        locationOverlay.addEventListener('keydown', (event) => {
            if (event.key !== 'Escape' || event.defaultPrevented) return;
            event.preventDefault();
            closeLocationOverlay();
        });

        // Close button
        if (closeBtn) {
            closeBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                closeLocationOverlay();
            });
        }

        // Close on clicking overlay background (not content)
        locationOverlay.addEventListener('click', (e) => {
            if (e.target === locationOverlay) {
                closeLocationOverlay();
            }
        });

        // Handle hydrated location links through delegation; the link list can change after locations load.
        function previewLocation(e) {
            if (narrowPickerQuery.matches) return;
            const link = getLocationLinkFromEvent(e.target);
            const slug = getLocationSlug(link);
            if (slug) showLocationInfo(slug);
        }
        locationOverlay.addEventListener('mouseover', previewLocation);
        locationOverlay.addEventListener('focusin', previewLocation);

        locationOverlay.addEventListener('click', (e) => {
            const link = getLocationLinkFromEvent(e.target);
            if (!link) return;

            syncLocationSelectionLinks();
            const cityName = link.dataset.city;
            const slug = getLocationSlug(link);
            if (cityName) {
                const overlayTrack = slug ? { cta_id: 'nav_location_overlay' } : undefined;
                if (!isSameWindowNavigationClick(e, link)) {
                    closeLocationOverlay();
                    return;
                }

                syncAllLocations(cityName, slug, overlayTrack);
            }

            // Non-location overlay links or modifier clicks: close overlay and let the browser follow href.
            closeLocationOverlay();
        });
    }

    function getLocationSlug(link) {
        if (link && link.dataset && link.dataset.tmLocationSlug) return link.dataset.tmLocationSlug;
        const href = (link && (link.getAttribute('data-tm-location-base-href') || link.getAttribute('href')) || '').trim();
        if (!href) return '';
        if (isExternalLocationLink(link)) return '';
        let pathname = href;
        try {
            pathname = new URL(href, window.location.origin).pathname;
        } catch (e) {
            pathname = href.split('#')[0].split('?')[0];
        }
        return pathname
            .replace(/^(\.\/|\.\.\/)+/, '')
            .replace(/^\//, '')
            .replace(/\.html$/, '');
    }

    function isExternalLocationLink(link) {
        if (!link) return false;
        if (link.dataset && link.dataset.tmExternalLocation === 'true') return true;
        const href = (link.getAttribute('href') || '').trim();
        if (!href || !/^https?:\/\//i.test(href)) return false;
        try {
            return new URL(href, window.location.origin).origin !== window.location.origin;
        } catch (e) {
            return true;
        }
    }

    function isSameWindowNavigationClick(event, link) {
        if (!link || !isPlainPrimaryClick(event)) return false;
        const target = (link.getAttribute('target') || '').toLowerCase();
        return !target || target === '_self';
    }

    function isPlainPrimaryClick(event) {
        return !!event
            && !event.defaultPrevented
            && event.button === 0
            && !event.metaKey
            && !event.ctrlKey
            && !event.shiftKey
            && !event.altKey;
    }

    function setMultilineText(el, value) {
        if (!el) return;
        el.textContent = String(value || '');
        el.style.whiteSpace = 'pre-line';
    }

    function renderMapEmbed(target, embedUrl) {
        if (!target) return;
        target.textContent = '';
        if (!embedUrl) {
            target.style.display = 'none';
            return;
        }
        const iframe = document.createElement('iframe');
        iframe.src = embedUrl;
        iframe.loading = 'lazy';
        iframe.referrerPolicy = 'no-referrer-when-downgrade';
        iframe.title = translate('a11y.map', 'Map');
        target.appendChild(iframe);
        target.style.display = 'block';
    }

    // Show location info in overlay panel
    function showLocationInfo(locationRef) {
        const infoPanel = document.getElementById('locationInfo');
        if (!infoPanel) return;
        const empty = infoPanel.querySelector('.location-info-empty');
        const details = infoPanel.querySelector('.location-info-details');
        const mapEl = document.getElementById('locationMap');
        const context = getLocationContext();
        if (!context || typeof context.getOverlayView !== 'function' || !details) return;

        const overlayView = context.getOverlayView(locationRef);
        if (!overlayView || !overlayView.location) return;
        const data = overlayView.location;
        activeLocationInfoRef = locationRef;

        const locationName = localizedLocationName(overlayView.location, data.name);
        infoPanel.querySelector('.location-info-name').textContent = locationName;
        const addrEl = infoPanel.querySelector('.location-info-address');
        setAddressText(addrEl, data.addressText, locationName);
        addrEl.href = data.mapDirectionsUrl || '#';
        infoPanel.querySelector('.location-info-phone').textContent = data.phone;
        setMultilineText(infoPanel.querySelector('.location-info-hours'), translateHoursText(data.hoursText));
        var bookBtn = infoPanel.querySelector('.location-info-book');
        if (bookBtn) {
            bookBtn.textContent = translate(overlayView.bookLabelKey, overlayView.bookLabelFallback);
            if (context && typeof context.applyBookingCtaView === 'function') {
                context.applyBookingCtaView(bookBtn, overlayView.cta);
            }
        }

        renderMapEmbed(mapEl, data.mapEmbedUrl);

        if (empty) {
            empty.hidden = true;
        }
        details.hidden = false;
    }

    function syncNavLocationState(loc) {
        const mainLocText = document.getElementById('locationText');
        if (mainLocText && loc && (loc.shortName || loc.name)) {
            mainLocText.textContent = localizedLocationName(loc, loc.shortName || loc.name);
        }
        if (loc && (loc.id || loc.slug)) {
            showLocationInfo(loc.id || loc.slug);
        }
        updateLocationScopedLinks();
    }

    const navLoadContext = getLocationContext();
    if (navLoadContext && navLoadContext.ready && typeof navLoadContext.ready.then === 'function') {
        navLoadContext.ready.then(function () {
            const cur = typeof navLoadContext.getCurrent === 'function' ? navLoadContext.getCurrent() : null;
            syncNavLocationState(cur);
        });
    }

    if (navLoadContext && typeof navLoadContext.subscribe === 'function') {
        navLoadContext.subscribe(function (loc) {
            syncNavLocationState(loc);
        });
    }

    document.addEventListener('tm:locations-ready', function (event) {
        syncNavLocationState(event.detail || null);
    });

    document.addEventListener('tm:location-changed', function (event) {
        syncNavLocationState(event.detail || null);
    });

    document.addEventListener('tm:language-changed', function () {
        if (activeLocationInfoRef) showLocationInfo(activeLocationInfoRef);
    });
})();
