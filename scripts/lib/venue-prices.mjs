// Reads "from" ticket prices out of each venue's own checkout. Pure helpers here;
// scripts/read-venue-prices.mjs does the fetching and writes the data file.

export const SESSION_MINUTES = [60, 90, 120];

/** Where a venue's checkout publishes prices, or null when it publishes none we can read. */
export function priceSourceFor(location) {
  const url = String(location.rollerCheckoutUrl || location.bookingUrl || '').trim();
  const roller = url.match(/^https:\/\/[^/]+\/([^/]+)\/(onlinecheckout)\//i);
  if (roller) {
    return {
      provider: 'roller',
      checkoutUrl: url,
      request: {
        url: `https://api.roller.app/api/checkout/${roller[2].toLowerCase()}/products`,
        headers: { accept: 'application/json', 'x-api-key': roller[1], 'x-checkout-slug': roller[2].toLowerCase() },
      },
    };
  }
  const clubSpeed = url.match(/^https:\/\/bookings\.clubspeed\.com\/([^/?]+\/[^/?]+)\?filters=(\d+)/i);
  if (clubSpeed) {
    return {
      provider: 'clubspeed',
      checkoutUrl: url,
      request: {
        url: `https://api.bookings.clubspeed.com/${clubSpeed[1]}/products?numberOfGuests=0&filters[]=${clubSpeed[2]}&page=0&limit=50`,
        headers: { accept: 'application/json' },
      },
    };
  }
  return null;
}

function validPrice(value) {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

/**
 * One price per session length, and only when exactly one product claims that length.
 * Two candidates for the same length means we cannot tell which is the standard ticket,
 * so that length is left out rather than guessed.
 */
function onePerSession(candidates) {
  return SESSION_MINUTES.flatMap((minutes) => {
    const matches = candidates.filter((candidate) => candidate.minutes === minutes && validPrice(candidate.price));
    return matches.length === 1 ? [{ minutes, price: matches[0].price }] : [];
  });
}

/** Roller: standard session passes, at the lowest price tier the checkout offers. */
export function rollerSessionPrices(products) {
  if (!Array.isArray(products)) return [];
  const candidates = products
    .filter((group) => group?.type === 'sessionpass' && group.notForIndividualSale !== true)
    // Add-on time and promotional tickets have other names; only the plain session counts.
    .filter((group) => /^\d+ Minutes?( Session)?$/i.test(String(group.name || '').trim()))
    .flatMap((group) => {
      const tickets = (group.products || []).filter((ticket) => ticket && ticket.isSuspended !== true && ticket.groupSize === 1);
      if (tickets.length !== 1) return [];
      const [ticket] = tickets;
      const tiers = (ticket.pricingRule?.timeTiers || []).map((tier) => tier.price).filter(validPrice);
      return [{ minutes: group.duration, price: Math.min(ticket.cost, ...tiers), taxIncluded: ticket.isTaxInclusive === true }];
    });
  return onePerSession(candidates);
}

/** Club Speed: offerings named "Time Mission - 60 min session". Combination packages are ignored. */
export function clubSpeedSessionPrices(payload) {
  const offerings = payload?.data?.data;
  if (!Array.isArray(offerings)) return [];
  const candidates = offerings.flatMap((offering) => {
    const match = String(offering?.offeringName || '').trim().match(/^Time Mission - (\d+) min session$/i);
    return match && offering.isGiftCard !== true ? [{ minutes: Number(match[1]), price: offering.price }] : [];
  });
  return onePerSession(candidates);
}

export function sessionPricesFrom(provider, payload) {
  if (provider === 'roller') return rollerSessionPrices(payload);
  if (provider === 'clubspeed') return clubSpeedSessionPrices(payload);
  return [];
}

/** True only when every standard Roller ticket is sold tax-inclusive (EU checkouts). */
export function rollerTaxIncluded(products) {
  if (!Array.isArray(products)) return false;
  const tickets = products
    .filter((group) => group?.type === 'sessionpass' && /^\d+ Minutes?( Session)?$/i.test(String(group.name || '').trim()))
    .flatMap((group) => group.products || []);
  return tickets.length > 0 && tickets.every((ticket) => ticket.isTaxInclusive === true);
}

/** Checkout currency by region: the US venues sell in dollars, the European ones in euros. */
export function currencyFor(location) {
  return location.region === 'us' ? 'USD' : 'EUR';
}
