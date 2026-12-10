/**
 * SEO landing pages: copy and structure for
 *   /time-mission-vs-escape-rooms, /chicago and, for every open location on the US site,
 *   /{city}/things-to-do, /{city}/kids-and-family and /{city}/birthday-parties.
 *
 * Every visible string is a { en, es } pair so the English page and its Spanish route
 * come from one source. `scripts/sync-seo-landing-pages.mjs` registers the routes and
 * writes the Spanish strings into page-i18n.json; run it after changing copy here.
 *
 * Facts come from data/locations.json (address, hours, phone, team size, booking links)
 * or from copy the site already publishes (ages, room counts, room length, scoring).
 * Do not add prices, hours or policies here that are not in that data.
 *
 * Plain .mjs so the Astro pages and the Node sync script share it.
 */

import { SEO_LANDING_GALLERY, SEO_LANDING_GALLERY_LABEL, seoLandingPhoto } from './photos.mjs';

/** @typedef {{ en: string, es: string }} Copy */

/** @returns {Copy} */
export function t(en, es) {
    return { en, es };
}

/** A section-leading photo (resolved so its alt text travels with the page model). */
function ph(id) {
    return seoLandingPhoto(id);
}

function photoBreak(id) {
    return { type: 'photoBreak', photo: ph(id) };
}

function gallery() {
    return { type: 'gallery', label: SEO_LANDING_GALLERY_LABEL, photos: SEO_LANDING_GALLERY.map(ph) };
}

export const SEO_LANDING_KINDS = ['things-to-do', 'kids-and-family', 'birthday-parties'];

// Labels for the "At Time Mission {City}" links the main location page builds from routes.json.
export const SEO_LANDING_SUBPAGE_LABELS = {
    'things-to-do': t('Things to Do', 'Qué hacer'),
    'kids-and-family': t('Kids & Family', 'Niños y familias'),
    'birthday-parties': t('Birthday Parties', 'Fiestas de cumpleaños'),
};

// Fixed strings the page component renders on every SEO landing page.
export const SEO_LANDING_STATIC_COPY = {
    faqBadge: t('Got Questions?', '¿Tienes preguntas?'),
    faqHeading: t('Frequently Asked', 'Preguntas frecuentes'),
};

export const ESCAPE_ROOM_PATH = '/time-mission-vs-escape-rooms';
export const CHICAGO_PATH = '/chicago';
export const CHICAGO_LOCATION_SLUGS = ['mount-prospect', 'orland-park'];

const DEFAULT_OG_IMAGE = '/assets/photos/experiences/Time-Mission_Magma_Mayhem-2.jpg';
const GROUPS_OG_IMAGE = '/assets/photos/TM-Groups.jpg';

const DAYS = [
    ['mon', t('Monday', 'Lunes')],
    ['tue', t('Tuesday', 'Martes')],
    ['wed', t('Wednesday', 'Miércoles')],
    ['thu', t('Thursday', 'Jueves')],
    ['fri', t('Friday', 'Viernes')],
    ['sat', t('Saturday', 'Sábado')],
    ['sun', t('Sunday', 'Domingo')],
];

/** Open locations this site renders pages for (US site: region "us"). */
export function seoLandingLocations(locations, region = 'us') {
    return (Array.isArray(locations) ? locations : []).filter(
        (location) => location?.region === region && location?.status === 'open' && location?.slug,
    );
}

function teamSize(location) {
    const min = Number(location?.teamSize?.min) || 2;
    const max = Number(location?.teamSize?.max) || 5;
    return { min, max };
}

function stateCode(location) {
    return String(location?.address?.state || '').trim();
}

function cityLabel(location) {
    const state = stateCode(location);
    return state ? `${location.shortName}, ${state}` : location.shortName;
}

function addressText(location) {
    const address = location.address || {};
    const cityLine = [address.city, address.state].filter(Boolean).join(', ');
    return [address.line1, address.line2, [cityLine, address.zip].filter(Boolean).join(' ')]
        .filter(Boolean)
        .join(', ');
}

/** "12pm - 10pm" -> "12 p. m. - 10 p. m."; "11am - Midnight" -> "11 a. m. - medianoche". */
export function spanishHoursLabel(label) {
    return String(label || '')
        .replace(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)/gi, (_m, hour, minutes, meridiem) => (
            `${hour}${minutes ? `:${minutes}` : ''} ${meridiem.toLowerCase() === 'am' ? 'a. m.' : 'p. m.'}`
        ))
        .replace(/\bMidnight\b/gi, 'medianoche')
        .replace(/\bNoon\b/gi, 'mediodía')
        .replace(/\bClosed\b/gi, 'Cerrado');
}

function hoursRows(location) {
    const hours = location.hours || {};
    return DAYS.filter(([key]) => hours[key]?.label).map(([key, day]) => ({
        day,
        hours: t(hours[key].label, spanishHoursLabel(hours[key].label)),
    }));
}

/** Where Time Mission sits inside a host venue, when the data names one. */
function venueNote(location) {
    const venue = String(location.venueName || '').trim();
    if (!venue || venue === location.shortName) return null;
    return t(
        `Time Mission ${location.shortName} is located inside ${venue}.`,
        `Time Mission ${location.shortName} está dentro de ${venue}.`,
    );
}

function ticketsCta(location, label = t('Book Now', 'Reserve ahora')) {
    return { kind: 'tickets', label, locationSlug: location.slug };
}

function birthdayCta(location) {
    return { kind: 'group-tickets', groupType: 'birthdays', label: t('Book Now', 'Reserve ahora'), locationSlug: location.slug };
}

function birthdayInquireCta(location) {
    return { kind: 'groups', groupType: 'birthdays', label: t('Inquire Now', 'Pregunta ahora'), locationSlug: location.slug, secondary: true };
}

function locationPageLink(location) {
    return {
        href: `/${location.slug}`,
        label: t(`Time Mission ${location.shortName}: tickets, hours and directions`, `Time Mission ${location.shortName}: entradas, horarios y cómo llegar`),
    };
}

function siblingLinks(location, currentKind) {
    const links = [locationPageLink(location)];
    const city = location.shortName;
    const pages = {
        'things-to-do': t(`Things to do in ${city}`, `Qué hacer en ${city}`),
        'kids-and-family': t(`Indoor activities for kids in ${city}`, `Actividades bajo techo para niños en ${city}`),
        'birthday-parties': t(`Birthday parties in ${city}`, `Fiestas de cumpleaños en ${city}`),
    };
    for (const kind of SEO_LANDING_KINDS) {
        if (kind !== currentKind) links.push({ href: `/${location.slug}/${kind}`, label: pages[kind] });
    }
    if (CHICAGO_LOCATION_SLUGS.includes(location.slug)) {
        links.push({ href: CHICAGO_PATH, label: t('Time Mission in the Chicago area', 'Time Mission en el área de Chicago') });
    }
    links.push({ href: ESCAPE_ROOM_PATH, label: t('How Time Mission compares to an escape room', 'Time Mission comparado con un escape room') });
    links.push({ href: '/missions', label: t('See the missions', 'Ver las misiones') });
    return links;
}

function visitSection(location, heading, photoId) {
    const { min, max } = teamSize(location);
    const facts = [
        { label: t('Address', 'Dirección'), value: t(addressText(location), addressText(location)), href: location.mapUrl || '' },
    ];
    if (location.contact?.phone) {
        facts.push({ label: t('Phone', 'Teléfono'), value: t(location.contact.phone, location.contact.phone), href: location.phoneE164 ? `tel:${location.phoneE164}` : '' });
    }
    facts.push({
        label: t('Team size', 'Tamaño del equipo'),
        value: t(`${min} to ${max} players per team`, `De ${min} a ${max} jugadores por equipo`),
    });
    return {
        type: 'visit',
        photo: ph(photoId),
        badge: t('Plan your visit', 'Planea tu visita'),
        heading,
        intro: venueNote(location),
        facts,
        hoursHeading: t('Hours', 'Horario'),
        hours: hoursRows(location),
        // TODO(content): confirm parking and accessibility details per venue before adding them here.
    };
}

function sharedAgeFaq(location) {
    return {
        q: t(`What ages can play at Time Mission ${location.shortName}?`, `¿Qué edades pueden jugar en Time Mission ${location.shortName}?`),
        a: t(
            'Time Mission is recommended for ages 6 and up. Kids 6-13 need an adult in the group, and ages 14+ can usually play on their own under the venue policy.',
            'Time Mission se recomienda a partir de los 6 años. Los niños de 6 a 13 años necesitan un adulto en el grupo, y a partir de los 14 años normalmente pueden jugar solos según la política del local.',
        ),
    };
}

function sharedTeamFaq(location) {
    const { min, max } = teamSize(location);
    return {
        q: t(`How many people can play together at Time Mission ${location.shortName}?`, `¿Cuántas personas pueden jugar juntas en Time Mission ${location.shortName}?`),
        a: t(
            `Teams are ${min} to ${max} players. Larger groups can split into multiple teams, rotate through missions, and compare scores during the same visit or event.`,
            `Los equipos son de ${min} a ${max} jugadores. Los grupos más grandes pueden dividirse en varios equipos, rotar por las misiones y comparar puntuaciones durante la misma visita o evento.`,
        ),
    };
}

function sharedBookingFaq(location) {
    return {
        q: t(`Do I need to book Time Mission ${location.shortName} in advance?`, `¿Necesito reservar Time Mission ${location.shortName} con anticipación?`),
        a: t(
            'Advance online booking is recommended because walk-ins depend on availability. Use Book Now on this page for current session times, lengths, and pricing.',
            'Se recomienda reservar en línea con anticipación porque la entrada sin reserva depende de la disponibilidad. Usa Reserve ahora en esta página para ver horarios, duraciones y precios actuales.',
        ),
    };
}

function thingsToDoPage(location) {
    const city = location.shortName;
    const label = cityLabel(location);
    const { min, max } = teamSize(location);
    return {
        id: `${location.slug}-things-to-do`,
        kind: 'things-to-do',
        canonicalPath: `/${location.slug}/things-to-do`,
        locationSlug: location.slug,
        targetPhrase: `things to do in ${city.toLowerCase()}`,
        seo: {
            title: t(`Things to Do in ${label}: 25+ Mission Rooms | Time Mission`, `Qué hacer en ${label}: más de 25 salas de misión | Time Mission`),
            description: t(
                `Looking for things to do in ${city}? Time Mission ${city} has 25+ short, points-based mission rooms for teams of ${min}-${max}. Great for friends, dates and families.`,
                `¿Buscas qué hacer en ${city}? Time Mission ${city} tiene más de 25 salas de misión cortas con puntos para equipos de ${min} a ${max}. Ideal para amigos, citas y familias.`,
            ),
            ogImage: DEFAULT_OG_IMAGE,
        },
        breadcrumbs: [
            { label: t('Home', 'Inicio'), href: '/' },
            { label: t(city, city), href: `/${location.slug}` },
            { label: t('Things to Do', 'Qué hacer'), href: `/${location.slug}/things-to-do` },
        ],
        hero: {
            badge: t(label, label),
            photo: ph('lightFloorGroup'),
            heading: t(`Things to Do in ${city}`, `Qué hacer en ${city}`),
            subtitle: t(
                `Trade the usual night out for 25+ interactive mission rooms. Each room is a quick challenge, your team scores points, and the leaderboard decides who wins.`,
                `Cambia la salida de siempre por más de 25 salas de misión interactivas. Cada sala es un reto rápido, tu equipo suma puntos y la tabla de posiciones decide quién gana.`,
            ),
            ctas: [ticketsCta(location)],
        },
        sections: [
            {
                type: 'features',
                badge: t('Why Time Mission', 'Por qué Time Mission'),
                heading: t(`An indoor thing to do in ${city} that everyone plays`, `Un plan bajo techo en ${city} en el que todos juegan`),
                intro: t(
                    `Time Mission ${city} is an indoor challenge-room attraction. Instead of one long scenario, teams of ${min} to ${max} move through short physical, logic, skill, and coordination missions and build a score across the venue.`,
                    `Time Mission ${city} es una atracción bajo techo de salas de retos. En lugar de un solo escenario largo, equipos de ${min} a ${max} recorren misiones cortas de habilidad física, lógica, destreza y coordinación, y acumulan puntos en todo el local.`,
                ),
                cards: [
                    {
                        photo: ph('glitchMatrix'),
                        heading: t('25+ Mission Rooms', 'Más de 25 salas de misión'),
                        body: t(
                            'Each room is a self-contained challenge that takes a few minutes, about 1 to 5. Pick the order, replay your favorites, and keep moving.',
                            'Cada sala es un reto independiente que dura unos minutos, de 1 a 5 aproximadamente. Elige el orden, repite tus favoritas y sigue avanzando.',
                        ),
                    },
                    {
                        photo: ph('bigBang'),
                        heading: t('Points, Not Padlocks', 'Puntos, no candados'),
                        body: t(
                            'Every mission adds to your team score, with a live leaderboard and a personal score for every player.',
                            'Cada misión suma a la puntuación de tu equipo, con una tabla de posiciones en vivo y una puntuación personal para cada jugador.',
                        ),
                    },
                    {
                        photo: ph('couplePointing'),
                        heading: t('Works For Any Crew', 'Para cualquier grupo'),
                        body: t(
                            'Date night, friends, families, coworkers, and visitors in town. Different rooms test speed, strength, memory, and teamwork, so everyone contributes.',
                            'Citas, amigos, familias, compañeros de trabajo y visitantes. Las salas ponen a prueba la velocidad, la fuerza, la memoria y el trabajo en equipo, así que todos aportan.',
                        ),
                    },
                ],
            },
            photoBreak('jungleTemple'),
            {
                type: 'list',
                photo: ph('artificialIntelligence'),
                badge: t('Who it is for', 'Para quién es'),
                heading: t(`Ways to spend an afternoon or evening in ${city}`, `Formas de pasar una tarde o una noche en ${city}`),
                items: [
                    t('Date night: a head-to-head score battle for two', 'Cita: una batalla de puntos cara a cara para dos'),
                    t('Friends: split into teams and compare scores at the end', 'Amigos: divídanse en equipos y comparen puntuaciones al final'),
                    t('Families: ages 6 and up play together, with an adult for kids 6-13', 'Familias: desde los 6 años juegan juntos, con un adulto para niños de 6 a 13'),
                    t('Visitors: an indoor plan that does not depend on the weather', 'Visitantes: un plan bajo techo que no depende del clima'),
                    t('Teams and groups: birthdays, outings, and private events', 'Equipos y grupos: cumpleaños, salidas y eventos privados'),
                ],
            },
            visitSection(location, t(`Visit Time Mission ${city}`, `Visita Time Mission ${city}`), 'persianPalace'),
            gallery(),
            {
                type: 'links',
                heading: t(`More from Time Mission ${city}`, `Más de Time Mission ${city}`),
                links: siblingLinks(location, 'things-to-do'),
            },
        ],
        faqs: [
            {
                q: t(`What is Time Mission ${city}?`, `¿Qué es Time Mission ${city}?`),
                a: t(
                    `Time Mission ${city} is an indoor attraction with 25+ short mission rooms. Teams of ${min} to ${max} players move from room to room, complete quick challenges, and earn points toward a team score.`,
                    `Time Mission ${city} es una atracción bajo techo con más de 25 salas de misión cortas. Equipos de ${min} a ${max} jugadores pasan de sala en sala, completan retos rápidos y ganan puntos para su equipo.`,
                ),
            },
            sharedTeamFaq(location),
            sharedAgeFaq(location),
            sharedBookingFaq(location),
        ],
        cta: {
            heading: t('Ready to play?', '¿Listos para jugar?'),
            body: t(`Pick a date and time at Time Mission ${city}.`, `Elige fecha y hora en Time Mission ${city}.`),
            ctas: [ticketsCta(location)],
        },
    };
}

function kidsAndFamilyPage(location) {
    const city = location.shortName;
    const label = cityLabel(location);
    return {
        id: `${location.slug}-kids-and-family`,
        kind: 'kids-and-family',
        canonicalPath: `/${location.slug}/kids-and-family`,
        locationSlug: location.slug,
        targetPhrase: `indoor activities for kids in ${city.toLowerCase()}`,
        seo: {
            title: t(`Indoor Activities for Kids in ${label} | Time Mission`, `Actividades bajo techo para niños en ${label} | Time Mission`),
            description: t(
                `Indoor activities for kids in ${city}: Time Mission has 25+ quick mission rooms where kids 6+ and adults play together and score points as a team.`,
                `Actividades bajo techo para niños en ${city}: Time Mission tiene más de 25 salas de misión rápidas donde niños desde 6 años y adultos juegan juntos y suman puntos en equipo.`,
            ),
            ogImage: DEFAULT_OG_IMAGE,
        },
        breadcrumbs: [
            { label: t('Home', 'Inicio'), href: '/' },
            { label: t(city, city), href: `/${location.slug}` },
            { label: t('Kids & Family', 'Niños y familias'), href: `/${location.slug}/kids-and-family` },
        ],
        hero: {
            badge: t(label, label),
            photo: ph('kidsFieldTrip'),
            heading: t(`Indoor Activities for Kids in ${city}`, `Actividades bajo techo para niños en ${city}`),
            subtitle: t(
                'A family outing where kids and grown-ups play on the same team. Short, active mission rooms, real scores, and no one sits on the sidelines.',
                'Una salida familiar donde niños y adultos juegan en el mismo equipo. Salas de misión cortas y activas, puntuaciones reales y nadie se queda mirando.',
            ),
            ctas: [ticketsCta(location)],
        },
        sections: [
            {
                type: 'features',
                badge: t('Why families come', 'Por qué vienen las familias'),
                heading: t('Built for kids and adults to play together', 'Pensado para que niños y adultos jueguen juntos'),
                intro: t(
                    'Each mission room is a quick challenge that tests something different, from speed and coordination to memory and problem solving. Kids can lead in one room and parents in the next.',
                    'Cada sala de misión es un reto rápido que pone a prueba algo distinto, desde la velocidad y la coordinación hasta la memoria y la resolución de problemas. Los niños pueden liderar en una sala y los padres en la siguiente.',
                ),
                cards: [
                    {
                        photo: ph('kidsLaserGrid'),
                        heading: t('Short Rooms, Big Energy', 'Salas cortas, mucha energía'),
                        body: t(
                            'Rooms take a few minutes each, about 1 to 5, so attention spans stay locked in and the next challenge is always close.',
                            'Cada sala dura unos minutos, de 1 a 5 aproximadamente, así que la atención no decae y el siguiente reto siempre está cerca.',
                        ),
                    },
                    {
                        photo: ph('kidsBallPit'),
                        heading: t('Everyone Contributes', 'Todos aportan'),
                        body: t(
                            'Mixed-ability teams work because different rooms reward different skills. Younger players are part of the score, not spectators.',
                            'Los equipos mixtos funcionan porque cada sala premia habilidades distintas. Los más pequeños son parte de la puntuación, no espectadores.',
                        ),
                    },
                    {
                        photo: ph('piratesAttack'),
                        heading: t('Rain Or Shine', 'Llueva o haga sol'),
                        body: t(
                            'An indoor activity that keeps kids moving when it is too hot, too cold, or too wet to be outside.',
                            'Una actividad bajo techo que mantiene a los niños en movimiento cuando hace demasiado calor, frío o lluvia para estar afuera.',
                        ),
                    },
                ],
            },
            photoBreak('lightFloorFriends'),
            {
                type: 'list',
                photo: ph('teamRedRoom'),
                badge: t('Good to know', 'Bueno saberlo'),
                heading: t('Ages and family rules', 'Edades y reglas para familias'),
                items: [
                    t('Recommended for ages 6 and up', 'Recomendado a partir de los 6 años'),
                    t('Kids 6-13 need an adult in the group', 'Los niños de 6 a 13 años necesitan un adulto en el grupo'),
                    t('Ages 14+ can usually play on their own under the venue policy', 'A partir de los 14 años normalmente pueden jugar solos según la política del local'),
                    t('Every player gets a personal score to beat next time', 'Cada jugador recibe una puntuación personal para superar la próxima vez'),
                ],
                // TODO(content): add stroller, quiet-space, or sensory guidance only once each venue confirms it.
            },
            visitSection(location, t(`Plan a family visit to Time Mission ${city}`, `Planea una visita familiar a Time Mission ${city}`), 'jungleTemple'),
            gallery(),
            {
                type: 'links',
                heading: t('Planning a kids event?', '¿Planeas un evento para niños?'),
                links: [
                    { href: `/${location.slug}/birthday-parties`, label: t(`Kids birthday parties in ${city}`, `Fiestas de cumpleaños infantiles en ${city}`) },
                    { href: '/groups/field-trips', label: t('School field trips', 'Excursiones escolares') },
                    ...siblingLinks(location, 'kids-and-family').filter((link) => !link.href.endsWith('/birthday-parties')),
                ],
            },
        ],
        faqs: [
            sharedAgeFaq(location),
            {
                q: t('Can parents and kids play on the same team?', '¿Pueden padres e hijos jugar en el mismo equipo?'),
                a: t(
                    'Yes. Families play together on the same team, and kids 6-13 need an adult in their group. Different rooms reward different skills, so kids and adults both add to the score.',
                    'Sí. Las familias juegan juntas en el mismo equipo, y los niños de 6 a 13 años necesitan un adulto en su grupo. Cada sala premia habilidades distintas, así que niños y adultos suman a la puntuación.',
                ),
            },
            {
                q: t('How long is each mission room?', '¿Cuánto dura cada sala de misión?'),
                a: t(
                    'Each room is a short, self-contained challenge that takes about 1 to 5 minutes. Your session length is chosen at checkout.',
                    'Cada sala es un reto corto e independiente que dura de 1 a 5 minutos aproximadamente. La duración de tu sesión se elige al reservar.',
                ),
            },
            sharedBookingFaq(location),
        ],
        cta: {
            heading: t('Plan your family mission', 'Planea tu misión en familia'),
            body: t(`Choose a date and time at Time Mission ${city}.`, `Elige fecha y hora en Time Mission ${city}.`),
            ctas: [ticketsCta(location)],
        },
    };
}

function birthdayPartiesPage(location) {
    const city = location.shortName;
    const label = cityLabel(location);
    return {
        id: `${location.slug}-birthday-parties`,
        kind: 'birthday-parties',
        canonicalPath: `/${location.slug}/birthday-parties`,
        locationSlug: location.slug,
        targetPhrase: `birthday party places ${city.toLowerCase()}`,
        seo: {
            title: t(`Birthday Party Places in ${label} | Time Mission`, `Lugares para fiestas de cumpleaños en ${label} | Time Mission`),
            description: t(
                `Looking for birthday party places in ${city}? Celebrate at Time Mission ${city} with 25+ interactive mission rooms, team scoring and a live leaderboard. Kids and adults.`,
                `¿Buscas lugares para fiestas de cumpleaños en ${city}? Celebra en Time Mission ${city} con más de 25 salas de misión, puntuación por equipos y tabla en vivo. Niños y adultos.`,
            ),
            ogImage: GROUPS_OG_IMAGE,
        },
        breadcrumbs: [
            { label: t('Home', 'Inicio'), href: '/' },
            { label: t(city, city), href: `/${location.slug}` },
            { label: t('Birthday Parties', 'Fiestas de cumpleaños'), href: `/${location.slug}/birthday-parties` },
        ],
        hero: {
            badge: t('Groups & Parties', 'Grupos y fiestas'),
            photo: ph('lightFloorFriends'),
            heading: t(`Birthday Parties in ${city}`, `Fiestas de cumpleaños en ${city}`),
            subtitle: t(
                `Give the guest of honor a birthday they will actually remember, kids or adults. 25+ interactive missions at Time Mission ${city}, head-to-head competition, and a session built around your crew.`,
                `Dale al cumpleañero un cumpleaños que de verdad recordará, sea niño o adulto. Más de 25 misiones interactivas en Time Mission ${city}, competencia cara a cara y una sesión pensada para tu grupo.`,
            ),
            ctas: [birthdayCta(location), birthdayInquireCta(location)],
        },
        sections: [
            {
                type: 'features',
                badge: t('Why Time Mission', 'Por qué Time Mission'),
                heading: t(`A birthday party place in ${city} that beats the usual`, `Un lugar para cumpleaños en ${city} que supera lo de siempre`),
                intro: t(
                    `Whether it is a 7-year-old's first big party or a 40th milestone, Time Mission ${city} puts the whole crew inside 25+ interactive mission rooms, racing the clock, racking up points, and giving the guest of honor center stage.`,
                    `Ya sea la primera gran fiesta de un niño de 7 años o un cumpleaños número 40, Time Mission ${city} pone a todo el grupo dentro de más de 25 salas de misión interactivas, contra el reloj, sumando puntos y con el cumpleañero como protagonista.`,
                ),
                cards: [
                    {
                        photo: ph('glitchMatrix'),
                        heading: t('25+ Mission Rooms', 'Más de 25 salas de misión'),
                        body: t(
                            'Every room is a new challenge: physical, strategic, goofy, competitive. A different kind of birthday from anywhere else.',
                            'Cada sala es un reto nuevo: físico, estratégico, divertido, competitivo. Un cumpleaños distinto a cualquier otro.',
                        ),
                    },
                    {
                        photo: ph('kidsBallPit'),
                        heading: t('Everyone Plays', 'Todos juegan'),
                        body: t(
                            'Split into teams, race the clock, and score points together. Kids, grown-ups, and every age in between get in the game.',
                            'Divídanse en equipos, corran contra el reloj y sumen puntos juntos. Niños, adultos y todas las edades entran al juego.',
                        ),
                    },
                    {
                        photo: ph('partyCelebration'),
                        heading: t('Guest Of Honor Gets The Spotlight', 'El cumpleañero es el protagonista'),
                        body: t(
                            'Live leaderboard, real scores, real bragging rights. Turning 8 or 38, the guest of honor leaves with stories.',
                            'Tabla de posiciones en vivo, puntuaciones reales y derecho a presumir. Cumpla 8 o 38, el cumpleañero se va con historias que contar.',
                        ),
                    },
                ],
            },
            photoBreak('jungleTemple'),
            {
                type: 'list',
                photo: ph('birthdayGroup'),
                badge: t('What to expect', 'Qué esperar'),
                heading: t('A session built for your crew', 'Una sesión pensada para tu grupo'),
                intro: t(
                    `Party pricing, packages, food options, and add-ons are set by Time Mission ${city} and shown when you book or request a quote.`,
                    `Los precios, paquetes, opciones de comida y extras para fiestas los define Time Mission ${city} y se muestran al reservar o pedir una cotización.`,
                ),
                items: [
                    t('Reserved session time for your whole group', 'Horario de sesión reservado para todo tu grupo'),
                    t('Access to 25+ interactive missions', 'Acceso a más de 25 misiones interactivas'),
                    t('Team-based head-to-head scoring with a live leaderboard', 'Puntuación por equipos cara a cara con tabla de posiciones en vivo'),
                    t('A personal score for every guest', 'Una puntuación personal para cada invitado'),
                    t('Ages 6 and up play together; kids 6-13 need an adult in the group', 'Desde los 6 años juegan juntos; los niños de 6 a 13 necesitan un adulto en el grupo'),
                ],
                // TODO(content): add party room, food, deposit, and minimum guest details per venue once confirmed.
            },
            {
                type: 'steps',
                badge: t('How it works', 'Cómo funciona'),
                heading: t('Three steps. That is it.', 'Tres pasos. Eso es todo.'),
                cards: [
                    {
                        step: t('Step 01', 'Paso 01'),
                        photo: ph('friendsConsole'),
                        heading: t('Pick a Date', 'Elige una fecha'),
                        body: t(
                            'Choose your date and headcount with Book Now, or send an inquiry for a larger group.',
                            'Elige la fecha y el número de invitados con Reserve ahora, o envía una consulta para un grupo más grande.',
                        ),
                    },
                    {
                        step: t('Step 02', 'Paso 02'),
                        photo: ph('teamEvent'),
                        heading: t('Plan Your Extras', 'Planea los extras'),
                        body: t(
                            `Ask Time Mission ${city} what party extras are available when you book.`,
                            `Pregunta a Time Mission ${city} qué extras para fiestas hay disponibles al reservar.`,
                        ),
                    },
                    {
                        step: t('Step 03', 'Paso 03'),
                        photo: ph('teamRedRoom'),
                        heading: t('Show Up & Compete', 'Llega y compite'),
                        body: t(
                            'Arrive, split into teams, and let the birthday crew take over the missions. The leaderboard does the rest.',
                            'Llega, divídanse en equipos y deja que el grupo del cumpleaños tome las misiones. La tabla de posiciones hace el resto.',
                        ),
                    },
                ],
            },
            visitSection(location, t(`Where to find Time Mission ${city}`, `Dónde encontrar Time Mission ${city}`), 'persianPalace'),
            gallery(),
            {
                type: 'links',
                heading: t('More party and event ideas', 'Más ideas para fiestas y eventos'),
                links: [
                    { href: '/groups/birthdays', label: t('Birthday parties at every Time Mission', 'Fiestas de cumpleaños en todos los Time Mission') },
                    ...siblingLinks(location, 'birthday-parties'),
                ],
            },
        ],
        faqs: [
            {
                q: t('Can we bring cake, food, or party extras?', '¿Podemos traer pastel, comida o extras para la fiesta?'),
                a: t(
                    `It varies by location. When you request a quote, Time Mission ${city} will walk you through what it offers, including any food, drink, or add-on packages.`,
                    `Depende del local. Cuando pidas una cotización, Time Mission ${city} te explicará lo que ofrece, incluidos paquetes de comida, bebida o extras.`,
                ),
            },
            {
                q: t('What ages does a Time Mission birthday work for?', '¿Para qué edades funciona un cumpleaños en Time Mission?'),
                a: t(
                    'Time Mission is recommended for ages 6 and up. Kids 6-13 need an adult in the group, and ages 14+ can usually play on their own. Adult birthdays and milestone events work too.',
                    'Time Mission se recomienda a partir de los 6 años. Los niños de 6 a 13 años necesitan un adulto en el grupo, y a partir de los 14 normalmente pueden jugar solos. También funciona para cumpleaños de adultos y fechas especiales.',
                ),
            },
            {
                q: t('How far in advance should we book a birthday party?', '¿Con cuánta anticipación debemos reservar una fiesta de cumpleaños?'),
                a: t(
                    'Three to four weeks is the sweet spot for weekend parties, since weekend slots fill fastest. Weekdays are usually available with a week of notice.',
                    'De tres a cuatro semanas es lo ideal para fiestas de fin de semana, ya que esos horarios se llenan primero. Entre semana suele haber disponibilidad con una semana de anticipación.',
                ),
            },
            {
                q: t("What's the deposit and cancellation policy?", '¿Cuál es la política de depósito y cancelación?'),
                a: t(
                    'Full details, including reschedule windows, are included in the booking confirmation you receive when you book or request a quote.',
                    'Todos los detalles, incluidos los plazos para reprogramar, vienen en la confirmación que recibes al reservar o pedir una cotización.',
                ),
            },
        ],
        cta: {
            heading: t('Ready to celebrate?', '¿Listos para celebrar?'),
            body: t(`Lock in your date at Time Mission ${city}.`, `Asegura tu fecha en Time Mission ${city}.`),
            ctas: [birthdayCta(location), birthdayInquireCta(location)],
        },
    };
}

function chicagoPage(locations) {
    const chicagoLocations = CHICAGO_LOCATION_SLUGS
        .map((slug) => locations.find((location) => location.slug === slug))
        .filter(Boolean);
    const areaNotes = {
        'mount-prospect': t('Northwest suburbs of Chicago', 'Suburbios del noroeste de Chicago'),
        'orland-park': t('Southwest suburbs of Chicago', 'Suburbios del suroeste de Chicago'),
    };
    return {
        id: 'chicago',
        kind: 'chicago',
        canonicalPath: CHICAGO_PATH,
        locationSlug: null,
        targetPhrase: 'time mission chicago',
        seo: {
            title: t('Time Mission Chicago: Mount Prospect & Orland Park Locations', 'Time Mission Chicago: locales en Mount Prospect y Orland Park'),
            description: t(
                'Time Mission serves the Chicago area from two locations: Mount Prospect in the northwest suburbs and Orland Park in the southwest suburbs. 25+ mission rooms each.',
                'Time Mission atiende el área de Chicago desde dos locales: Mount Prospect, en los suburbios del noroeste, y Orland Park, en los del suroeste. Más de 25 salas de misión en cada uno.',
            ),
            ogImage: DEFAULT_OG_IMAGE,
        },
        breadcrumbs: [
            { label: t('Home', 'Inicio'), href: '/' },
            { label: t('Locations', 'Ubicaciones'), href: '/locations' },
            { label: t('Chicago', 'Chicago'), href: CHICAGO_PATH },
        ],
        hero: {
            badge: t('Chicagoland', 'Área de Chicago'),
            photo: ph('lightFloorGroup'),
            heading: t('Time Mission Chicago', 'Time Mission Chicago'),
            subtitle: t(
                'Two Chicago-area locations, one mission: 25+ interactive rooms, team scoring, and a live leaderboard. Choose the location closest to you.',
                'Dos locales en el área de Chicago, una misión: más de 25 salas interactivas, puntuación por equipos y tabla de posiciones en vivo. Elige el local más cercano.',
            ),
            ctas: [],
        },
        sections: [
            {
                type: 'locations',
                badge: t('Choose a location', 'Elige un local'),
                heading: t('Time Mission locations near Chicago', 'Locales de Time Mission cerca de Chicago'),
                intro: t(
                    'There is no Time Mission inside the city limits. Both Chicago-area venues are in the suburbs, each with its own hours and online booking.',
                    'No hay un Time Mission dentro de la ciudad. Los dos locales del área de Chicago están en los suburbios, cada uno con su propio horario y reservas en línea.',
                ),
                locations: chicagoLocations.map((location, index) => ({
                    slug: location.slug,
                    photo: ph(index === 0 ? 'bigBang' : 'artificialIntelligence'),
                    heading: t(`Time Mission ${location.shortName}`, `Time Mission ${location.shortName}`),
                    area: areaNotes[location.slug],
                    address: t(addressText(location), addressText(location)),
                    mapUrl: location.mapUrl || '',
                    phone: location.contact?.phone || '',
                    phoneE164: location.phoneE164 || '',
                    hoursHeading: t('Hours', 'Horario'),
                    hours: hoursRows(location),
                    pageLink: { href: `/${location.slug}`, label: t(`Visit the ${location.shortName} page`, `Ver la página de ${location.shortName}`) },
                    subLinks: SEO_LANDING_KINDS.map((kind) => ({
                        href: `/${location.slug}/${kind}`,
                        label: SEO_LANDING_SUBPAGE_LABELS[kind],
                    })),
                    cta: ticketsCta(location, t(`Book ${location.shortName}`, `Reservar ${location.shortName}`)),
                })),
            },
            photoBreak('lightFloorFriends'),
            {
                type: 'features',
                badge: t('What you play', 'A qué juegas'),
                heading: t('The same mission at both locations', 'La misma misión en ambos locales'),
                intro: t(
                    'Teams of 2 to 5 move through short physical, logic, skill, and coordination rooms, scoring points as they go.',
                    'Equipos de 2 a 5 recorren salas cortas de habilidad física, lógica, destreza y coordinación, sumando puntos en cada una.',
                ),
                cards: [
                    {
                        photo: ph('glitchMatrix'),
                        heading: t('25+ Mission Rooms', 'Más de 25 salas de misión'),
                        body: t('Each room takes a few minutes, about 1 to 5. Replay favorites to beat your score.', 'Cada sala dura unos minutos, de 1 a 5 aproximadamente. Repite tus favoritas para superar tu puntuación.'),
                    },
                    {
                        photo: ph('kidsBallPit'),
                        heading: t('Ages 6 And Up', 'Desde los 6 años'),
                        body: t('Kids 6-13 need an adult in the group, so families can play together.', 'Los niños de 6 a 13 años necesitan un adulto en el grupo, así que las familias pueden jugar juntas.'),
                    },
                    {
                        photo: ph('partyCelebration'),
                        heading: t('Groups And Parties', 'Grupos y fiestas'),
                        body: t('Birthdays, team outings, field trips, and private events at either location.', 'Cumpleaños, salidas de equipo, excursiones escolares y eventos privados en cualquiera de los dos locales.'),
                    },
                ],
            },
            gallery(),
            {
                type: 'links',
                heading: t('Plan your Chicago-area mission', 'Planea tu misión en el área de Chicago'),
                links: [
                    { href: '/groups', label: t('Group events and parties', 'Eventos y fiestas para grupos') },
                    { href: '/missions', label: t('See the missions', 'Ver las misiones') },
                    { href: ESCAPE_ROOM_PATH, label: t('How Time Mission compares to an escape room', 'Time Mission comparado con un escape room') },
                    { href: '/locations', label: t('All Time Mission locations', 'Todos los locales de Time Mission') },
                ],
            },
        ],
        faqs: [
            {
                q: t('Is there a Time Mission in Chicago?', '¿Hay un Time Mission en Chicago?'),
                a: t(
                    'Time Mission serves the Chicago area from two suburban locations: Mount Prospect in the northwest suburbs and Orland Park in the southwest suburbs.',
                    'Time Mission atiende el área de Chicago desde dos locales en los suburbios: Mount Prospect, en el noroeste, y Orland Park, en el suroeste.',
                ),
            },
            {
                q: t('Are Mount Prospect and Orland Park the same experience?', '¿Mount Prospect y Orland Park ofrecen la misma experiencia?'),
                a: t(
                    'Both locations offer 25+ interactive mission rooms for teams of 2 to 5. Hours, booking, and party packages are managed by each location, so book the one you plan to visit.',
                    'Ambos locales ofrecen más de 25 salas de misión interactivas para equipos de 2 a 5. El horario, las reservas y los paquetes para fiestas los gestiona cada local, así que reserva en el que vayas a visitar.',
                ),
            },
            {
                q: t('What ages can play at Time Mission?', '¿Qué edades pueden jugar en Time Mission?'),
                a: t(
                    'Time Mission is recommended for ages 6 and up. Kids 6-13 need an adult in the group, and ages 14+ can usually play on their own under the venue policy.',
                    'Time Mission se recomienda a partir de los 6 años. Los niños de 6 a 13 años necesitan un adulto en el grupo, y a partir de los 14 años normalmente pueden jugar solos según la política del local.',
                ),
            },
        ],
        cta: {
            heading: t('Pick your Chicago-area location', 'Elige tu local en el área de Chicago'),
            body: t('Book online for Mount Prospect or Orland Park.', 'Reserva en línea en Mount Prospect u Orland Park.'),
            ctas: chicagoLocations.map((location) => ticketsCta(location, t(`Book ${location.shortName}`, `Reservar ${location.shortName}`))),
        },
    };
}

function escapeRoomPage(locations) {
    return {
        id: 'time-mission-vs-escape-rooms',
        kind: 'escape-rooms',
        canonicalPath: ESCAPE_ROOM_PATH,
        locationSlug: null,
        targetPhrase: 'escape room near me',
        seo: {
            title: t('Escape Room Near Me? Time Mission vs. Escape Rooms Compared', '¿Un escape room cerca de mí? Time Mission vs. escape rooms'),
            description: t(
                'Searching for an escape room near you? Compare Time Mission, with 25+ short points-based mission rooms, to a classic one-room escape game, and find a location.',
                '¿Buscas un escape room cerca? Compara Time Mission, con más de 25 salas de misión cortas y por puntos, con un escape room clásico de una sola sala, y encuentra un local.',
            ),
            ogImage: DEFAULT_OG_IMAGE,
        },
        breadcrumbs: [
            { label: t('Home', 'Inicio'), href: '/' },
            { label: t('Time Mission vs. Escape Rooms', 'Time Mission vs. escape rooms'), href: ESCAPE_ROOM_PATH },
        ],
        hero: {
            badge: t('Escape room alternative', 'Alternativa al escape room'),
            photo: ph('lightFloorGroup'),
            heading: t('Time Mission vs. Escape Rooms', 'Time Mission vs. escape rooms'),
            subtitle: t(
                'Love escape rooms? Time Mission takes the puzzles, adds physical and skill challenges, and spreads them across 25+ short rooms where every mission scores points.',
                '¿Te encantan los escape rooms? Time Mission toma los acertijos, agrega retos físicos y de destreza, y los reparte en más de 25 salas cortas donde cada misión suma puntos.',
            ),
            ctas: [{ kind: 'tickets', label: t('Book Now', 'Reserve ahora'), locationSlug: null }],
        },
        sections: [
            {
                type: 'compare',
                photo: ph('serverHeist'),
                badge: t('Side by side', 'Lado a lado'),
                heading: t('How Time Mission is different from an escape room', 'En qué se diferencia Time Mission de un escape room'),
                intro: t(
                    'A typical escape room locks your group into one themed room with one long puzzle chain. Time Mission is built around many short missions and a running score.',
                    'Un escape room típico encierra a tu grupo en una sala temática con una larga cadena de acertijos. Time Mission se basa en muchas misiones cortas y una puntuación acumulada.',
                ),
                columns: [
                    {
                        heading: t('Time Mission', 'Time Mission'),
                        items: [
                            t('25+ different mission rooms in one visit', 'Más de 25 salas de misión distintas en una visita'),
                            t('Each room takes about 1 to 5 minutes', 'Cada sala dura de 1 a 5 minutos aproximadamente'),
                            t('Points-based: every mission adds to your team score', 'Por puntos: cada misión suma a la puntuación de tu equipo'),
                            t('Physical, logic, skill, and coordination challenges', 'Retos físicos, de lógica, destreza y coordinación'),
                            t('Pick the order and replay favorites to beat your score', 'Elige el orden y repite tus favoritas para superar tu puntuación'),
                            t('Teams of 2 to 5, and larger groups split into teams', 'Equipos de 2 a 5; los grupos grandes se dividen en equipos'),
                        ],
                    },
                    {
                        heading: t('Classic escape room', 'Escape room clásico'),
                        items: [
                            t('Usually one themed room per booking', 'Normalmente una sala temática por reserva'),
                            t('One long game, often around an hour', 'Un solo juego largo, a menudo de alrededor de una hora'),
                            t('Pass or fail: you escape or the clock runs out', 'Ganas o pierdes: escapas o se acaba el tiempo'),
                            t('Mostly searching, clues, and puzzles', 'Sobre todo búsqueda, pistas y acertijos'),
                            t('A fixed sequence you play once', 'Una secuencia fija que juegas una vez'),
                            t('One group shares one room', 'Un grupo comparte una sola sala'),
                        ],
                    },
                ],
                note: t(
                    'Escape room formats vary by company. This comparison describes a typical single-room escape game.',
                    'Los formatos de escape room varían según la empresa. Esta comparación describe un juego de escape típico de una sola sala.',
                ),
            },
            {
                type: 'features',
                badge: t('Why players switch', 'Por qué los jugadores se cambian'),
                heading: t('What escape room fans like about Time Mission', 'Lo que les gusta de Time Mission a los fans de los escape rooms'),
                cards: [
                    {
                        photo: ph('controlRoom'),
                        heading: t('No Getting Stuck', 'Sin quedarse atascado'),
                        body: t(
                            'If one room is not clicking, move to the next. Short missions keep the energy up for the whole session.',
                            'Si una sala no sale, pasa a la siguiente. Las misiones cortas mantienen la energía durante toda la sesión.',
                        ),
                    },
                    {
                        photo: ph('bigBang'),
                        heading: t('A Score To Beat', 'Una puntuación que superar'),
                        body: t(
                            'Points and a live leaderboard turn every room into friendly competition, within your team or against other teams.',
                            'Los puntos y la tabla de posiciones en vivo convierten cada sala en una competencia amistosa, dentro de tu equipo o contra otros equipos.',
                        ),
                    },
                    {
                        photo: ph('persianPalace'),
                        heading: t('More Ways To Win', 'Más formas de ganar'),
                        body: t(
                            'Puzzle solvers, fast movers, and steady hands all get a room where they shine, so mixed groups work well.',
                            'Los que resuelven acertijos, los más rápidos y los de pulso firme tienen una sala donde brillar, así que los grupos mixtos funcionan bien.',
                        ),
                    },
                ],
            },
            photoBreak('jungleTemple'),
            {
                type: 'list',
                photo: ph('couplePointing'),
                badge: t('Session basics', 'Lo básico de la sesión'),
                heading: t('How a Time Mission visit works', 'Cómo funciona una visita a Time Mission'),
                items: [
                    t('Book a timed session online for your location', 'Reserva en línea una sesión por tiempo en tu local'),
                    t('Sessions are sold in 60, 90, or 120 minute lengths', 'Las sesiones se venden en duraciones de 60, 90 o 120 minutos'),
                    t('Most groups complete 15 to 20 missions in a 90 minute visit', 'La mayoría de los grupos completa de 15 a 20 misiones en una visita de 90 minutos'),
                    t('Recommended for ages 6 and up; kids 6-13 need an adult in the group', 'Recomendado a partir de los 6 años; los niños de 6 a 13 necesitan un adulto en el grupo'),
                ],
                // TODO(content): session lengths and team sizes can vary by venue (Lincoln teams are 2 to 4); confirm before citing per-location specifics.
            },
            gallery(),
            {
                type: 'locationLinks',
                photo: ph('lightFloorFriends'),
                badge: t('Find a location', 'Encuentra un local'),
                heading: t('Find Time Mission near you', 'Encuentra Time Mission cerca de ti'),
                intro: t(
                    'Choose your nearest open location for tickets, hours, and directions.',
                    'Elige el local abierto más cercano para ver entradas, horarios y cómo llegar.',
                ),
                links: locations.map((location) => ({
                    href: `/${location.slug}`,
                    label: t(`Time Mission ${location.shortName}, ${stateCode(location)}`, `Time Mission ${location.shortName}, ${stateCode(location)}`),
                })),
                moreLinks: [
                    { href: CHICAGO_PATH, label: t('Chicago area locations', 'Locales en el área de Chicago') },
                    { href: '/locations', label: t('All locations, including coming soon', 'Todos los locales, incluidos los próximos') },
                ],
            },
        ],
        faqs: [
            {
                q: t('Is Time Mission an escape room?', '¿Time Mission es un escape room?'),
                a: t(
                    'Not exactly. Time Mission blends escape-room puzzles with arcade-style scoring and physical challenges. Instead of one long locked-room game, teams move through 25+ short mission rooms and earn points.',
                    'No exactamente. Time Mission combina acertijos de escape room con puntuación estilo arcade y retos físicos. En lugar de un solo juego largo en una sala cerrada, los equipos recorren más de 25 salas de misión cortas y ganan puntos.',
                ),
            },
            {
                q: t('Is there a Time Mission near me?', '¿Hay un Time Mission cerca de mí?'),
                a: t(
                    'Time Mission has open locations across the United States. Use the location list on this page or the Locations page to find the closest one and book online.',
                    'Time Mission tiene locales abiertos en distintas partes de Estados Unidos. Usa la lista de locales de esta página o la página de Ubicaciones para encontrar el más cercano y reservar en línea.',
                ),
            },
            {
                q: t('How long does a Time Mission visit take?', '¿Cuánto dura una visita a Time Mission?'),
                a: t(
                    'Sessions are sold in 60, 90, or 120 minute lengths, and each mission room takes about 1 to 5 minutes. Most groups complete 15 to 20 missions in a 90 minute visit.',
                    'Las sesiones se venden en duraciones de 60, 90 o 120 minutos, y cada sala de misión dura de 1 a 5 minutos aproximadamente. La mayoría de los grupos completa de 15 a 20 misiones en una visita de 90 minutos.',
                ),
            },
            {
                q: t('Is Time Mission good for people who have never done an escape room?', '¿Time Mission es bueno para quienes nunca han hecho un escape room?'),
                a: t(
                    'Yes. Each room explains a quick challenge, so first-timers can jump in, learn the pattern, and improve their score on the next try.',
                    'Sí. Cada sala presenta un reto rápido, así que quienes vienen por primera vez pueden empezar, aprender la dinámica y mejorar su puntuación en el siguiente intento.',
                ),
            },
        ],
        cta: {
            heading: t('Try the mission', 'Prueba la misión'),
            body: t('Pick a location and book your session.', 'Elige un local y reserva tu sesión.'),
            ctas: [{ kind: 'tickets', label: t('Book Now', 'Reserve ahora'), locationSlug: null }],
        },
    };
}

// ---------------------------------------------------------------------------------------
// Unlisted occasion pages. These bring back pages from the old site at their old URLs
// (/{city}/date-night-ideas and friends). They link back to the location, but nothing on
// the site links to them: the location page leaves them out of its local links.

export const SEO_LANDING_UNLISTED_KINDS = ['family-gathering', 'date-night-ideas', 'youth-group-camp', 'team-building', 'bus-tour'];

/** Inquiry button for a venue's group form, or null when the venue has no form for that type. */
function groupInquireCta(location, groupType, label = t('Inquire Now', 'Pregunta ahora'), secondary = false) {
    if (!location?.groupFormUrls?.[groupType] && !location?.groupFormUrls?.default) return null;
    return { kind: 'groups', groupType, label, locationSlug: location.slug, ...(secondary ? { secondary: true } : {}) };
}

function ctaList(...ctas) {
    return ctas.filter(Boolean);
}

function occasionLinks(location, extra = []) {
    return [
        locationPageLink(location),
        ...extra,
        { href: '/missions', label: t('See the missions', 'Ver las misiones') },
    ];
}

function occasionPage(location, kind, model) {
    const city = location.shortName;
    return {
        id: `${location.slug}-${kind}`,
        kind,
        canonicalPath: `/${location.slug}/${kind}`,
        locationSlug: location.slug,
        unlisted: true,
        breadcrumbs: [
            { label: t('Home', 'Inicio'), href: '/' },
            { label: t(city, city), href: `/${location.slug}` },
            { label: model.crumb, href: `/${location.slug}/${kind}` },
        ],
        ...model,
    };
}

function familyGatheringPage(location) {
    const city = location.shortName;
    const label = cityLabel(location);
    const { min, max } = teamSize(location);
    return occasionPage(location, 'family-gathering', {
        crumb: t('Family Gatherings', 'Reuniones familiares'),
        targetPhrase: `family gathering ideas ${city.toLowerCase()}`,
        seo: {
            title: t(`Family Gatherings in ${label} | Time Mission`, `Reuniones familiares en ${label} | Time Mission`),
            description: t(
                `Planning a family gathering in ${city}? Time Mission ${city} has 25+ indoor mission rooms where kids 6+, parents and grandparents team up and score points together.`,
                `¿Planeas una reunión familiar en ${city}? Time Mission ${city} tiene más de 25 salas de misión bajo techo donde niños desde 6 años, padres y abuelos forman equipo y suman puntos juntos.`,
            ),
            ogImage: GROUPS_OG_IMAGE,
        },
        hero: {
            badge: t(label, label),
            photo: ph('kidsBallPit'),
            heading: t(`Family Gatherings in ${city}`, `Reuniones familiares en ${city}`),
            subtitle: t(
                'Reunions, holiday visits and weekends with the cousins. Split the family into teams, take on 25+ quick mission rooms, and see who tops the leaderboard.',
                'Reencuentros, visitas en las fiestas y fines de semana con los primos. Divide a la familia en equipos, enfrenten más de 25 salas de misión rápidas y vean quién lidera la tabla de posiciones.',
            ),
            ctas: ctaList(ticketsCta(location), groupInquireCta(location, 'private-events', t('Plan a Group Visit', 'Planea una visita en grupo'), true)),
        },
        sections: [
            {
                type: 'features',
                badge: t('Why Time Mission', 'Por qué Time Mission'),
                heading: t('One plan every generation can play', 'Un plan en el que juegan todas las generaciones'),
                intro: t(
                    `Time Mission ${city} is an indoor challenge-room attraction. Teams of ${min} to ${max} move through short physical, logic, skill and coordination missions, so everyone in the family has a room where they shine.`,
                    `Time Mission ${city} es una atracción bajo techo de salas de retos. Equipos de ${min} a ${max} recorren misiones cortas de habilidad física, lógica, destreza y coordinación, así que cada miembro de la familia tiene una sala donde brilla.`,
                ),
                cards: [
                    {
                        photo: ph('glitchMatrix'),
                        heading: t('25+ Mission Rooms', 'Más de 25 salas de misión'),
                        body: t(
                            'Each room is a quick challenge of about 1 to 5 minutes. Pick the order, replay your favorites, and keep the whole family moving.',
                            'Cada sala es un reto rápido de unos 1 a 5 minutos. Elijan el orden, repitan sus favoritas y mantengan a toda la familia en movimiento.',
                        ),
                    },
                    {
                        photo: ph('kidsLaserGrid'),
                        heading: t('Kids And Grown-Ups Together', 'Niños y adultos juntos'),
                        body: t(
                            'Ages 6 and up play together. Kids 6-13 need an adult in the group, which makes it easy to mix generations on every team.',
                            'Desde los 6 años juegan juntos. Los niños de 6 a 13 necesitan un adulto en el grupo, así que es fácil mezclar generaciones en cada equipo.',
                        ),
                    },
                    {
                        photo: ph('bigBang'),
                        heading: t('Friendly Family Rivalry', 'Una rivalidad familiar amistosa'),
                        body: t(
                            'Split into teams and compare scores at the end. Every player also gets a personal score, so the bragging rights are real.',
                            'Divídanse en equipos y comparen puntuaciones al final. Cada jugador también obtiene una puntuación personal, así que el derecho a presumir es real.',
                        ),
                    },
                ],
            },
            photoBreak('jungleTemple'),
            {
                type: 'list',
                photo: ph('partyCelebration'),
                badge: t('Great for', 'Ideal para'),
                heading: t('Family occasions that work at Time Mission', 'Ocasiones familiares que funcionan en Time Mission'),
                items: [
                    t('Family reunions and get-togethers', 'Reencuentros y reuniones familiares'),
                    t('Holiday visits when relatives are in town', 'Visitas en las fiestas cuando la familia está en la ciudad'),
                    t('Weekend outings with cousins, aunts and uncles', 'Salidas de fin de semana con primos y tíos'),
                    t('Celebrating graduations, anniversaries and milestones', 'Celebrar graduaciones, aniversarios y fechas especiales'),
                    t('An indoor plan that does not depend on the weather', 'Un plan bajo techo que no depende del clima'),
                ],
            },
            visitSection(location, t(`Visit Time Mission ${city}`, `Visita Time Mission ${city}`), 'persianPalace'),
            gallery(),
            {
                type: 'links',
                heading: t(`More from Time Mission ${city}`, `Más de Time Mission ${city}`),
                links: occasionLinks(location, [{ href: '/groups/private-events', label: t('Private events at Time Mission', 'Eventos privados en Time Mission') }]),
            },
        ],
        faqs: [
            sharedTeamFaq(location),
            sharedAgeFaq(location),
            {
                q: t('Can we book for a large family group?', '¿Podemos reservar para un grupo familiar grande?'),
                a: t(
                    `Yes. Larger families split into teams and play at the same time. For a big group, send an inquiry and Time Mission ${city} will help plan your visit.`,
                    `Sí. Las familias grandes se dividen en equipos y juegan al mismo tiempo. Para un grupo grande, envía una consulta y Time Mission ${city} te ayudará a planear la visita.`,
                ),
            },
            sharedBookingFaq(location),
        ],
        cta: {
            heading: t('Ready to bring the family?', '¿Listos para traer a la familia?'),
            body: t(`Pick a date and time at Time Mission ${city}.`, `Elige fecha y hora en Time Mission ${city}.`),
            ctas: ctaList(ticketsCta(location), groupInquireCta(location, 'private-events', t('Plan a Group Visit', 'Planea una visita en grupo'), true)),
        },
    });
}

function dateNightPage(location) {
    const city = location.shortName;
    const label = cityLabel(location);
    return occasionPage(location, 'date-night-ideas', {
        crumb: t('Date Night', 'Cita'),
        targetPhrase: `date night ideas ${city.toLowerCase()}`,
        seo: {
            title: t(`Date Night Ideas in ${label} | Time Mission`, `Ideas para una cita en ${label} | Time Mission`),
            description: t(
                `Looking for date night ideas in ${city}? Go head-to-head at Time Mission ${city}: 25+ quick, interactive mission rooms, a live leaderboard and a score for each of you.`,
                `¿Buscas ideas para una cita en ${city}? Compitan cara a cara en Time Mission ${city}: más de 25 salas de misión rápidas e interactivas, tabla en vivo y una puntuación para cada uno.`,
            ),
            ogImage: DEFAULT_OG_IMAGE,
        },
        hero: {
            badge: t(label, label),
            photo: ph('couplePointing'),
            heading: t(`Date Night in ${city}`, `Una cita en ${city}`),
            subtitle: t(
                'Skip dinner and a movie. Take on 25+ interactive mission rooms as a team of two, rack up points, and find out who really carries the team.',
                'Olvídate de la cena y la película. Enfrenten más de 25 salas de misión interactivas como un equipo de dos, sumen puntos y descubran quién lleva realmente al equipo.',
            ),
            ctas: [ticketsCta(location)],
        },
        sections: [
            {
                type: 'features',
                badge: t('Why Time Mission', 'Por qué Time Mission'),
                heading: t(`A date night in ${city} you will talk about after`, `Una cita en ${city} de la que hablarán después`),
                intro: t(
                    `Time Mission ${city} is an indoor challenge-room attraction where teams start at two players. You move through short physical, logic and skill missions together, and every room adds to your score.`,
                    `Time Mission ${city} es una atracción bajo techo de salas de retos donde los equipos empiezan desde dos jugadores. Recorren juntos misiones cortas de habilidad física, lógica y destreza, y cada sala suma a su puntuación.`,
                ),
                cards: [
                    {
                        photo: ph('friendsConsole'),
                        heading: t('A Team Of Two', 'Un equipo de dos'),
                        body: t(
                            'Teams start at two players, so the whole session is just the two of you working together, room after room.',
                            'Los equipos empiezan desde dos jugadores, así que toda la sesión son ustedes dos trabajando juntos, sala tras sala.',
                        ),
                    },
                    {
                        photo: ph('bigBang'),
                        heading: t('Personal Scores', 'Puntuaciones personales'),
                        body: t(
                            'Every player gets a personal score, so you can settle who did better once the missions are done.',
                            'Cada jugador obtiene una puntuación personal, así que pueden decidir quién lo hizo mejor al terminar las misiones.',
                        ),
                    },
                    {
                        photo: ph('glitchMatrix'),
                        heading: t('Something New Every Room', 'Algo nuevo en cada sala'),
                        body: t(
                            'Each of the 25+ rooms is a different challenge of about 1 to 5 minutes, from brain teasers to rooms that get you moving.',
                            'Cada una de las más de 25 salas es un reto distinto de unos 1 a 5 minutos, desde acertijos hasta salas que los ponen en movimiento.',
                        ),
                    },
                ],
            },
            photoBreak('serverHeist'),
            {
                type: 'list',
                photo: ph('friendsBlueRoom'),
                badge: t('Make a night of it', 'Hagan de esto una noche especial'),
                heading: t('Date night ideas at Time Mission', 'Ideas para una cita en Time Mission'),
                items: [
                    t('A first date with built-in conversation starters', 'Una primera cita con temas de conversación incluidos'),
                    t('An anniversary or birthday with a competitive twist', 'Un aniversario o cumpleaños con un toque competitivo'),
                    t('Double dates: two couples, two teams, one leaderboard', 'Citas dobles: dos parejas, dos equipos, una tabla de posiciones'),
                    t('A rematch night to beat your last score', 'Una noche de revancha para superar su última puntuación'),
                ],
            },
            visitSection(location, t(`Visit Time Mission ${city}`, `Visita Time Mission ${city}`), 'persianPalace'),
            gallery(),
            {
                type: 'links',
                heading: t(`More from Time Mission ${city}`, `Más de Time Mission ${city}`),
                links: occasionLinks(location),
            },
        ],
        faqs: [
            {
                q: t('Can just two people play at Time Mission?', '¿Pueden jugar solo dos personas en Time Mission?'),
                a: t(
                    'Yes. Teams start at two players, so a couple can play every mission together as its own team.',
                    'Sí. Los equipos empiezan desde dos jugadores, así que una pareja puede jugar todas las misiones como su propio equipo.',
                ),
            },
            sharedTeamFaq(location),
            sharedBookingFaq(location),
        ],
        cta: {
            heading: t('Ready for date night?', '¿Listos para su cita?'),
            body: t(`Pick a date and time at Time Mission ${city}.`, `Elige fecha y hora en Time Mission ${city}.`),
            ctas: [ticketsCta(location)],
        },
    });
}

function youthGroupCampPage(location) {
    const city = location.shortName;
    const label = cityLabel(location);
    const { min, max } = teamSize(location);
    return occasionPage(location, 'youth-group-camp', {
        crumb: t('Youth Groups & Camps', 'Grupos juveniles y campamentos'),
        targetPhrase: `youth group and camp activities ${city.toLowerCase()}`,
        seo: {
            title: t(`Youth Groups & Camps in ${label} | Time Mission`, `Grupos juveniles y campamentos en ${label} | Time Mission`),
            description: t(
                `Bring your youth group or camp to Time Mission ${city}: 25+ indoor mission rooms built on teamwork, with teams of ${min}-${max} and scores for every player. Ages 6+.`,
                `Trae a tu grupo juvenil o campamento a Time Mission ${city}: más de 25 salas de misión bajo techo basadas en el trabajo en equipo, con equipos de ${min} a ${max} y puntos para cada jugador. Desde 6 años.`,
            ),
            ogImage: GROUPS_OG_IMAGE,
        },
        hero: {
            badge: t('Groups & Parties', 'Grupos y fiestas'),
            photo: ph('kidsFieldTrip'),
            heading: t(`Youth Groups & Camps in ${city}`, `Grupos juveniles y campamentos en ${city}`),
            subtitle: t(
                'An indoor outing that gets the whole group moving, thinking and working together. Split into teams, take on 25+ mission rooms, and crown a winning team.',
                'Una salida bajo techo que pone a todo el grupo a moverse, pensar y trabajar en equipo. Divídanse en equipos, enfrenten más de 25 salas de misión y coronen al equipo ganador.',
            ),
            ctas: ctaList(groupInquireCta(location, 'field-trips'), ticketsCta(location)),
        },
        sections: [
            {
                type: 'features',
                badge: t('Why Time Mission', 'Por qué Time Mission'),
                heading: t('Built for groups of kids and teens', 'Pensado para grupos de niños y adolescentes'),
                intro: t(
                    `Time Mission ${city} splits big groups into teams of ${min} to ${max}. Teams rotate through short missions that test speed, strength, memory and teamwork, so every camper gets a turn to lead.`,
                    `Time Mission ${city} divide los grupos grandes en equipos de ${min} a ${max}. Los equipos rotan por misiones cortas que ponen a prueba la velocidad, la fuerza, la memoria y el trabajo en equipo, así que cada participante tiene su turno para liderar.`,
                ),
                cards: [
                    {
                        photo: ph('teamRedRoom'),
                        heading: t('Teamwork In Every Room', 'Trabajo en equipo en cada sala'),
                        body: t(
                            'Missions only work when the team communicates. It is a natural fit for group-building goals.',
                            'Las misiones solo funcionan cuando el equipo se comunica. Encaja de forma natural con los objetivos de integración del grupo.',
                        ),
                    },
                    {
                        photo: ph('kidsLaserGrid'),
                        heading: t('Something For Every Kid', 'Algo para cada niño'),
                        body: t(
                            'Some rooms are brain teasers and others are physical, so different kids get the chance to shine.',
                            'Algunas salas son acertijos y otras son físicas, así que distintos niños tienen la oportunidad de brillar.',
                        ),
                    },
                    {
                        photo: ph('bigBang'),
                        heading: t('A Leaderboard To Chase', 'Una tabla de posiciones que perseguir'),
                        body: t(
                            'Team scores and a live leaderboard turn the visit into a friendly competition the group will talk about.',
                            'Las puntuaciones por equipo y la tabla de posiciones en vivo convierten la visita en una competencia amistosa de la que el grupo hablará.',
                        ),
                    },
                ],
            },
            photoBreak('piratesAttack'),
            {
                type: 'list',
                photo: ph('kidsBallPit'),
                badge: t('Good to know', 'Bueno saber'),
                heading: t('Planning a youth group visit', 'Cómo planear la visita de un grupo juvenil'),
                items: [
                    t('Great for summer camps, scout troops, church youth groups and clubs', 'Ideal para campamentos de verano, grupos scout, grupos juveniles de iglesia y clubes'),
                    t('Recommended for ages 6 and up', 'Recomendado a partir de los 6 años'),
                    t('Kids 6-13 need an adult in their group, so plan chaperones per team', 'Los niños de 6 a 13 necesitan un adulto en su grupo, así que planea acompañantes por equipo'),
                    t('Large groups split into teams and rotate through the missions', 'Los grupos grandes se dividen en equipos y rotan por las misiones'),
                    t('Send an inquiry for group times and pricing', 'Envía una consulta para conocer horarios y precios para grupos'),
                ],
            },
            visitSection(location, t(`Where to find Time Mission ${city}`, `Dónde encontrar Time Mission ${city}`), 'persianPalace'),
            gallery(),
            {
                type: 'links',
                heading: t(`More from Time Mission ${city}`, `Más de Time Mission ${city}`),
                links: occasionLinks(location, [{ href: '/groups/field-trips', label: t('Field trips at Time Mission', 'Excursiones escolares en Time Mission') }]),
            },
        ],
        faqs: [
            sharedAgeFaq(location),
            {
                q: t('How many chaperones do we need?', '¿Cuántos acompañantes necesitamos?'),
                a: t(
                    'Kids 6-13 need an adult in their group, so plan on at least one adult per team of younger kids. Teens 14 and up can usually play on their own under the venue policy.',
                    'Los niños de 6 a 13 necesitan un adulto en su grupo, así que planea al menos un adulto por cada equipo de niños menores. Los adolescentes de 14 años en adelante normalmente pueden jugar solos según la política del local.',
                ),
            },
            sharedTeamFaq(location),
            {
                q: t('How do we book for a camp or youth group?', '¿Cómo reservamos para un campamento o grupo juvenil?'),
                a: t(
                    `Send a group inquiry and Time Mission ${city} will confirm availability, group pricing and timing for your visit.`,
                    `Envía una consulta de grupo y Time Mission ${city} confirmará la disponibilidad, los precios para grupos y los horarios de tu visita.`,
                ),
            },
        ],
        cta: {
            heading: t('Ready to bring your group?', '¿Listos para traer a su grupo?'),
            body: t(`Tell Time Mission ${city} about your group.`, `Cuéntale a Time Mission ${city} sobre tu grupo.`),
            ctas: ctaList(groupInquireCta(location, 'field-trips'), ticketsCta(location)),
        },
    });
}

function teamBuildingPage(location) {
    const city = location.shortName;
    const label = cityLabel(location);
    const { min, max } = teamSize(location);
    return occasionPage(location, 'team-building', {
        crumb: t('Team Building', 'Team building'),
        targetPhrase: `team building activities ${city.toLowerCase()}`,
        seo: {
            title: t(`Team Building Activities in ${label} | Time Mission`, `Actividades de team building en ${label} | Time Mission`),
            description: t(
                `Team building in ${city} that people actually enjoy. Time Mission ${city} splits your group into teams of ${min}-${max} for 25+ quick mission rooms and a live leaderboard.`,
                `Team building en ${city} que de verdad disfrutan. Time Mission ${city} divide a tu grupo en equipos de ${min} a ${max} para más de 25 salas de misión rápidas y una tabla en vivo.`,
            ),
            ogImage: GROUPS_OG_IMAGE,
        },
        hero: {
            badge: t('Groups & Parties', 'Grupos y fiestas'),
            photo: ph('teamEvent'),
            heading: t(`Team Building in ${city}`, `Team building en ${city}`),
            subtitle: t(
                'Get your team out of the office and into the missions. Quick challenges, real collaboration, and a leaderboard that keeps everyone talking long after.',
                'Saca a tu equipo de la oficina y llévalo a las misiones. Retos rápidos, colaboración real y una tabla de posiciones de la que todos seguirán hablando.',
            ),
            ctas: ctaList(groupInquireCta(location, 'corporate'), ticketsCta(location, t('Book Tickets', 'Reservar entradas'))),
        },
        sections: [
            {
                type: 'features',
                badge: t('Why Time Mission', 'Por qué Time Mission'),
                heading: t('Team building that does not feel like a workshop', 'Team building que no parece un taller'),
                intro: t(
                    `At Time Mission ${city}, your group splits into teams of ${min} to ${max} and moves through 25+ short missions. Each room rewards communication, quick decisions and different strengths.`,
                    `En Time Mission ${city}, tu grupo se divide en equipos de ${min} a ${max} y recorre más de 25 misiones cortas. Cada sala premia la comunicación, las decisiones rápidas y las distintas fortalezas.`,
                ),
                cards: [
                    {
                        photo: ph('teamRedRoom'),
                        heading: t('Real Collaboration', 'Colaboración real'),
                        body: t(
                            'Missions are built for teams. Players have to talk, divide the work and adapt fast to score.',
                            'Las misiones están pensadas para equipos. Los jugadores tienen que hablar, repartir el trabajo y adaptarse rápido para sumar puntos.',
                        ),
                    },
                    {
                        photo: ph('glitchMatrix'),
                        heading: t('Everyone Contributes', 'Todos aportan'),
                        body: t(
                            'Rooms test speed, strength, memory and logic, so it is not just the most athletic person who carries the team.',
                            'Las salas ponen a prueba la velocidad, la fuerza, la memoria y la lógica, así que no es solo la persona más atlética quien lleva al equipo.',
                        ),
                    },
                    {
                        photo: ph('bigBang'),
                        heading: t('Built-In Competition', 'Competencia incluida'),
                        body: t(
                            'Teams compare scores on a live leaderboard, which turns a group outing into a friendly rivalry between departments.',
                            'Los equipos comparan puntuaciones en una tabla en vivo, lo que convierte la salida en una rivalidad amistosa entre departamentos.',
                        ),
                    },
                ],
            },
            photoBreak('jungleTemple'),
            {
                type: 'list',
                photo: ph('friendsConsole'),
                badge: t('Great for', 'Ideal para'),
                heading: t('Ways teams use Time Mission', 'Cómo usan los equipos Time Mission'),
                items: [
                    t('Team outings and offsites', 'Salidas y actividades fuera de la oficina'),
                    t('Onboarding new hires', 'Integración de nuevos empleados'),
                    t('End-of-quarter and holiday celebrations', 'Celebraciones de fin de trimestre y de fin de año'),
                    t('Client and partner entertainment', 'Entretenimiento para clientes y socios'),
                    t('Department vs. department competitions', 'Competencias entre departamentos'),
                ],
            },
            visitSection(location, t(`Where to find Time Mission ${city}`, `Dónde encontrar Time Mission ${city}`), 'persianPalace'),
            gallery(),
            {
                type: 'links',
                heading: t(`More from Time Mission ${city}`, `Más de Time Mission ${city}`),
                links: occasionLinks(location, [{ href: '/groups/corporate', label: t('Corporate events at Time Mission', 'Eventos corporativos en Time Mission') }]),
            },
        ],
        faqs: [
            sharedTeamFaq(location),
            {
                q: t('Is Time Mission good for coworkers who are not into games?', '¿Time Mission es bueno para compañeros a los que no les gustan los juegos?'),
                a: t(
                    'Yes. Rooms are short, about 1 to 5 minutes, and mix brain teasers with physical challenges, so people with different strengths all contribute.',
                    'Sí. Las salas son cortas, de unos 1 a 5 minutos, y combinan acertijos con retos físicos, así que personas con distintas fortalezas aportan.',
                ),
            },
            {
                q: t('How do we book a team building event?', '¿Cómo reservamos un evento de team building?'),
                a: t(
                    `Send a corporate inquiry and Time Mission ${city} will confirm availability, group pricing and any event options for your team.`,
                    `Envía una consulta corporativa y Time Mission ${city} confirmará la disponibilidad, los precios para grupos y las opciones de evento para tu equipo.`,
                ),
            },
        ],
        cta: {
            heading: t('Ready to bring your team?', '¿Listos para traer a su equipo?'),
            body: t(`Tell Time Mission ${city} about your team.`, `Cuéntale a Time Mission ${city} sobre tu equipo.`),
            ctas: ctaList(groupInquireCta(location, 'corporate'), ticketsCta(location, t('Book Tickets', 'Reservar entradas'))),
        },
    });
}

function busTourPage(location) {
    const city = location.shortName;
    const label = cityLabel(location);
    const { min, max } = teamSize(location);
    return occasionPage(location, 'bus-tour', {
        crumb: t('Bus Tours', 'Tours en autobús'),
        targetPhrase: `bus tour group activities ${city.toLowerCase()}`,
        seo: {
            title: t(`Bus Tours & Travel Groups in ${label} | Time Mission`, `Tours en autobús y grupos de viaje en ${label} | Time Mission`),
            description: t(
                `Add Time Mission ${city} to your bus tour or group trip. 25+ indoor mission rooms, teams of ${min}-${max}, and a stop that works rain or shine for large groups.`,
                `Agrega Time Mission ${city} a tu tour en autobús o viaje en grupo. Más de 25 salas de misión bajo techo, equipos de ${min} a ${max} y una parada que funciona con cualquier clima para grupos grandes.`,
            ),
            ogImage: GROUPS_OG_IMAGE,
        },
        hero: {
            badge: t('Groups & Parties', 'Grupos y fiestas'),
            photo: ph('lightFloorFriends'),
            heading: t(`Bus Tours & Travel Groups in ${city}`, `Tours en autobús y grupos de viaje en ${city}`),
            subtitle: t(
                'Planning a group trip through the area? Give your travelers an indoor stop they will actually play, with 25+ quick missions and a leaderboard to compete on.',
                '¿Planeas un viaje en grupo por la zona? Dale a tus viajeros una parada bajo techo en la que de verdad jugarán, con más de 25 misiones rápidas y una tabla de posiciones para competir.',
            ),
            ctas: ctaList(groupInquireCta(location, 'private-events'), ticketsCta(location, t('Book Tickets', 'Reservar entradas'))),
        },
        sections: [
            {
                type: 'features',
                badge: t('Why Time Mission', 'Por qué Time Mission'),
                heading: t('An easy stop for a busload of people', 'Una parada fácil para un autobús lleno de gente'),
                intro: t(
                    `Time Mission ${city} splits large groups into teams of ${min} to ${max}. Teams move through short missions on their own path, so a big group stays busy without long waits for one room.`,
                    `Time Mission ${city} divide los grupos grandes en equipos de ${min} a ${max}. Los equipos recorren misiones cortas a su propio ritmo, así que un grupo grande se mantiene ocupado sin largas esperas por una sola sala.`,
                ),
                cards: [
                    {
                        photo: ph('teamRedRoom'),
                        heading: t('Made For Big Groups', 'Pensado para grupos grandes'),
                        body: t(
                            'Large groups split into teams and play at the same time, then compare scores at the end.',
                            'Los grupos grandes se dividen en equipos y juegan al mismo tiempo, y luego comparan puntuaciones al final.',
                        ),
                    },
                    {
                        photo: ph('glitchMatrix'),
                        heading: t('Indoors, Rain Or Shine', 'Bajo techo, llueva o truene'),
                        body: t(
                            'An indoor stop keeps your itinerary on track whatever the weather does.',
                            'Una parada bajo techo mantiene tu itinerario en marcha sin importar el clima.',
                        ),
                    },
                    {
                        photo: ph('bigBang'),
                        heading: t('Fun For Mixed Ages', 'Diversión para todas las edades'),
                        body: t(
                            'Recommended for ages 6 and up, with rooms that mix brain teasers and physical challenges.',
                            'Recomendado a partir de los 6 años, con salas que combinan acertijos y retos físicos.',
                        ),
                    },
                ],
            },
            photoBreak('serverHeist'),
            {
                type: 'list',
                photo: ph('teamEvent'),
                badge: t('Great for', 'Ideal para'),
                heading: t('Groups that stop at Time Mission', 'Grupos que paran en Time Mission'),
                items: [
                    t('Tour operators and group travel planners', 'Operadores turísticos y organizadores de viajes en grupo'),
                    t('School and student travel groups', 'Grupos de viaje escolares y de estudiantes'),
                    t('Sports teams on the road', 'Equipos deportivos de gira'),
                    t('Church, club and community trips', 'Viajes de iglesias, clubes y comunidades'),
                ],
            },
            visitSection(location, t(`Where to find Time Mission ${city}`, `Dónde encontrar Time Mission ${city}`), 'persianPalace'),
            gallery(),
            {
                type: 'links',
                heading: t(`More from Time Mission ${city}`, `Más de Time Mission ${city}`),
                links: occasionLinks(location, [{ href: '/groups/private-events', label: t('Private events at Time Mission', 'Eventos privados en Time Mission') }]),
            },
        ],
        faqs: [
            sharedTeamFaq(location),
            sharedAgeFaq(location),
            {
                q: t('How do we book a stop for a tour group?', '¿Cómo reservamos una parada para un grupo de tour?'),
                a: t(
                    `Send a group inquiry with your date and group size, and Time Mission ${city} will confirm availability, timing and group pricing.`,
                    `Envía una consulta de grupo con la fecha y el tamaño del grupo, y Time Mission ${city} confirmará la disponibilidad, los horarios y los precios para grupos.`,
                ),
            },
        ],
        cta: {
            heading: t('Planning a group trip?', '¿Planeas un viaje en grupo?'),
            body: t(`Tell Time Mission ${city} about your group.`, `Cuéntale a Time Mission ${city} sobre tu grupo.`),
            ctas: ctaList(groupInquireCta(location, 'private-events'), ticketsCta(location, t('Book Tickets', 'Reservar entradas'))),
        },
    });
}

/** All SEO landing page models for the given location list (raw or site-profiled). */
export function buildSeoLandingPages(allLocationRecords, region = 'us') {
    const locations = seoLandingLocations(allLocationRecords, region);
    const pages = [escapeRoomPage(locations)];
    if (CHICAGO_LOCATION_SLUGS.every((slug) => locations.some((location) => location.slug === slug))) {
        pages.push(chicagoPage(locations));
    }
    for (const location of locations) {
        pages.push(thingsToDoPage(location), kidsAndFamilyPage(location), birthdayPartiesPage(location));
        pages.push(
            familyGatheringPage(location),
            dateNightPage(location),
            youthGroupCampPage(location),
            teamBuildingPage(location),
            busTourPage(location),
        );
    }
    return pages.map(dedupeGallery);
}

/** Keep the gallery strip from repeating photos the page already shows. */
function dedupeGallery(page) {
    const used = new Set();
    const walk = (value) => {
        if (!value || typeof value !== 'object') return;
        if (Array.isArray(value)) { value.forEach(walk); return; }
        if (value.type === 'gallery') return;
        if (typeof value.id === 'string' && Array.isArray(value.sources)) used.add(value.id);
        Object.values(value).forEach(walk);
    };
    walk(page.hero);
    walk(page.sections);
    for (const section of page.sections) {
        if (section.type === 'gallery') section.photos = section.photos.filter((photo) => !used.has(photo.id));
    }
    return page;
}

export function findSeoLandingPage(allLocationRecords, canonicalPath, region = 'us') {
    const page = buildSeoLandingPages(allLocationRecords, region).find((entry) => entry.canonicalPath === canonicalPath);
    if (!page) throw new Error(`No SEO landing page for ${canonicalPath}`);
    return page;
}

function isCopy(value) {
    return Boolean(value)
        && typeof value === 'object'
        && !Array.isArray(value)
        && Object.keys(value).length === 2
        && typeof value.en === 'string'
        && typeof value.es === 'string';
}

/** Every { en, es } pair in a page model, in document order. */
export function collectCopyPairs(value, out = []) {
    if (isCopy(value)) {
        out.push(value);
    } else if (Array.isArray(value)) {
        for (const entry of value) collectCopyPairs(entry, out);
    } else if (value && typeof value === 'object') {
        for (const entry of Object.values(value)) collectCopyPairs(entry, out);
    }
    return out;
}
