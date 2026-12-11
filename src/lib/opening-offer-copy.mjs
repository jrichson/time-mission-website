// Copy for a location's opening offer page and ticker (see
// src/components/OpeningOfferPage.astro and scripts/new-opening-offer.mjs).
// The page renders the English text; the generator writes the Spanish
// translations into page-i18n.json and the ticker text into i18n.json, so
// changing a sentence here changes every future offer page in one place.

// visitDates (optional): { en: 'December 17–25', es: 'del 17 al 25 de diciembre', year: 2026 }.
// When set, the page says up front that the discount is only for visits on those dates.
export function openingOfferCopy({ city, percent = 50, code, visitDates }) {
  const p = `${percent}%`;
  if (visitDates) {
    const d = visitDates.en;
    return {
      ...openingOfferCopy({ city, percent, code }),
      subhead: `Valid for visits ${d} only`,
      offerCopy: `Celebrate the grand opening of Time Mission ${city} with ${p} off tickets. Book a visit date from ${d}, then team up and take on 25+ interactive mission rooms.`,
      runThrough: `The discount only applies to visit dates ${d}.`,
      disclosure: `${p} off tickets for visits to Time Mission ${city} on ${d}, ${visitDates.year}. Discount applies when you book through this page or enter code ${code} at checkout. Valid at Time Mission ${city} only. Cannot be combined with other offers. Subject to availability. Time Mission reserves the right to modify or end this promotion at any time.`,
    };
  }
  return {
    campaignLabel: `Grand Opening: ${p} Off Tickets`,
    eyebrow: `${city} · Grand Opening Offer`,
    headlineLines: [`${p} Off`, 'Tickets'],
    imageAlt: `Grand Opening Offer, ${p} off tickets, over photos of guests playing in Time Mission rooms`,
    offerCopy: `Celebrate the grand opening of Time Mission ${city} with ${p} off tickets. Team up and take on 25+ interactive mission rooms.`,
    disclosure: `${p} off tickets at Time Mission ${city}. Discount applies when you book through this page or enter code ${code} at checkout. Valid at Time Mission ${city} only. Cannot be combined with other offers. Subject to availability. Time Mission reserves the right to modify or end this promotion at any time.`,
    seoTitle: `${p} Off Tickets: Grand Opening | Time Mission ${city}`,
    seoDescription: `Celebrate the grand opening of Time Mission ${city} with ${p} off tickets. Team up and take on 25+ interactive mission rooms. Use code ${code}.`,
    ticker: `OPENING OFFER: ${p} OFF TICKETS`,
  };
}

/** Spanish for every English string above, keyed by the English text (page-i18n.json format). */
export function openingOfferSpanish({ city, percent = 50, code, visitDates }) {
  const p = `${percent}%`;
  if (visitDates) {
    const en = openingOfferCopy({ city, percent, code, visitDates });
    const d = visitDates.es;
    return {
      ...openingOfferSpanish({ city, percent, code }),
      [en.subhead]: `Válido solo para visitas ${d}`,
      [en.offerCopy]: `Celebra la gran apertura de Time Mission ${city} con un ${p} de descuento en entradas. Reserva tu visita para una fecha ${d} y enfréntate en equipo a más de 25 salas de misiones interactivas.`,
      // The page renders runThrough right after "code X", so the translated text starts with ". ".
      [en.runThrough]: `El descuento solo se aplica a visitas ${d}.`,
      [`. ${en.runThrough}`]: `. El descuento solo se aplica a visitas ${d}.`,
      [en.disclosure]: `${p} de descuento en entradas para visitas a Time Mission ${city} ${d} de ${visitDates.year}. El descuento se aplica al reservar desde esta página o al introducir el código ${code} al pagar. Válido solo en Time Mission ${city}. No se puede combinar con otras ofertas. Sujeto a disponibilidad. Time Mission se reserva el derecho de modificar o finalizar esta promoción en cualquier momento.`,
    };
  }
  const en = openingOfferCopy({ city, percent, code });
  return {
    [en.campaignLabel]: `Gran Apertura: ${p} de descuento en entradas`,
    [en.eyebrow]: `${city} · Oferta de Gran Apertura`,
    [en.headlineLines[0]]: `${p} de descuento`,
    [en.headlineLines[1]]: 'en entradas',
    [en.imageAlt]: `Oferta de Gran Apertura, ${p} de descuento en entradas, sobre fotos de visitantes jugando en las salas de Time Mission`,
    [en.offerCopy]: `Celebra la gran apertura de Time Mission ${city} con un ${p} de descuento en entradas. Forma tu equipo y enfréntate a más de 25 salas de misiones interactivas.`,
    [en.disclosure]: `${p} de descuento en entradas en Time Mission ${city}. El descuento se aplica al reservar desde esta página o al introducir el código ${code} al pagar. Válido solo en Time Mission ${city}. No se puede combinar con otras ofertas. Sujeto a disponibilidad. Time Mission se reserva el derecho de modificar o finalizar esta promoción en cualquier momento.`,
    [en.seoTitle]: `${p} de descuento en entradas: Gran Apertura | Time Mission ${city}`,
    [en.seoDescription]: `Celebra la gran apertura de Time Mission ${city} con un ${p} de descuento en entradas. Forma tu equipo y enfréntate a más de 25 salas de misiones interactivas. Usa el código ${code}.`,
  };
}

/** The ticker in each site language (i18n.json "ticker.location.<slug>"). */
export function openingOfferTicker({ percent = 50 }) {
  return {
    en: `OPENING OFFER: ${percent}% OFF TICKETS`,
    es: `OFERTA DE APERTURA: ${percent}% DE DESCUENTO EN ENTRADAS`,
    nl: `OPENINGSAANBIEDING: ${percent}% KORTING OP TICKETS`,
    fr: `OFFRE D’OUVERTURE : ${percent} % DE RÉDUCTION SUR LES BILLETS`,
  };
}

export const openingOfferImageWidths = [480, 800, 1200, 1600];

export function openingOfferImagePath(slug, width) {
  return `/assets/photos/promos/${slug}-grand-opening-${width}.webp`;
}
