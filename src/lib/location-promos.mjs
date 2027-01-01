/**
 * Offers hub for each US location (/<slug>/promos) and sign-up pages for coming-soon
 * locations. English and Spanish copy live together so the sync script
 * (scripts/sync-location-promos.mjs) can register routes, SEO and translations.
 *
 * The hub only lists offers that have not ended on the build date, so rebuild after an
 * offer ends to drop it.
 */

export const PROMO_HUB_SLUG = 'promos';

/** Locations that get an offers hub. */
export const PROMO_HUB_LOCATIONS = ['philadelphia', 'houston', 'dallas', 'orland-park', 'manassas', 'mount-prospect'];

/** Locations whose /<slug>/educators page runs the "Educators free through December 31" offer. */
const EDUCATOR_OFFER_LOCATIONS = ['philadelphia', 'houston', 'orland-park', 'manassas', 'mount-prospect'];

const pair = (en, es) => ({ en, es });

export function cityOf(location) {
    return location.shortName || location.name.replace(/^Time Mission\s+/, '');
}

/** Offer cards for a location's hub, active on `today` (YYYY-MM-DD). */
export function promoHubOffers(location, today) {
    const city = cityOf(location);
    const offers = [];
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
            title: pair(`Time Mission ${city} Promos & Offers | Official`, `Promociones y ofertas | Time Mission ${city}`),
            description: pair(
                `Current official Time Mission ${city} offers and promo details, all in one place. Book 25+ interactive mission rooms online.`,
                `Ofertas y promociones oficiales vigentes de Time Mission ${city}, en un solo lugar. Reserva más de 25 salas interactivas en línea.`,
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
