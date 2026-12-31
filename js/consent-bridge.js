/**
 * Consent Mode v2 — programmatic updates for a future CMP.
 * Default consent is set in SiteHead (Astro) before GTM loads.
 */
(function () {
    'use strict';

    function emitConsentUpdated(state) {
        var detail = Object.assign({}, state || {});
        try {
            document.dispatchEvent(
                new CustomEvent('tm:consent-updated', {
                    detail: detail,
                })
            );
        } catch (e) {}
        try {
            window.dispatchEvent(
                new CustomEvent('tm:consent-updated', {
                    detail: detail,
                })
            );
        } catch (e) {}
    }

    window.TMConsent = {
        /**
         * @param {Record<string, string>} settings Consent Mode fields, e.g. { analytics_storage: 'granted' }
         */
        update: function (settings) {
            var update = settings || {};
            var current = window.__TM_CONSENT_STATE__ && typeof window.__TM_CONSENT_STATE__ === 'object'
                ? window.__TM_CONSENT_STATE__
                : {};
            window.__TM_CONSENT_STATE__ = Object.assign({}, current, update);
            if (typeof window.gtag === 'function') {
                window.gtag('consent', 'update', update);
            }
            emitConsentUpdated(window.__TM_CONSENT_STATE__);
            return window.__TM_CONSENT_STATE__;
        },
    };
    // Only approved US ROLLER pages may start a journey. Honor withdrawal on other US pages too.
    if (window === window.top && location.origin === 'https://www.timemission.com'
        && window.__TM_TAGGING_CONFIG__?.consent_profile === 'us_open') {
        function updatePilot() {
            const denied = window.__TM_CONSENT_STATE__?.analytics_storage === 'denied'
                || navigator.globalPrivacyControl === true;
            try {
                if (Date.now() >= Date.UTC(2027, 0, 14, 1, 39, 4)) {
                    localStorage.removeItem('tm.phl.passive.dec26');
                    return;
                }
                if (!/^\/(?:es\/)?(?:(?:groups\/inquire|group-form-thank-you)\/)?(?:mount-prospect|philadelphia|manassas|houston|orland-park|dallas|nashville)(?:\/|$)/.test(location.pathname)
                    && !(denied && localStorage.getItem('tm.phl.passive.dec26'))) return;
                import('/js/philadelphia-passive.js?v=5').then(module => module.startPilot()).catch(() => {});
            } catch { /* Storage unavailable. Keep normal consent and booking behavior. */ }
        }
        window.addEventListener('tm:consent-updated', updatePilot);
        updatePilot();
    }
})();
