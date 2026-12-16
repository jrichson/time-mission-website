const fs = require('node:fs');
const path = require('node:path');
const { loadRouteRegistry, compileRouteContract, verifySitemapXml } = require('./lib/route-artifacts');
const { runCheck } = require('./lib/validation-core');
const {
    isInternalLocation,
    routeServesProfile,
    localizedPath,
} = require('../config/site-profiles.mjs');
const check = require('./lib/check-context.cjs');

const { root } = check;
const registry = loadRouteRegistry(root);
const contract = compileRouteContract(registry);
const profile = check.profile();

function isNoindex(canonicalPath) {
    return check.robotsForPath(canonicalPath).startsWith('noindex');
}

contract.baseUrl = profile.origin;
contract.rootHome = `${profile.origin}/`;
contract.registry = { ...registry, baseUrl: profile.origin };
contract.locales = profile.locales;
contract.defaultLocale = profile.defaultLocale;
contract.sitemapUrls = [];
for (const route of registry.routes || []) {
    const location = check.locationForPath(route.canonicalPath);
    const shouldInclude = location
        ? isInternalLocation(location, profile)
        : route.sitemap === true;
    if (!shouldInclude || !routeServesProfile(route, profile) || isNoindex(route.canonicalPath)) continue;
    for (const locale of profile.locales) {
        contract.sitemapUrls.push(
            `${profile.origin}${localizedPath(route.canonicalPath, locale, profile)}`,
        );
    }
}
contract.sitemapUrls = [...new Set(contract.sitemapUrls)];
contract.sitemapUrlSet = new Set(contract.sitemapUrls);

const distPath = path.join(root, 'dist', 'sitemap.xml');
if (!fs.existsSync(distPath)) {
    console.error('Sitemap output check failed:');
    console.error(`- Missing ${path.relative(root, distPath)} — run npm run build:astro first`);
    process.exit(1);
}

const xml = fs.readFileSync(distPath, 'utf8');
runCheck({
    title: 'Sitemap output check',
    run(errors) {
        errors.push(...verifySitemapXml(xml, contract, {
            requireXmlHeader: true,
            requireXmlns: true,
            requireBaseUrl: true,
        }).errors);
    },
    onSuccess() {
        return `Sitemap output check passed for ${contract.sitemapUrls.length} URLs.`;
    },
});
