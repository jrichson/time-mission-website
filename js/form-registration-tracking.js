/**
 * First-party and Klaviyo registrations -> GTM CompleteRegistration.
 * Sends hashed user data only for consented first-party forms; Klaviyo form
 * metadata stays out of dataLayer.
 */
(function () {
    'use strict';

    var EVENT_NAME = 'COMPLETE_REGISTRATION';
    var KLAVIYO_EVENT_NAME = 'klaviyoForms';
    var KLAVIYO_BACKUP_EVENT_NAME = 'tm:klaviyo-backup-submit';
    var PROTECTION_WAIT_MS = 15000;
    var NEWSLETTER_MESSAGES = {
        sending: ['newsletter.form.sending', 'Signing you up…'],
        success: ['newsletter.form.success', "You're signed up. Thank you!"],
        protection_incomplete: ['newsletter.form.protectionIncomplete', "The spam check didn't finish, so you're not signed up yet. Try again, or turn off your ad blocker for this page."],
        protection_failed: ['newsletter.form.protectionFailed', "The spam check expired, so you're not signed up yet. Please try again."],
        rate_limited: ['newsletter.form.rateLimited', 'Too many tries. Please wait an hour and try again.'],
        'invalid_email': ['contact.form.invalidEmail', 'Please check your email address.'],
        failed: ['newsletter.form.failed', "Sorry, we couldn't sign you up. Please try again later."],
    };
    var EMAIL_FIELD_NAMES = ['email'];
    var FIRST_FIELD_NAMES = ['given_name', 'first_name', 'firstname', 'name'];
    var LAST_FIELD_NAMES = ['family_name', 'last_name', 'lastname'];

    function clean(value, maxLength) {
        return String(value || '').replace(/\s+/g, ' ').trim().slice(0, maxLength || 200);
    }

    function lower(value) {
        return clean(value, 320).toLowerCase();
    }

    function fieldValue(formData, names) {
        for (var i = 0; i < names.length; i += 1) {
            var value = formData.get(names[i]);
            if (typeof value === 'string' && clean(value)) return clean(value, 320);
        }
        return '';
    }

    function consentState() {
        return (window.__TM_CONSENT_STATE__ && typeof window.__TM_CONSENT_STATE__ === 'object')
            ? window.__TM_CONSENT_STATE__
            : {};
    }

    function consentProfile() {
        return (window.__TM_TAGGING_CONFIG__ && window.__TM_TAGGING_CONFIG__.consent_profile) || 'global_strict';
    }

    function granted(value) {
        return String(value || '').toLowerCase() === 'granted';
    }

    function denied(value) {
        return String(value || '').toLowerCase().indexOf('denied') === 0;
    }

    function canSendUserData(formData) {
        if (String(formData.get('marketing_opt_in') || '').toLowerCase() !== 'yes') return false;
        var state = consentState();
        if (consentProfile() === 'us_open') return !denied(state.ad_user_data);
        return granted(state.ad_user_data);
    }

    function hex(buffer) {
        var bytes = Array.prototype.slice.call(new Uint8Array(buffer));
        return bytes.map(function (byte) {
            return byte.toString(16).padStart(2, '0');
        }).join('');
    }

    function sha256(value) {
        if (!value || !window.crypto || !window.crypto.subtle || typeof TextEncoder === 'undefined') {
            return Promise.resolve('');
        }
        return window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)).then(hex);
    }

    function eventId() {
        return window.crypto && typeof window.crypto.randomUUID === 'function'
            ? window.crypto.randomUUID()
            : 'tm-reg-' + Date.now() + '-' + Math.random().toString(36).slice(2, 11);
    }

    function locationSlug(formData) {
        return lower(formData.get('location')).replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-').replace(/^-+|-+$/g, '');
    }

    function pageLocationSlug() {
        var body = document.body;
        var value = body && body.dataset ? body.dataset.location : '';
        return lower(value).replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-').replace(/^-+|-+$/g, '');
    }

    function consentSnapshot() {
        return {
            ad_storage: String(consentState().ad_storage || ''),
            analytics_storage: String(consentState().analytics_storage || ''),
            ad_user_data: String(consentState().ad_user_data || ''),
            ad_personalization: String(consentState().ad_personalization || ''),
        };
    }

    function buildUserData(formData) {
        if (!canSendUserData(formData)) return Promise.resolve({});
        var userData = {};
        return Promise.all([
            sha256(lower(fieldValue(formData, EMAIL_FIELD_NAMES))),
            sha256(lower(fieldValue(formData, FIRST_FIELD_NAMES))),
            sha256(lower(fieldValue(formData, LAST_FIELD_NAMES))),
        ]).then(function (hashes) {
            if (hashes[0]) userData.sha256_email_address = hashes[0];
            if (hashes[1]) userData.sha256_first_name = hashes[1];
            if (hashes[2]) userData.sha256_last_name = hashes[2];
            return userData;
        });
    }

    function pushRegistration(form, formData) {
        return buildUserData(formData).then(function (userData) {
            window.dataLayer = window.dataLayer || [];
            var formName = clean(form.getAttribute('name') || form.getAttribute('data-tm-form') || 'newsletter', 80);
            var location = locationSlug(formData);
            var parameters = {
                FORM_NAME: formName,
                PAGE_PATH: window.location.pathname || '/',
                CONSENT_PROFILE: consentProfile(),
                CONSENT_SNAPSHOT: consentSnapshot(),
            };
            if (location && location !== 'general') parameters.LOCATION_SLUG = location;

            var payload = {
                event: EVENT_NAME,
                event_name: EVENT_NAME,
                event_id: eventId(),
                timestamp: new Date().toISOString(),
                page_path: window.location.pathname || '/',
                form_name: formName,
                conversion_source: 'site_form',
                ga4_event_name: 'complete_registration',
                standard_event_name: 'CompleteRegistration',
                parameters: parameters,
            };
            if (Object.keys(userData).length) payload.user_data = userData;
            window.dataLayer.push(payload);
        });
    }

    function klaviyoFormElement(formId) {
        if (!/^[a-z0-9]+$/i.test(formId)) return null;
        return document.querySelector('[data-tm-klaviyo-form-id="' + formId + '"]')
            || document.querySelector('.klaviyo-form-' + formId);
    }

    function klaviyoFormName(formId) {
        var formElement = klaviyoFormElement(formId);
        var configuredName = formElement && typeof formElement.getAttribute === 'function'
            ? formElement.getAttribute('data-tm-form-name')
            : '';
        return clean(configuredName || 'klaviyo_' + formId, 80);
    }

    function pushKlaviyoRegistration(detail, provider) {
        var formId = clean(detail && detail.formId, 80);
        if (!formId) return;

        var formVersionId = clean(detail.formVersionId, 80);
        var formName = klaviyoFormName(formId);
        var location = pageLocationSlug();
        var parameters = {
            FORM_ID: formId,
            FORM_NAME: formName,
            PAGE_PATH: window.location.pathname || '/',
            PROVIDER: provider,
            CONSENT_PROFILE: consentProfile(),
            CONSENT_SNAPSHOT: consentSnapshot(),
        };
        if (formVersionId) parameters.FORM_VERSION_ID = formVersionId;
        if (location) parameters.LOCATION_SLUG = location;

        var payload = {
            event: EVENT_NAME,
            event_name: EVENT_NAME,
            event_id: eventId(),
            timestamp: new Date().toISOString(),
            page_path: window.location.pathname || '/',
            form_id: formId,
            form_name: formName,
            conversion_source: 'klaviyo_form',
            ga4_event_name: 'complete_registration',
            standard_event_name: 'CompleteRegistration',
            parameters: parameters,
        };
        if (formVersionId) payload.form_version_id = formVersionId;

        window.dataLayer = window.dataLayer || [];
        window.dataLayer.push(payload);
    }

    function bindKlaviyoForms() {
        if (window.__TM_KLAVIYO_REGISTRATION_TRACKING__) return;
        window.__TM_KLAVIYO_REGISTRATION_TRACKING__ = true;
        window.addEventListener(KLAVIYO_EVENT_NAME, function (event) {
            var detail = event && event.detail;
            if (!detail || detail.type !== 'submit') return;
            pushKlaviyoRegistration(detail, 'klaviyo');
        });
        // First-party backup shown when Klaviyo is blocked: same event, told apart only by PROVIDER.
        window.addEventListener(KLAVIYO_BACKUP_EVENT_NAME, function (event) {
            pushKlaviyoRegistration(event && event.detail, 'klaviyo_backup');
        });
    }

    function text(code) {
        var message = NEWSLETTER_MESSAGES[code] || NEWSLETTER_MESSAGES.failed;
        return window.TMI18n && typeof window.TMI18n.text === 'function'
            ? window.TMI18n.text(message[0], message[1])
            : message[1];
    }

    function setStatus(form, code, state) {
        var status = form.querySelector('[data-newsletter-status]');
        if (!status) return;
        status.setAttribute('data-state', state);
        status.textContent = text(code);
    }

    // The spam check loads after the page, so an early click waits for it.
    function waitForProtection(form) {
        var started = Date.now();
        return new Promise(function (resolve, reject) {
            (function check() {
                var token = form.querySelector('[name="cf-turnstile-response"]');
                if (!form.querySelector('[data-tm-turnstile]') || (token && token.value)) resolve();
                else if (Date.now() - started >= PROTECTION_WAIT_MS) reject(new Error('protection_incomplete'));
                else window.setTimeout(check, 200);
            })();
        });
    }

    // Each token works once, so another try needs a new one.
    function resetProtection(form) {
        var container = form.querySelector('[data-tm-turnstile]');
        if (!container || !window.turnstile || typeof window.turnstile.reset !== 'function') return;
        try { window.turnstile.reset(container); } catch (_) { /* widget not drawn yet */ }
    }

    function submitForm(form) {
        if (form.getAttribute('data-tm-registration-pending') === '1') return Promise.resolve();
        form.setAttribute('data-tm-registration-pending', '1');
        setStatus(form, 'sending', 'busy');
        var formData;
        return waitForProtection(form)
            .then(function () {
                formData = new FormData(form);
                return fetch(form.getAttribute('action') || '/api/newsletter', {
                    // The form handler rejects multipart bodies, so send it URL-encoded.
                    body: new URLSearchParams(formData),
                    credentials: 'same-origin',
                    headers: { accept: 'application/json' },
                    method: (form.getAttribute('method') || 'POST').toUpperCase(),
                });
            })
            .then(function (response) {
                return response.json().catch(function () {
                    return {};
                }).then(function (body) {
                    if (!response.ok || !body.ok) throw new Error(body.code || 'failed');
                });
            })
            .then(function () {
                // Confirmed here, not on /contact-thank-you: that page counts a contact form lead.
                setStatus(form, 'success', 'success');
                form.reset();
                // The signup is saved, so a tracking problem must not show as a failed signup.
                return Promise.resolve(pushRegistration(form, formData)).catch(function () {});
            })
            .catch(function (error) {
                setStatus(form, error && error.message, 'error');
            })
            .then(function () {
                form.removeAttribute('data-tm-registration-pending');
                resetProtection(form);
            });
    }

    function bind(form) {
        if (!form || form.getAttribute('data-tm-form') !== 'newsletter') return;
        if (form.getAttribute('data-tm-registration-tracking') === '1') return;
        if (!window.fetch || !window.FormData) return;
        form.setAttribute('data-tm-registration-tracking', '1');
        var status = document.createElement('p');
        status.className = 'newsletter-status';
        status.setAttribute('data-newsletter-status', '');
        status.setAttribute('role', 'status');
        form.appendChild(status);
        form.addEventListener('submit', function (event) {
            if (form.checkValidity && !form.checkValidity()) return;
            event.preventDefault();
            return submitForm(form);
        });
    }

    function init() {
        document.querySelectorAll('form[data-tm-form="newsletter"]').forEach(bind);
    }

    bindKlaviyoForms();
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else init();
})();
