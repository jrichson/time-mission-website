// ==========================================
// BOOKING NAVIGATION ADAPTERS
// ==========================================
(function () {
    'use strict';

    var BookingJourney = window.TMBookingJourney;
    if (!BookingJourney) throw new Error('TMBookingJourney must load before booking-navigation-adapters.js');

    var panelGetter = function () { return document.getElementById('ticketPanel'); };

    function configure(options) {
        var opts = options || {};
        if (typeof opts.getPanelEl === 'function') panelGetter = opts.getPanelEl;
    }

    function panelEl() {
        return panelGetter ? panelGetter() : document.getElementById('ticketPanel');
    }

    function navigateToHref(href) {
        if (window.TMNavigation) href = window.TMNavigation.href(href);
        href = BookingJourney.decorateOutboundUrl(href);
        if (BookingJourney.isExternalHttpUrl(href) && typeof window.open === 'function') {
            var opened = window.open(href, '_blank', 'noopener');
            if (opened && typeof opened.opener !== 'undefined') opened.opener = null;
            return;
        }
        window.location.assign(href);
    }

    function bookingFrameProvider() {
        return window.TMBookingFrame || null;
    }

    function briqProvider() {
        return window.TMBookingBriq || null;
    }

    function setBriqPanelMode(enabled) {
        var panel = panelEl();
        if (!panel || !panel.classList) return;
        if (enabled) panel.classList.add('ticket-panel--briq');
        else panel.classList.remove('ticket-panel--briq');
    }

    function hideBriqWidget(options) {
        var provider = briqProvider();
        if (provider && typeof provider.close === 'function') {
            provider.close(options);
            return;
        }
        setBriqPanelMode(false);
    }

    function openBriqWidget(loc) {
        var provider = briqProvider();
        if (provider && typeof provider.open === 'function') provider.open(loc);
    }

    function showBookingFrame(loc, href) {
        var frame = bookingFrameProvider();
        return !!(frame && typeof frame.show === 'function' && frame.show(loc, BookingJourney.decorateOutboundUrl(href)));
    }

    // The checkout without the linker's _gl, which changes on every decoration.
    function rollerCheckoutIdentity(url) {
        return String(url || '').replace(/([?&])_gl=[^&#]*&?/, '$1').replace(/[?&](#|$)/, '$1');
    }

    var ROLLER_SCRIPT_SRC = 'https://cdn.rollerdigital.com/scripts/widget/checkout_iframe.js';

    function addResourceHint(rel, href, options) {
        var opts = options || {};
        var links = document.head ? document.head.querySelectorAll('link[data-tm-booking-hint]') : [];
        for (var i = 0; i < links.length; i += 1) {
            if (links[i].rel !== rel || links[i].getAttribute('href') !== href) continue;
            // A connection opened earlier closes after a few idle seconds; re-adding the hint reopens it.
            if (!opts.refresh) return;
            links[i].parentNode.removeChild(links[i]);
            break;
        }
        var link = document.createElement('link');
        link.rel = rel;
        link.href = href;
        if (opts.as) link.as = opts.as;
        link.setAttribute('data-tm-booking-hint', '');
        document.head.appendChild(link);
    }

    // Get ahead of a likely Roller checkout: open the connections its script and checkout page
    // need, and put the script in the browser cache. Nothing of Roller's runs until the click.
    function warmRollerCheckout(checkoutUrl, options) {
        var origin = '';
        try {
            var parsed = new URL(String(checkoutUrl || '').trim());
            if (parsed.protocol === 'https:') origin = parsed.origin;
        } catch (e) {
            origin = '';
        }
        if (!origin || !document.head) return false;
        var refresh = !!(options && options.refresh);
        addResourceHint('preconnect', new URL(ROLLER_SCRIPT_SRC).origin, { refresh: refresh });
        addResourceHint('preconnect', origin, { refresh: refresh });
        if (!document.getElementById('roller-checkout')) {
            addResourceHint('prefetch', ROLLER_SCRIPT_SRC, { as: 'script' });
        }
        return true;
    }

    function showRollerCheckout(loc, href, fallback) {
        var checkoutUrl = BookingJourney.decorateOutboundUrl(
            String(href || '').trim()
            || (loc && loc.rollerCheckoutUrl && String(loc.rollerCheckoutUrl).trim())
            || ''
        );
        if (!checkoutUrl) return fallback();

        var existing = document.getElementById('roller-checkout');
        if (existing && rollerCheckoutIdentity(existing.getAttribute('data-checkout')) === rollerCheckoutIdentity(checkoutUrl)) {
            // A pending load already has one opener. Do not queue extra opens on rapid clicks.
            if (window.RollerCheckout && typeof window.RollerCheckout.show === 'function') window.RollerCheckout.show();
            return;
        }
        if (existing) existing.remove();

        var script = document.createElement('script');
        script.id = 'roller-checkout';
        script.src = ROLLER_SCRIPT_SRC;
        script.async = true;
        script.setAttribute('data-checkout', checkoutUrl);
        function finish(event) {
            if (document.getElementById('roller-checkout') !== script) return;
            if (event.type === 'load' && window.RollerCheckout && typeof window.RollerCheckout.show === 'function') {
                window.RollerCheckout.show();
                return;
            }
            // A failed script will never fire again. The next click must be able to retry.
            script.remove();
            fallback();
        }
        script.addEventListener('load', finish, { once: true });
        script.addEventListener('error', finish, { once: true });
        document.head.appendChild(script);
    }

    var navigationHandlers = {
        'external-site': function (action) {
            navigateToHref(action.href);
            return true;
        },
        'briq-widget': function (_action, loc) {
            openBriqWidget(loc);
            return true;
        },
        roller: function (action, loc) {
            showRollerCheckout(loc, action.href, function () { showBookingFrame(loc, action.href); });
            return true;
        },
        iframe: function (action, loc) {
            showBookingFrame(loc, action.href);
            return true;
        },
        link: function (action) {
            navigateToHref(action.href);
            return true;
        },
    };

    function execute(action, loc) {
        var resolvedAction = action || {};
        var provider = resolvedAction.provider || resolvedAction.type || 'link';
        var handler = navigationHandlers[provider] || navigationHandlers.link;
        return handler(resolvedAction, loc);
    }

    window.TMBookingNavigationAdapters = {
        configure: configure,
        execute: execute,
        hideBriqWidget: hideBriqWidget,
        navigateToHref: navigateToHref,
        setBriqPanelMode: setBriqPanelMode,
        showBookingFrame: showBookingFrame,
        warmRollerCheckout: warmRollerCheckout,
    };
})();
