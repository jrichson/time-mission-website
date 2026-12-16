// Private observer for the existing CrossTrack listener. No automatic start, SDK lookup or dataLayer writes.
const site = 'https://www.timemission.com';
const checkout = 'https://book.philadelphia.timemission.com';
const home = checkout + '/timemissionphiladelphiapa/onlinecheckout/en-us/home';
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const off = { read: () => null, observe() {}, stop() {} };

let started = false;

function frames() {
    return [...document.querySelectorAll('iframe[src]')].filter(f => f.src.startsWith(checkout + '/'));
}

export function startPassive({ explicitGrant, visitor, submit }) {
    if (started || !uuid.test(visitor) || window !== top || location.origin !== site
        || location.pathname !== '/philadelphia' || !crypto.randomUUID || !crypto.subtle) return off;

    started = true; // At most one observer per document, including repeated GTM triggers.
    let snapshot, frame, source, observer;
    let stopped = false;
    let hashing = 0;
    function granted() {
        try {
            return window.__TM_CONSENT_STATE__?.analytics_storage === 'granted' && explicitGrant() === true;
        } catch { return false; }
    }

    // One final snapshot. Never send a provisional purchase that a later conflict could invalidate.
    function finish() {
        if (!snapshot || !current()) return close();
        if (snapshot.state === 'pending' || (source && hashing)) reject('unresolved');
        const properties = { ...snapshot };
        close();
        try {
            submit(properties).catch(() => {});
        } catch { /* Tracking must never interrupt navigation. */ }
    }

    function close() {
        stopped = true;
        observer?.disconnect();
        snapshot = frame = source = null;
        window.removeEventListener('click', click, true);
        window.removeEventListener('pagehide', finish);
    }

    function active() {
        if (stopped) return false;
        if (granted() && location.pathname === '/philadelphia') return true;
        close();
        return false;
    }

    function reject(reason) {
        observer?.disconnect();
        source = frame = null;
        snapshot.state = reason;
        delete snapshot.digest;
        delete snapshot.confirmedAt;
    }

    function click(event) {
        if (!event.isTrusted || !active()) return;
        const button = event.target.closest?.('[data-tm-booking-trigger], [data-tm-roller-checkout]');
        if (!button) return;
        // A second attempt can reuse a widget window. Never guess which attempt owns its receipt.
        if (snapshot.state !== 'visit' || frames().length) return reject('ambiguous');
        if (!button.matches('.mobile-book-btn, .hero-cta .btn-tickets')
            || button.dataset.tmBookingKind !== 'tickets') return reject('unsupported');

        snapshot.button = button.matches('.mobile-book-btn') ? 'mobile' : 'hero';
        snapshot.clickedAt = Date.now();
        snapshot.state = 'pending';
        const layer = window.dataLayer;
        if (!Array.isArray(layer)) return reject('unresolved');
        const offset = layer.length;
        // The site emits CHECKOUT_START synchronously in the trusted click handler.
        setTimeout(() => {
            if (!active() || snapshot.state !== 'pending') return;
            const starts = layer.slice(offset).filter(row => row?.event === 'CHECKOUT_START');
            const row = starts[0];
            if (layer !== window.dataLayer || starts.length !== 1 || typeof row.event_id !== 'string'
                || !uuid.test(row.event_id)
                || row.page_path !== '/philadelphia' || row.parameters?.LOCATION_SLUG !== 'philadelphia'
                || row.parameters.DESTINATION_URL !== home) return reject('unresolved');
            snapshot.state = 'handoff';
            snapshot.handoff = row.event_id;
            snapshot.handoffAt = Date.now();
        }, 0);
    }

    function current() {
        if (!active()) return false;
        // booking-frame.js resets the same iframe on normal close. Seal only a settled receipt.
        if (frame && snapshot.state === 'confirmed' && !hashing && frame.isConnected
            && frame.contentWindow === source && frame.src === 'about:blank' && !frame.hasAttribute('srcdoc')
            && frame.matches('.booking-frame-overlay[hidden] iframe.booking-frame') && !frames().length) {
            observer.disconnect();
            frame = source = null;
        }
        if (frame && (!frame.isConnected || frames().length !== 1 || frame.contentWindow !== source
            || frame.src.split(/[?#]/)[0] !== home || frame.hasAttribute('srcdoc'))) reject('ambiguous');
        return true;
    }

    // Call only after the existing GTM origin, envelope and message checks have passed.
    async function observe(event, name, ref) {
        if (!current() || !(event instanceof MessageEvent) || !event.isTrusted || event.origin !== checkout || !event.source) return;
        if (snapshot.state === 'handoff') {
            if (!['roller_initialized', 'page_view', 'view_item_list'].includes(name)) {
                if (name === 'purchase') reject('unresolved');
                return;
            }
            const candidates = frames();
            if (candidates.length !== 1 || candidates[0].contentWindow !== event.source
                || candidates[0].src.split(/[?#]/)[0] !== home || candidates[0].hasAttribute('srcdoc'))
                return reject('ambiguous');
            frame = candidates[0];
            source = event.source;
            snapshot.state = 'bound';
            observer = new MutationObserver(changes => {
                if (!current() || !frame) return;
                if (changes.some(c => c.target === frame || [...c.removedNodes].some(n => n.contains(frame))))
                    reject('ambiguous');
            });
            observer.observe(document.documentElement, { childList: true, subtree: true,
                attributes: true, attributeFilter: ['src', 'srcdoc'] });
        }
        if (!source || event.source !== source || name !== 'purchase') return;
        if (typeof ref !== 'string' || !/^[A-Za-z0-9_-]{21}[AQgw]$/.test(ref)) return reject('unresolved');
        const at = Date.now();
        hashing += 1;
        try {
            const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(ref));
            if (!current() || !source || source !== event.source) return;
            const digest = Array.from(new Uint8Array(hash), n => n.toString(16).padStart(2, '0')).join('');
            if (snapshot.digest && snapshot.digest !== digest) return reject('ambiguous');
            snapshot.digest = digest;
            snapshot.confirmedAt = Math.min(snapshot.confirmedAt ?? at, at);
            snapshot.state = 'confirmed';
        } catch { close(); } finally { hashing -= 1; }
    }

    if (!active()) return off;
    snapshot = { consent: 'granted', venue: 'philadelphia', visitor, journey: crypto.randomUUID(),
        startedAt: Date.now(), state: 'visit' };
    window.addEventListener('click', click, true);
    window.addEventListener('pagehide', finish);
    return { read: () => current() ? { ...snapshot } : null, observe, stop: close };
}
