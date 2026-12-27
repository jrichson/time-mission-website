/**
 * Sends the contact form without leaving the page, so a problem shows on the form in the
 * visitor's language and nothing they typed is lost. Waits for the Turnstile spam check
 * when it is still running. Without this script the form still posts normally.
 */
(function () {
    'use strict';

    var TOKEN_WAIT_MS = 15000;
    var POLL_MS = 200;
    var SUCCESS_PATH = '/contact-thank-you';
    var MESSAGES = {
        checking: ['contact.form.checking', 'One moment, finishing the spam check…'],
        sending: ['contact.form.sending', 'Sending your message…'],
        protection_incomplete: ['contact.form.protectionIncomplete', "The spam check didn't finish, so your message wasn't sent. Try again, or turn off your ad blocker for this page."],
        protection_failed: ['contact.form.protectionFailed', "The spam check expired, so your message wasn't sent. Please press Send again."],
        rate_limited: ['contact.form.rateLimited', "You've sent several messages already. Please wait an hour, or contact us directly."],
        invalid_email: ['contact.form.invalidEmail', 'Please check your email address.'],
        invalid_phone: ['contact.form.invalidPhone', 'Please check your phone number.'],
        failed: ['contact.form.failed', "Sorry, we couldn't send your message. Please contact us directly by phone or email."],
    };
    var FIELD_FOR_CODE = { invalid_email: 'email', invalid_phone: 'phone' };

    function text(name) {
        var message = MESSAGES[name] || MESSAGES.failed;
        return window.TMI18n && typeof window.TMI18n.text === 'function'
            ? window.TMI18n.text(message[0], message[1])
            : message[1];
    }

    function token(form) {
        var input = form.querySelector('[name="cf-turnstile-response"]');
        return input ? input.value : '';
    }

    function waitForToken(form) {
        var started = Date.now();
        return new Promise(function (resolve, reject) {
            (function check() {
                if (token(form)) resolve();
                else if (Date.now() - started >= TOKEN_WAIT_MS) reject(new Error('protection_incomplete'));
                else window.setTimeout(check, POLL_MS);
            })();
        });
    }

    // Each token works once, so every failed send needs a new one.
    function resetProtection(form) {
        var container = form.querySelector('[data-tm-turnstile]');
        if (!container || !window.turnstile || typeof window.turnstile.reset !== 'function') return;
        try { window.turnstile.reset(container); } catch (_) { /* widget not drawn yet */ }
    }

    function send(form) {
        return fetch(form.getAttribute('action'), {
            // The form handler rejects multipart bodies, so send it URL-encoded.
            body: new URLSearchParams(new FormData(form)),
            credentials: 'same-origin',
            headers: { accept: 'application/json' },
            method: 'POST',
        }).then(function (response) {
            return response.json().catch(function () { return {}; }).then(function (body) {
                if (!response.ok || !body.ok) throw new Error(body.code || 'failed');
            });
        });
    }

    function bind(form) {
        var status = form.querySelector('[data-contact-status]');
        var button = form.querySelector('button[type="submit"]');
        var pending = false;

        function setStatus(name, state) {
            if (!status) return;
            status.setAttribute('data-state', state);
            status.textContent = name ? text(name) : '';
        }

        function setPending(value) {
            pending = value;
            if (button) button.setAttribute('aria-disabled', String(value));
        }

        form.addEventListener('submit', function (event) {
            event.preventDefault();
            if (pending) {
                // Not a second attempt: keep it out of the submit counts.
                event.stopImmediatePropagation();
                return;
            }
            setPending(true);
            setStatus(token(form) ? 'sending' : 'checking', 'busy');
            waitForToken(form)
                .then(function () {
                    setStatus('sending', 'busy');
                    return send(form);
                })
                .then(function () {
                    window.location.assign(SUCCESS_PATH);
                })
                .catch(function (error) {
                    var code = MESSAGES[error.message] ? error.message : 'failed';
                    setPending(false);
                    resetProtection(form);
                    setStatus(code, 'error');
                    var field = FIELD_FOR_CODE[code] && form.querySelector('[name="' + FIELD_FOR_CODE[code] + '"]');
                    (field || status || form).focus();
                });
        }, true);

        // Coming back with the Back button can restore the page mid-send with a used token.
        window.addEventListener('pageshow', function (event) {
            if (!event.persisted) return;
            setPending(false);
            setStatus('', '');
            resetProtection(form);
        });
    }

    if (!window.fetch || !window.FormData || !window.URLSearchParams) return;
    document.querySelectorAll('form[data-tm-form="contact"]').forEach(bind);
})();
