import { describe, expect, it } from 'vitest';
import { allLocations } from '../src/data/locations';
import { heroTaglineHtml } from '../src/lib/location-page-shell';

const bySlug = (slug: string) => {
    const loc = allLocations.find((l) => l.slug === slug);
    if (!loc) throw new Error(`missing ${slug}`);
    return loc;
};

describe('venue hero tagline', () => {
    it('shows Dallas its own line instead of the missions and team-size line', () => {
        const html = heroTaglineHtml(bySlug('dallas'));
        expect(html).toContain('hero-subtext-row--tagline');
        expect(html).toContain("Dallas's Biggest Adventure Arcade");
        expect(html).not.toContain('Teams of');
    });

    it('keeps the missions and team-size line for venues without a tagline', () => {
        const html = heroTaglineHtml(bySlug('houston'));
        expect(html).toContain('25+ Missions');
        expect(html).toContain('Teams of 2-5');
        expect(html).not.toContain('hero-subtext-row--tagline');
    });
});
