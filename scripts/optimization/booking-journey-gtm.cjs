// Transform only the verified v115 listener. No GTM credentials or publication in this helper.
const { createHash } = require('node:crypto');

const hook = String.raw`if (window.location.origin === 'https://www.timemission.com' &&
          /^\/(?:es\/)?(?:(?:groups\/inquire|group-form-thank-you)\/)?(?:mount-prospect|philadelphia|manassas|houston|orland-park|dallas|nashville)(?:\/|$)/.test(window.location.pathname) &&
          window.__tmBookingJourney && typeof window.__tmBookingJourney.observe === 'function') {
        window.__tmBookingJourney.observe(messageEvent, payload.event,
          payload.eventModel && payload.eventModel.transaction_id);
      }`;

function draftListener(html) {
    const anchor = "      log(\n        'Roller event added to parent dataLayer',";
    if (createHash('sha256').update(html).digest('hex') !==
        '5cb46ff3ec3a09fc5e95f55f5aaaec91557b46bfb45b8152f5a73ee482bc16e3'
        || html.split(anchor).length !== 2) throw new Error('Review changed ROLLER listener before patching');
    return html.replace(anchor, '      ' + hook + '\n' + anchor);
}

module.exports = { draftListener, hook };
