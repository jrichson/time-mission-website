import { bookingPage } from './booking-pilot-scope.js';
import { startPassive } from './philadelphia-observer.js?v=3';

const endpoint = 'https://www.timemission.com/api/booking-journey';
// Reuse existing grants and honor previous withdrawals across the approved US pages.
const key = 'tm.phl.passive.dec26';
const proofFormat = /^[a-f0-9]{64}$/;
let started = false;

function allowed() {
    return window.__TM_TAGGING_CONFIG__?.consent_profile === 'us_open'
        && window.__TM_CONSENT_STATE__?.analytics_storage === 'granted'
        && navigator.globalPrivacyControl !== true;
}

function request(proof, payload) {
    const final = !payload || !!payload.journey;
    return fetch(endpoint, {
        method: payload ? 'POST' : 'DELETE',
        headers: { 'Content-Type': 'application/json', ...(proof ? { 'X-TM-Grant': proof } : {}) },
        body: payload ? JSON.stringify(payload) : undefined,
        keepalive: final, credentials: 'omit', referrerPolicy: 'no-referrer',
        // WebKit sends a null Origin with same-origin mode plus no-referrer.
        mode: 'cors', redirect: 'error', cache: 'no-store',
        signal: final ? undefined : AbortSignal.timeout(2000),
    });
}

async function withdraw(grant) {
    // Keep a denial across visits. Retry an interrupted erasure on the next visit.
    const proof = grant?.proof;
    const pending = JSON.stringify({ denied: true, proof });
    localStorage.setItem(key, pending);
    if (typeof proof === 'string' && proofFormat.test(proof)) {
        const response = await request(proof);
        if (response.status === 204) localStorage.setItem(key, '{"denied":true}');
    }
}

export async function startPilot() {
    if (window !== top || location.origin !== new URL(endpoint).origin) return;
    const saved = () => JSON.parse(localStorage.getItem(key));
    if (Date.now() >= Date.UTC(2027, 0, 14, 1, 39, 4)) {
        localStorage.removeItem(key);
        return;
    }
    if (!allowed() || saved()?.denied) return withdraw(saved());
    // Allow withdrawal after collection closes, until the approved purge deadline.
    const ends = Date.UTC(2027, 0, 13, 5, 13, 37);
    if (Date.now() >= ends) return;
    const path = location.pathname;
    if (started || !bookingPage(path) || !navigator.locks || window.__tmBookingJourney) return;
    started = true;
    let stopped = false, handle, bridge, grant;
    function valid() {
        return !stopped && allowed() && grant && Date.now() < Math.min(ends, grant.expires * 1000)
            && saved()?.proof === grant.proof && location.pathname === path;
    }
    function stop() {
        stopped = true;
        handle?.stop();
        if (bridge && window.__tmBookingJourney === bridge) delete window.__tmBookingJourney;
        window.removeEventListener('click', earlyClick, true);
        window.removeEventListener('storage', changed);
        window.removeEventListener('tm:consent-updated', changed);
        window.removeEventListener('pagehide', stop);
    }
    function changed(event) {
        if (!allowed() || (event.type === 'storage' && (!event.key || event.key === key)
            && (!grant || !valid()))) stop();
    }
    function earlyClick(event) {
        if (event.isTrusted && event.target.closest?.('[data-tm-booking-trigger], [data-tm-roller-checkout]')) stop();
    }
    window.addEventListener('tm:consent-updated', changed);
    window.addEventListener('pagehide', stop);
    window.addEventListener('click', earlyClick, true);
    try {
        await navigator.locks.request(key, async () => {
            if (stopped || !allowed() || saved()?.denied) return;
            grant = saved();
            if (grant) {
                // Revalidate even a cached December expiry. Only the server can carry a grant forward.
                if (!proofFormat.test(grant.proof)) return stop();
                const check = await request(grant.proof, { check: grant.visitor });
                if (check.status !== 204) return stop();
                const expires = Number(check.headers.get('X-TM-Expires'));
                if (Number.isSafeInteger(expires) && expires > 0) grant.expires = expires;
            } else {
                const response = await request(null, { profile: 'us_open', analytics_storage: 'granted' });
                if (response.status !== 200) return;
                grant = await response.json();
                if (!proofFormat.test(grant.proof) || !Number.isSafeInteger(grant.expires)) return stop();
                if (!allowed() || saved()?.denied) return withdraw(grant);
                localStorage.setItem(key, JSON.stringify(grant));
            }
        });
        if (!valid() || window.__tmBookingJourney) return stop();
        window.addEventListener('storage', changed);
        window.removeEventListener('click', earlyClick, true);
        handle = startPassive({ visitor: grant.visitor, explicitGrant: valid,
            submit(snapshot) { if (valid()) return request(grant.proof, snapshot); },
        });
        if (!handle.read()) return stop();
        // Finalize a snapshot before removing the listener on navigation.
        window.removeEventListener('pagehide', stop);
        window.addEventListener('pagehide', stop);
        bridge = Object.freeze({ observe: handle.observe });
        window.__tmBookingJourney = bridge;
    } catch { stop(); }
}

// A cached v3 consent bridge must still be able to request withdrawal.
export { startPilot as philadelphia };
