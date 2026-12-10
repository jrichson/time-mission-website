// Mega-menu content: desktop nav hover panels (SiteNav) and the mobile menu's expandable sections.
// Images are the 480w crops already in /assets.
export const megaMenus: Record<string, {
    cards: { title: string; text: string; href: string; img: string; i18n?: string; textI18n?: string }[];
    links: { label: string; href: string; i18n?: string }[];
    // When set, `cards` is a pool: three are shown at random (nav.js) and this tile comes last.
    viewAll?: { title: string; text: string; href: string; img: string; i18n?: string; textI18n?: string };
}> = {
    '/missions': {
        cards: [
            { title: 'Magma Mayhem', text: 'Dodge the lava. Hit the targets.', href: '/missions', img: '/assets/photos/experiences/Time-Mission-Magma-Mayhem-1-480.webp', textI18n: 'nav.mega.missions.magmaMayhem' },
            { title: 'Alien Awakening', text: 'Crack the code before they wake.', href: '/missions', img: '/assets/photos/experiences/Time-Mission_Alien_Awakening-480.webp', textI18n: 'nav.mega.missions.alienAwakening' },
            { title: 'Big Bang', text: 'Rebuild the universe, fast.', href: '/missions', img: '/assets/photos/experiences/Time-Mission_Big-Bang-480.webp', textI18n: 'nav.mega.missions.bigBang' },
            { title: 'Server Heist', text: 'Slip past the lasers.', href: '/missions', img: '/assets/photos/experiences/Time-Mission_Server_Heist5-480.webp', textI18n: 'nav.mega.missions.serverHeist' },
            { title: 'Glitch Matrix', text: 'Find the pattern before it finds you.', href: '/missions', img: '/assets/photos/experiences/Time-Mission_Glitch-Matrix-480.webp', textI18n: 'nav.mega.missions.glitchMatrix' },
            { title: 'Jungle Temple', text: 'Brave the traps of a lost temple.', href: '/missions', img: '/assets/photos/experiences/Time-Mission_Jungle-Temple-480.webp', textI18n: 'nav.mega.missions.jungleTemple' },
            { title: 'Orbital Relay', text: 'Keep the station running.', href: '/missions', img: '/assets/photos/experiences/Time-Mission_Orbital_Relay-480.webp', textI18n: 'nav.mega.missions.orbitalRelay' },
            { title: 'Piano Piano', text: 'Play it back, note for note.', href: '/missions', img: '/assets/photos/experiences/Time-Mission_Piano_Piano-480.webp', textI18n: 'nav.mega.missions.pianoPiano' },
            { title: 'Pirates Attack', text: 'Defend the ship. Sink the raiders.', href: '/missions', img: '/assets/photos/experiences/Time-Mission_Pirates_Attack-480.webp', textI18n: 'nav.mega.missions.piratesAttack' },
        ],
        viewAll: { title: 'View All', text: 'See all 25+ missions.', href: '/missions', img: '/assets/photos/experiences/Time-Mission_Orbital_Pit-480.webp', textI18n: 'nav.mega.missions.viewAllText', i18n: 'home.missions.viewAll' },
        links: [
            { label: 'Leaderboard', href: '/leaderboard', i18n: 'leaderboard.badge' },
            { label: 'All 25+ missions', href: '/missions', i18n: 'nav.mega.missions.all' },
            { label: 'Physical', href: '/missions?filter=physical', i18n: 'nav.mega.filter.physical' },
            { label: 'Mental', href: '/missions?filter=mental', i18n: 'nav.mega.filter.mental' },
            { label: 'Skill', href: '/missions?filter=skill', i18n: 'nav.mega.filter.skill' },
            { label: 'Speed', href: '/missions?filter=speed', i18n: 'nav.mega.filter.speed' },
        ],
    },
    '/groups': {
        cards: [
            { title: 'Birthdays', text: 'Games, cake and a crew to celebrate.', href: '/groups/birthdays', img: '/assets/photos/experiences/_Time-Mission_0321-480.webp', i18n: 'home.groups.birthdays', textI18n: 'nav.mega.groups.birthdays' },
            { title: 'Corporate', text: 'Team building people actually enjoy.', href: '/groups/corporate', img: '/assets/photos/groups/corporate-events-480.webp', i18n: 'home.groups.corporate', textI18n: 'nav.mega.groups.corporate' },
            { title: 'Field Trips', text: 'Learning disguised as pure fun.', href: '/groups/field-trips', img: '/assets/photos/groups/field-trips-480.webp', i18n: 'home.groups.fieldTrips', textI18n: 'nav.mega.groups.fieldTrips' },
            { title: 'Bachelor/ette', text: 'Make the last night out legendary.', href: '/groups/bachelor-ette', img: '/assets/photos/groups/bachelor-bachelorette-480.webp', i18n: 'home.groups.bachelor', textI18n: 'nav.mega.groups.bachelor' },
        ],
        links: [
            { label: 'All groups & parties', href: '/groups', i18n: 'nav.mega.groups.all' },
            { label: 'Private Events', href: '/groups/private-events', i18n: 'home.groups.privateEvents' },
            { label: 'Holidays', href: '/groups/holidays', i18n: 'home.groups.holidays' },
            { label: 'Plan an event', href: '/contact#type=event', i18n: 'nav.mega.groups.plan' },
        ],
    },
    '/about': {
        cards: [
            { title: 'How to Play', text: 'Team up, pick your missions, beat the clock.', href: '/about', img: '/assets/photos/venue/_Time-Mission_0024-480.webp', textI18n: 'nav.mega.about.howToPlay', i18n: 'footer.howToPlay' },
            { title: 'Locations', text: 'Find a Time Mission near you.', href: '/locations', img: '/assets/photos/promos/brussels-late-night-480.webp', i18n: 'nav.locations', textI18n: 'nav.mega.about.locations' },
            { title: 'Gift Cards', text: 'Give the gift of adventure.', href: '/gift-cards', img: '/assets/photos/groups/holiday-parties-480.webp', i18n: 'nav.giftCards', textI18n: 'nav.mega.about.giftCards' },
            { title: 'Blog', text: 'News, tips and new missions.', href: '/blog', img: '/assets/photos/venue/_Time-Mission_0078-480.webp', textI18n: 'nav.mega.about.blog', i18n: 'nav.blog' },
        ],
        links: [
            { label: 'FAQ', href: '/faq', i18n: 'nav.faq' },
            { label: 'Contact', href: '/contact', i18n: 'nav.contact' },
            { label: 'Press', href: '/press', i18n: 'footer.press' },
            { label: 'Waiver', href: '/waiver', i18n: 'footer.waiver' },
        ],
    },
};

// Desktop FAQ hover panel: popular questions linking straight to their answers on /faq.
// Anchors come from faqAnchorId(section id, question) in faq-anchor.ts.
export const faqMenu: {
    questions: { q: string; preview: string; section: string; source: string; qI18n: string; previewI18n: string }[];
    seeAll: { label: string; href: string; i18n: string };
} = {
    questions: [
        { q: 'How long is a session?', preview: 'Pick 60, 90 or 120 minutes of play.', section: 'general', source: 'How long is a session?', qI18n: 'nav.mega.faq.session.q', previewI18n: 'nav.mega.faq.session.a' },
        { q: 'What ages can play?', preview: 'Ages 6 to 106. Kids 6 to 13 play with an adult.', section: 'general', source: 'What ages can play?', qI18n: 'nav.mega.faq.ages.q', previewI18n: 'nav.mega.faq.ages.a' },
        { q: 'Do I need to book in advance?', preview: 'Recommended, especially on weekends.', section: 'general', source: 'Do I need to book in advance?', qI18n: 'nav.mega.faq.booking.q', previewI18n: 'nav.mega.faq.booking.a' },
        { q: 'How many players per team?', preview: 'Teams are 2 to 5 players.', section: 'general', source: 'How many people can play together?', qI18n: 'nav.mega.faq.team.q', previewI18n: 'nav.mega.faq.team.a' },
        { q: 'Can I book a party or group event?', preview: 'Yes: birthdays, team outings and private events.', section: 'general', source: 'Can we host a birthday party or private event?', qI18n: 'nav.mega.faq.groups.q', previewI18n: 'nav.mega.faq.groups.a' },
    ],
    seeAll: { label: 'See All FAQs', href: '/faq', i18n: 'home.faq.seeAll' },
};
