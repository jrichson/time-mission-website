// Holiday bonus ticker for the US venues that have a /bonus-offer page (all US ops venues except Nashville).
export const HOLIDAY_BONUS_TICKER = {
  ticker: '🎁 Holiday Bonus: $15 per ticket for 2027!',
  linkLabel: 'Learn More',
} as const;

export const HOLIDAY_BONUS_TICKER_VENUES = [
  { slug: 'philadelphia', previousTicker: 'PHILADELPHIA NOW OPEN' },
  { slug: 'houston', previousTicker: 'HOUSTON NOW OPEN' },
  { slug: 'dallas', previousTicker: 'DALLAS NOW OPEN' },
  { slug: 'orland-park', previousTicker: 'ORLAND PARK NOW OPEN' },
  { slug: 'mount-prospect', previousTicker: 'SUMMER ADVENTURES AT TIME MISSION MOUNT PROSPECT' },
  { slug: 'manassas', previousTicker: 'SUMMER ADVENTURES AT TIME MISSION MANASSAS' },
] as const;
