export const EU_HOLIDAY_HOURS_SNAPSHOT = {
  // Christmas and New Year hours for Eindhoven and Brussels, sent by the EU
  // operator on 19 December 2026. Dates not listed keep the weekly hours.
  // Closed days keep a label but no times.
  idPrefix: '20261224-eu-holiday',
  venues: {
    eindhoven: [
      { date: '2026-12-24', name: 'Christmas Eve, Dec 24', open: '12:00', close: '17:00', label: '12:00 – 17:00' },
      { date: '2026-12-25', name: 'Christmas Day, Dec 25', open: null, close: null, label: 'Closed' },
      { date: '2026-12-26', name: 'Boxing Day, Dec 26', open: '10:00', close: '18:00', label: '10:00 – 18:00' },
      { date: '2026-12-31', name: "New Year's Eve, Dec 31", open: null, close: null, label: 'Closed' },
      { date: '2027-01-01', name: "New Year's Day, Jan 1", open: null, close: null, label: 'Closed' },
    ],
    brussels: [
      { date: '2026-12-21', name: 'Mon, Dec 21', open: '12:00', close: '20:00', label: '12:00 – 20:00' },
      { date: '2026-12-22', name: 'Tue, Dec 22', open: '12:00', close: '20:00', label: '12:00 – 20:00' },
      { date: '2026-12-23', name: 'Wed, Dec 23', open: '12:00', close: '20:00', label: '12:00 – 20:00' },
      { date: '2026-12-24', name: 'Christmas Eve, Dec 24', open: '12:00', close: '18:00', label: '12:00 – 18:00' },
      { date: '2026-12-25', name: 'Christmas Day, Dec 25', open: null, close: null, label: 'Closed' },
      { date: '2026-12-26', name: 'Boxing Day, Dec 26', open: '12:00', close: '23:00', label: '12:00 – 23:00' },
      { date: '2026-12-27', name: 'Sun, Dec 27', open: '10:00', close: '20:00', label: '10:00 – 20:00' },
    ],
  },
} as const;
