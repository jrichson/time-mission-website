// Website-wide switches stored in the CMS "site-settings" global
// (globals/SiteSettings.js). Kept import-free so any library can use it.
export const SITE_SETTINGS_SLUG = 'site-settings';

/** Whether local facts are shown on the website. Any failure reads as off. */
export async function localFactsShown(payload) {
  if (typeof payload?.findGlobal !== 'function') return false;
  try {
    const settings = await payload.findGlobal({ slug: SITE_SETTINGS_SLUG, depth: 0, overrideAccess: true });
    return settings?.showLocalFacts === true;
  } catch {
    return false;
  }
}
