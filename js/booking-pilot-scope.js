// Explicitly approved US ticket destinations. A new location in the CMS cannot enroll itself.
export const checkouts = Object.freeze({
    'mount-prospect': 'https://book.mountprospect.timemission.com/timemissionmountprospect/onlinecheckout/en-us/home',
    'philadelphia': 'https://book.philadelphia.timemission.com/timemissionphiladelphiapa/onlinecheckout/en-us/home',
    'manassas': 'https://book.manassas.timemission.com/timemissionmanassasmall/onlinecheckout/en-us/home',
    'houston': 'https://book.houston.timemission.com/timemissionhouston/onlinecheckout/en-us/home',
    'orland-park': 'https://book.orlandpark.timemission.com/timemissionorlandpark/onlinecheckout/en-us/home',
    'dallas': 'https://book.dallas.timemission.com/TimeMissiondallas/onlinecheckout/en-US/products',
    'nashville': 'https://book.nashville.timemission.com/timemissionnashville/onlinecheckout/en-us/home',
});

// Only public route labels can leave the browser. Never send URLs, campaign slugs or form values.
const pages = [
    'about', 'missions', 'faq', 'contact', 'groups', 'educators', 'creators', 'promos', 'signup',
    'holiday-party', 'things-to-do', 'kids-and-family', 'birthday-parties', 'bonus-offer',
    'gift-cards', 'donation', 'leaderboard', 'locations', 'privacy', 'terms', 'code-of-conduct',
    'cookies', 'accessibility', 'licensing', 'waiver', 'time-mission-vs-escape-rooms', 'chicago',
    'blog', 'press', 'contact-thank-you',
];
const groups = [
    'bachelor-ette', 'birthdays', 'corporate', 'field-trips', 'holidays', 'private-events',
    'bus-tours', 'date-night', 'family-gatherings', 'team-building', 'youth-groups',
];

export const pageLabels = [...pages, 'venue', 'campaign', 'inquiry', 'thanks', 'rules'];

export function bookingPage(pathname) {
    const locale = pathname.startsWith('/es/') ? 'es' : 'en';
    const path = pathname.replace(/^\/es\//, '/').replace(/\/$/, '');
    const form = /^\/(groups\/inquire|group-form-thank-you)\/([a-z-]+)\/([a-z-]+)$/.exec(path);
    const venue = form ? form[2] : path.split('/')[1];
    if (!Object.hasOwn(checkouts, venue)) return null;
    if (form) {
        if (form[3] !== 'default' && !groups.includes(form[3])) return null;
        return { venue, locale, page: form[1] === 'groups/inquire' ? 'inquiry' : 'thanks' };
    }
    const page = pageLabel(path.slice(venue.length + 2), venue);
    return page ? { venue, locale, page } : null;
}

function pageLabel(slug, venue) {
    if (!slug) return 'venue';
    if (venue === 'houston' && slug === 'spinandscore/rules') return 'rules';
    if (pages.includes(slug)) return slug;
    if (slug.startsWith('groups/') && groups.includes(slug.slice(7))) return 'groups';
    if (/^press\/(releases|images|in-the-news|brand-guidelines)$/.test(slug)) return 'press';
    if (/^(blog|c)\/[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return slug.startsWith('blog/') ? 'blog' : 'campaign';
    return null;
}
