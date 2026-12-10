/**
 * Real Time Mission photos (all under /assets/photos) used by the SEO landing pages.
 *
 * Every entry lists its responsive WebP sizes, a JPEG fallback, its intrinsic size,
 * a focal point (CSS object-position, biased up so heads stay in frame) and
 * descriptive alt text as an { en, es } pair so the Spanish route gets it too.
 *
 * Photos are venue-wide marketing shots, so alt text describes what is in the photo
 * and does not claim a specific location.
 *
 * Plain .mjs so the Astro component and the Node sync script share it.
 */

/** @returns {{ en: string, es: string }} */
const t = (en, es) => ({ en, es });

/** @param {string} dir @param {string} base @param {number[]} sizes @param {number} full */
function variants(dir, base, sizes, full) {
    const folder = dir ? `/assets/photos/${dir}` : '/assets/photos';
    const list = sizes.map((width) => ({ src: `${folder}/${base}-${width}.webp`, width }));
    // full === null: the largest size is already in `sizes` (group photos have no un-suffixed WebP).
    if (full !== null) list.push({ src: `${folder}/${base}.webp`, width: full });
    return list;
}

function photo(id, { dir, base, sizes = [480, 800, 1200], full, width, height, fallback, focal = 'center 30%', alt }) {
    return {
        id,
        sources: variants(dir, base, sizes, full === undefined ? width : full),
        fallback: `${dir ? `/assets/photos/${dir}` : '/assets/photos'}/${fallback ?? `${base}.jpg`}`,
        width,
        height,
        focal,
        alt,
    };
}

export const SEO_LANDING_PHOTOS = {
    lightFloorGroup: photo('lightFloorGroup', {
        dir: 'experiences', base: 'Time-Mission-Magma-Mayhem-1', width: 1920, height: 1280, focal: 'center 30%',
        alt: t('Group of players racing across a glowing light-up floor in a Time Mission mission room', 'Grupo de jugadores corriendo sobre un piso iluminado en una sala de misión de Time Mission'),
    }),
    lightFloorFriends: photo('lightFloorFriends', {
        dir: '', base: 'TM-Groups', width: 1920, height: 1280, focal: 'center 25%',
        alt: t('Friends jumping between lit floor tiles during a Time Mission challenge', 'Amigos saltando entre baldosas iluminadas durante un reto de Time Mission'),
    }),
    glitchMatrix: photo('glitchMatrix', {
        dir: 'experiences', base: 'Time-Mission_Glitch-Matrix', width: 1920, height: 1280, focal: 'center 35%',
        alt: t('Players working together in the neon green Glitch Matrix mission room', 'Jugadores trabajando juntos en la sala de misión Glitch Matrix, de neón verde'),
    }),
    bigBang: photo('bigBang', {
        dir: 'experiences', base: 'Time-Mission_Big-Bang', width: 1920, height: 1280, focal: 'center 30%',
        alt: t('Three players hitting targets on a galaxy wall in the Big Bang mission room', 'Tres jugadores golpeando objetivos en una pared galáctica en la sala de misión Big Bang'),
    }),
    artificialIntelligence: photo('artificialIntelligence', {
        dir: 'experiences', base: 'Time-Mission_Artificial_Intelligence', width: 1920, height: 1280, focal: 'center 30%',
        alt: t('Two players reaching for glowing panels in the white Artificial Intelligence room', 'Dos jugadoras alcanzando paneles iluminados en la sala blanca Artificial Intelligence'),
    }),
    controlRoom: photo('controlRoom', {
        dir: 'experiences', base: 'Time-Mission_Control-Room', width: 1280, height: 1920, full: 1280, focal: 'center 25%',
        alt: t('Smiling player pressing lit buttons in the Control Room mission', 'Jugadora sonriente presionando botones iluminados en la misión Control Room'),
    }),
    jungleTemple: photo('jungleTemple', {
        dir: 'experiences', base: 'Time-Mission_Jungle-Temple', width: 1920, height: 1280, focal: 'center 35%',
        alt: t('Players swinging on ropes over a glowing floor in the Jungle Temple room', 'Jugadores balanceándose en cuerdas sobre un piso iluminado en la sala Jungle Temple'),
    }),
    persianPalace: photo('persianPalace', {
        dir: 'experiences', base: 'Time-Mission_Persian-0Palace', width: 1920, height: 1280, focal: 'center 30%',
        alt: t('Two players solving light panels in the Persian Palace mission room', 'Dos jugadores resolviendo paneles de luz en la sala de misión Persian Palace'),
    }),
    piratesAttack: photo('piratesAttack', {
        dir: 'experiences', base: 'Time-Mission_Pirates_Attack', width: 1920, height: 1440, fallback: 'Time-Mission_Pirates_Attack.JPG', focal: 'center 35%',
        alt: t('Young player aiming a cannon on the deck of the Pirates Attack room', 'Joven jugador apuntando un cañón en la cubierta de la sala Pirates Attack'),
    }),
    serverHeist: photo('serverHeist', {
        dir: 'experiences', base: 'Time-Mission_Server_Heist5', width: 1920, height: 1280, fallback: 'Time-Mission_Server_Heist5.jpeg', focal: 'center 35%',
        alt: t('Players ducking under green lasers in the Server Heist mission room', 'Jugadores agachándose bajo láseres verdes en la sala de misión Server Heist'),
    }),
    couplePointing: photo('couplePointing', {
        dir: 'experiences', base: '_Time-Mission_0230', width: 1280, height: 1920, full: 1280, focal: 'center 20%',
        alt: t('Couple pointing out the next clue on a carved wall during a mission', 'Pareja señalando la siguiente pista en una pared tallada durante una misión'),
    }),
    kidsBallPit: photo('kidsBallPit', {
        dir: 'experiences', base: '_Time-Mission_0321', width: 1920, height: 1280, focal: 'center 30%',
        alt: t('Kids laughing in a room full of giant silver balls at Time Mission', 'Niños riendo en una sala llena de bolas plateadas gigantes en Time Mission'),
    }),
    teamRedRoom: photo('teamRedRoom', {
        dir: 'experiences', base: '_Time-Mission_0450', width: 1920, height: 1280, focal: 'center 30%',
        alt: t('Teammates pulling levers together in a red-lit mission room', 'Compañeros de equipo tirando de palancas juntos en una sala de misión con luz roja'),
    }),
    kidsLaserGrid: photo('kidsLaserGrid', {
        dir: 'experiences', base: '_Time-Mission_0459', width: 1920, height: 1280, focal: 'center 40%',
        alt: t('Two kids stepping across a glowing red grid in a mission room', 'Dos niños cruzando una cuadrícula roja iluminada en una sala de misión'),
    }),
    friendsConsole: photo('friendsConsole', {
        dir: 'experiences', base: '_Time-Mission_0517', width: 1600, height: 1067, focal: 'center 30%',
        alt: t('Two friends cheering at a puzzle console inside a mission room', 'Dos amigas celebrando frente a una consola de acertijos dentro de una sala de misión'),
    }),
    friendsBlueRoom: photo('friendsBlueRoom', {
        dir: 'experiences', base: 'experiences-hero', sizes: [640, 960, 1280], width: 1920, height: 2877, focal: 'center 20%',
        alt: t('Two friends posing inside a glowing blue mission room', 'Dos amigas posando dentro de una sala de misión azul iluminada'),
    }),
    birthdayGroup: photo('birthdayGroup', {
        dir: 'groups', base: 'bachelor-bachelorette', sizes: [480, 800, 1200, 1600], full: null, width: 1600, height: 1068, focal: 'center 25%',
        alt: t('Group of friends celebrating together at Time Mission', 'Grupo de amigas celebrando juntas en Time Mission'),
    }),
    teamEvent: photo('teamEvent', {
        dir: 'groups', base: 'corporate-events', sizes: [480, 800, 1200, 1600], full: null, width: 1600, height: 1280, focal: 'center 25%',
        alt: t('Team racing through an Egyptian-themed mission room', 'Equipo recorriendo una sala de misión con temática egipcia'),
    }),
    kidsFieldTrip: photo('kidsFieldTrip', {
        dir: 'groups', base: 'field-trips', sizes: [480, 800, 1200, 1600], full: null, width: 1600, height: 1067, focal: 'center 40%',
        alt: t('Kids crawling through a fireplace challenge in a mission room', 'Niños gateando por un reto de chimenea en una sala de misión'),
    }),
    partyCelebration: photo('partyCelebration', {
        dir: 'groups', base: 'holiday-parties', sizes: [480, 800, 1200, 1600], full: null, width: 1600, height: 1068, focal: 'center 30%',
        alt: t('Players celebrating a win inside a red and black mission room', 'Jugadores celebrando una victoria dentro de una sala de misión roja y negra'),
    }),
    koiGardens: photo('koiGardens', {
        dir: 'experiences', base: 'Time-Mission_Koi_Gardens', width: 1600, height: 907, focal: 'center 50%',
        alt: t('The Koi Gardens mission room, lit in red and gold', 'La sala de misión Koi Gardens, iluminada en rojo y dorado'),
    }),
    seaLab: photo('seaLab', {
        dir: 'experiences', base: 'Time-Mission_Sea_Lab', width: 1600, height: 900, focal: 'center 50%',
        alt: t('The underwater-themed Sea Lab mission room', 'La sala de misión Sea Lab, con temática submarina'),
    }),
    orbitalRelay: photo('orbitalRelay', {
        dir: 'experiences', base: 'Time-Mission_Orbital_Relay', width: 1600, height: 900, focal: 'center 50%',
        alt: t('The colorful Orbital Relay mission room', 'La colorida sala de misión Orbital Relay'),
    }),
    lookingGlass: photo('lookingGlass', {
        dir: 'experiences', base: 'Time-Mission_Looking_Glass', width: 1600, height: 900, focal: 'center 50%',
        alt: t('The Looking Glass mission room with its Big Brother screens', 'La sala de misión Looking Glass con sus pantallas de Big Brother'),
    }),
    egyptianTomb: photo('egyptianTomb', {
        dir: 'experiences', base: 'Time-Mission_Egyptian_Tomb', width: 1920, height: 1280, focal: 'center 40%',
        alt: t('The Egyptian Tomb mission room with its Anubis statue', 'La sala de misión Egyptian Tomb con su estatua de Anubis'),
    }),
};

/** Photos the gallery strip shows, in order: mission rooms and people playing. */
export const SEO_LANDING_GALLERY = [
    'teamRedRoom', 'serverHeist', 'koiGardens', 'controlRoom', 'piratesAttack',
    'seaLab', 'friendsConsole', 'orbitalRelay', 'friendsBlueRoom', 'lookingGlass',
];

export const SEO_LANDING_GALLERY_LABEL = t('Inside Time Mission', 'Dentro de Time Mission');

/** @param {string} id */
export function seoLandingPhoto(id) {
    const entry = SEO_LANDING_PHOTOS[id];
    if (!entry) throw new Error(`Unknown SEO landing photo: ${id}`);
    return entry;
}
