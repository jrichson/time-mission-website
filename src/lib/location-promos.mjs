/**
 * Official offers per US location: the $15 Bonus offer pages (/<slug>/bonus-offer) and each
 * location's offers hub (/<slug>/promos). English and Spanish copy live together so the
 * sync script (scripts/sync-location-promos.mjs) can register routes, SEO and translations.
 *
 * Offers carry startsOn/endsOn (inclusive, venue local date). The hub only lists offers that
 * have not ended on the build date, so rebuild after an offer ends to drop it.
 */

export const BONUS_OFFER = {
    slug: 'bonus-offer',
    startsOn: '2026-12-10',
    endsOn: '2026-12-31',
    locations: ['philadelphia', 'houston', 'dallas', 'orland-park', 'manassas', 'mount-prospect'],
    // Designed header artwork. Until it is set the page shows an empty slot of the same shape.
    // Example: { desktop: '/assets/photos/promos/bonus-offer-1320x560.webp', mobile: '/assets/photos/promos/bonus-offer-800x1000.webp',
    //            width: 1320, height: 560, alt: { en: '...', es: '...' } }
    heroArt: null,
};

export const PROMO_HUB_SLUG = 'promos';

/** Locations that get an offers hub. */
export const PROMO_HUB_LOCATIONS = BONUS_OFFER.locations;

/** Locations whose /<slug>/educators page runs the "Educators free through December 31" offer. */
const EDUCATOR_OFFER_LOCATIONS = ['philadelphia', 'houston', 'orland-park', 'manassas', 'mount-prospect'];

const pair = (en, es) => ({ en, es });

export function cityOf(location) {
    return location.shortName || location.name.replace(/^Time Mission\s+/, '');
}

export function bonusOfferCopy(location) {
    const city = cityOf(location);
    return {
        campaignLabel: pair('$15 Bonus Offer', 'Oferta de $15 de bono'),
        dates: pair('December 10 to 31', 'Del 10 al 31 de diciembre'),
        heading: pair(`Get a $15 bonus credit at Time Mission ${city}`, `Llévate $15 de crédito de bono en Time Mission ${city}`),
        subhead: pair(
            'Book online December 10 to 31 and get a $15 bonus credit for your next visit.',
            'Reserva en línea del 10 al 31 de diciembre y recibe $15 de crédito de bono para tu próxima visita.',
        ),
        ctaLabel: pair('Book Now', 'Reservar ahora'),
        detail: {
            photo: 'bigBang',
            eyebrow: pair('How it works', 'Cómo funciona'),
            heading: pair(`Your $15 bonus at Time Mission ${city}`, `Tu bono de $15 en Time Mission ${city}`),
            steps: [
                pair('Book tickets online between December 10 and 31.', 'Reserva entradas en línea entre el 10 y el 31 de diciembre.'),
                pair('Your $15 bonus credit is added automatically. No code needed.', 'Tu crédito de bono de $15 se añade automáticamente. No necesitas código.'),
                pair('Use your credit on your next visit.', 'Usa tu crédito en tu próxima visita.'),
            ],
            body: pair(
                'Take on 25+ interactive mission rooms in teams of 2 to 5. Every room tests a different skill, from speed and strength to logic and teamwork.',
                'Enfréntate a más de 25 salas de misiones interactivas en equipos de 2 a 5. Cada sala pone a prueba una habilidad distinta, desde la velocidad y la fuerza hasta la lógica y el trabajo en equipo.',
            ),
        },
        disclosure: pair(
            `Valid on online ticket bookings at Time Mission ${city} made December 10 to 31, 2026. See checkout for full terms.`,
            `Válido para reservas de entradas en línea en Time Mission ${city} realizadas del 10 al 31 de diciembre de 2026. Consulta los términos completos al pagar.`,
        ),
        seo: {
            title: pair(`$15 Bonus Offer | Time Mission ${city}`, `Oferta de $15 de bono | Time Mission ${city}`),
            description: pair(
                `Book Time Mission ${city} online Dec 10 to 31 and get a $15 bonus credit for your next visit. 25+ mission rooms, teams of 2 to 5.`,
                `Reserva Time Mission ${city} en línea del 10 al 31 de dic. y recibe $15 de crédito para tu próxima visita. Más de 25 salas, equipos de 2 a 5.`,
            ),
        },
    };
}

/** Offer cards for a location's hub, active on `today` (YYYY-MM-DD). */
export function promoHubOffers(location, today) {
    const city = cityOf(location);
    const offers = [];
    if (BONUS_OFFER.locations.includes(location.slug) && today <= BONUS_OFFER.endsOn) {
        offers.push({
            id: 'bonus',
            href: `/${location.slug}/${BONUS_OFFER.slug}`,
            title: pair('$15 Bonus Credit', '$15 de crédito de bono'),
            dates: pair('December 10 to 31', 'Del 10 al 31 de diciembre'),
            body: pair(
                'Book tickets online and get a $15 bonus credit for your next visit. Added automatically, no code needed.',
                'Reserva entradas en línea y recibe $15 de crédito para tu próxima visita. Se añade automáticamente, sin código.',
            ),
            cta: pair('See the offer', 'Ver la oferta'),
        });
    }
    if (EDUCATOR_OFFER_LOCATIONS.includes(location.slug) && today <= '2026-12-31') {
        offers.push({
            id: 'educators',
            href: `/${location.slug}/educators`,
            title: pair('Educators Play Free', 'Educadores juegan gratis'),
            dates: pair('Through December 31', 'Hasta el 31 de diciembre'),
            body: pair(
                'Every educator gets a free mission. Sign up for your promo code and show your school ID at check-in.',
                'Cada educador recibe una misión gratis. Regístrate para recibir tu código promocional y muestra tu identificación escolar al registrarte.',
            ),
            cta: pair('Educator details', 'Detalles para educadores'),
        });
    }
    offers.push({
        id: 'military',
        href: `/${location.slug}`,
        title: pair('Military Discount', 'Descuento militar'),
        dates: pair('Every day', 'Todos los días'),
        body: pair(
            '10% off with a valid military ID. Walk-in only, because we check the ID in person.',
            '10% de descuento con identificación militar válida. Solo sin reserva, porque verificamos la identificación en persona.',
        ),
        cta: pair(`Visit Time Mission ${city}`, `Visitar Time Mission ${city}`),
    });
    return offers;
}

export function promoHubCopy(location) {
    const city = cityOf(location);
    return {
        label: pair('Offers', 'Ofertas'),
        eyebrow: pair('Official offers', 'Ofertas oficiales'),
        heading: pair(`Time Mission ${city} Offers`, `Ofertas de Time Mission ${city}`),
        intro: pair(
            `These are the current official offers for Time Mission ${city}. Codes on coupon sites are not from us and may not work at checkout.`,
            `Estas son las ofertas oficiales vigentes de Time Mission ${city}. Los códigos de sitios de cupones no son nuestros y puede que no funcionen al pagar.`,
        ),
        bookLabel: pair('Book Now', 'Reservar ahora'),
        seo: {
            title: pair(`Time Mission ${city} Promos & Offers | Official`, `Promociones y ofertas de Time Mission ${city} | Oficial`),
            description: pair(
                `Current official Time Mission ${city} offers and promo details, including the $15 bonus credit through Dec 31. Book 25+ mission rooms online.`,
                `Ofertas oficiales vigentes de Time Mission ${city}, incluido el crédito de bono de $15 hasta el 31 de dic. Reserva más de 25 salas en línea.`,
            ),
        },
    };
}

/** Flatten every { en, es } pair in a value. */
export function collectPairs(value, out = []) {
    if (!value || typeof value !== 'object') return out;
    if (typeof value.en === 'string' && typeof value.es === 'string') {
        out.push(value);
        return out;
    }
    for (const item of Array.isArray(value) ? value : Object.values(value)) collectPairs(item, out);
    return out;
}

/** Opening-news sign-up pages for locations that are coming soon and not yet booking. */
export const COMING_SOON_SIGNUP = {
    slug: 'signup',
    locations: ['scottsdale', 'boston'],
};

export function comingSoonSignupCopy(location) {
    const city = cityOf(location);
    return {
        label: pair('Sign Up', 'Regístrate'),
        eyebrow: pair(`Time Mission ${city} · Coming soon`, `Time Mission ${city} · Próximamente`),
        heading: pair(`Be first to play in ${city}`, `Sé de los primeros en jugar en ${city}`),
        intro: pair(
            `Sign up for opening news, early ticket access and launch offers for Time Mission ${city}.`,
            `Regístrate para recibir noticias de la apertura, acceso anticipado a entradas y ofertas de lanzamiento de Time Mission ${city}.`,
        ),
        points: [
            pair('Opening date news first', 'Primero en saber la fecha de apertura'),
            pair('Early access to tickets', 'Acceso anticipado a las entradas'),
            pair('Launch offers by email', 'Ofertas de lanzamiento por correo'),
        ],
        photoAlt: pair(`Players inside a Time Mission room, coming soon to ${city}`, `Jugadores dentro de una sala de Time Mission, próximamente en ${city}`),
        seo: {
            title: pair(`Time Mission ${city} Sign Up | Opening News`, `Registro de Time Mission ${city} | Noticias de apertura`),
            description: pair(
                `Time Mission is coming to ${city}. Sign up for opening news, early ticket access and launch offers for 25+ interactive mission rooms.`,
                `Time Mission llega a ${city}. Regístrate para recibir noticias de la apertura, acceso anticipado y ofertas de lanzamiento de más de 25 salas.`,
            ),
        },
    };
}
