#!/usr/bin/env node
// Refreshes src/data/site/venue-prices.json from each open venue's live checkout.
// Run before a release: `npm run prices:read`. A venue whose checkout shows no readable
// price uses the confirmed entry in venue-prices-manual.json if there is one, and is
// otherwise left out, so its page shows no price. A venue whose checkout cannot be
// reached keeps its last entry and date.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { currencyFor, priceSourceFor, rollerTaxIncluded, sessionPricesFrom } from './lib/venue-prices.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outPath = path.join(root, 'src/data/site/venue-prices.json');
const locations = JSON.parse(fs.readFileSync(path.join(root, 'data/locations.json'), 'utf8')).locations;
const manual = JSON.parse(fs.readFileSync(path.join(root, 'src/data/site/venue-prices-manual.json'), 'utf8')).venues;
const previous = fs.existsSync(outPath) ? JSON.parse(fs.readFileSync(outPath, 'utf8')) : { venues: {} };
// One calendar date for the whole run, on US Eastern time.
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date());
const venues = {};

for (const location of locations.filter((entry) => entry.status === 'open')) {
  const source = priceSourceFor(location);
  const confirmed = manual[location.slug];
  const useConfirmed = (reason) => {
    if (!confirmed) {
      console.log(`${location.slug}: ${reason}; no price shown`);
      return;
    }
    venues[location.slug] = {
      checkedOn: confirmed.confirmedOn,
      checkoutUrl: location.bookingUrl,
      provider: 'confirmed-by-venue',
      currency: currencyFor(location),
      taxIncluded: confirmed.taxIncluded === true,
      sessions: confirmed.sessions,
    };
    console.log(`${location.slug}: ${reason}; using prices confirmed on ${confirmed.confirmedOn}`);
  };
  if (!source) {
    useConfirmed('checkout has no readable price list');
    continue;
  }
  try {
    const response = await fetch(source.request.url, { headers: source.request.headers, signal: AbortSignal.timeout(30_000) });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const payload = await response.json();
    const sessions = sessionPricesFrom(source.provider, payload);
    if (sessions.length === 0) {
      useConfirmed('no standard session price found');
      continue;
    }
    venues[location.slug] = {
      checkedOn: today,
      checkoutUrl: source.checkoutUrl,
      provider: source.provider,
      currency: currencyFor(location),
      taxIncluded: source.provider === 'roller' && rollerTaxIncluded(payload),
      sessions,
    };
    console.log(`${location.slug}: ${sessions.map((s) => `${s.minutes} min ${s.price.toFixed(2)}`).join(', ')} ${currencyFor(location)}`);
  } catch (error) {
    const kept = previous.venues?.[location.slug];
    if (kept) venues[location.slug] = kept;
    console.warn(`${location.slug}: checkout not reachable (${error.message}); ${kept ? `kept prices from ${kept.checkedOn}` : 'no price shown'}`);
  }
}

fs.writeFileSync(outPath, `${JSON.stringify({
  _note: 'Written by scripts/read-venue-prices.mjs from each venue checkout. Do not edit by hand.',
  basis: 'Lowest standard price per person for each session length. taxIncluded says whether tax is in the price.',
  venues,
}, null, 2)}\n`);
