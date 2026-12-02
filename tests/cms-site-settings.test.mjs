import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { SiteSettings } from '../cms/globals/SiteSettings.js';
import { notifyReviewDecision } from '../cms/lib/cms-notify.js';
import { localFactsShown } from '../cms/lib/site-settings.js';
import { localFactTranslationStatus } from '../scripts/check-local-fact-translations.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

const user = (id, role) => ({ id, role, collection: 'users', email: `${role}@example.com` });
// isOwner falls back to the first-created user when CMS_OWNER_EMAIL is unset.
const reqFor = (who, firstId = 1) => ({
  user: who,
  payload: { find: async () => ({ docs: [{ id: firstId }] }) },
});

describe('site settings: Show local facts on the website', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('is off by default and readable by anyone, including the public build', () => {
    const field = SiteSettings.fields.find((entry) => entry.name === 'showLocalFacts');
    expect(field.defaultValue).toBe(false);
    expect(SiteSettings.access.read()).toBe(true);
  });

  it('only admins and the owner can change it', async () => {
    const update = SiteSettings.access.update;
    expect(await update({ req: reqFor(user(1, 'editor')) })).toBe(true); // the owner, whatever the role
    expect(await update({ req: reqFor(user(2, 'admin')) })).toBe(true);
    expect(await update({ req: reqFor(user(3, 'editor')) })).toBe(false);
    expect(await update({ req: reqFor({ ...user(4, 'venue_manager'), venues: ['manassas'] }) })).toBe(false);
    expect(await update({ req: reqFor(null) })).toBe(false);
  });

  it('reads as off when the CMS cannot answer', async () => {
    expect(await localFactsShown({ findGlobal: async () => ({ showLocalFacts: true }) })).toBe(true);
    expect(await localFactsShown({ findGlobal: async () => ({ showLocalFacts: false }) })).toBe(false);
    expect(await localFactsShown({ findGlobal: async () => { throw new Error('down'); } })).toBe(false);
    expect(await localFactsShown({})).toBe(false);
  });

  it('release translation check: hidden facts never block, shown facts do', async () => {
    const facts = { docs: [{ locationSlug: 'antwerp', parking: { text: 'Parking in the garage.' }, published: true }] };
    const stub = (settings) =>
      vi.stubGlobal('fetch', vi.fn(async (url) => (String(url).includes('/api/globals/') ? settings() : Response.json(facts))));

    stub(() => Response.json({ showLocalFacts: false }));
    let status = await localFactTranslationStatus('https://cms.example');
    expect(status).toMatchObject({ shown: false });
    expect(status.missing).toHaveLength(3);

    stub(() => new Response(null, { status: 404 }));
    expect((await localFactTranslationStatus('https://cms.example')).shown).toBe(false);

    stub(() => Response.json({ showLocalFacts: true }));
    status = await localFactTranslationStatus('https://cms.example');
    expect(status.shown).toBe(true);
    expect(status.missing).toHaveLength(3);

    const release = read('scripts/release.mjs');
    expect(release).toMatch(/if \(!shown\) \{[\s\S]*?Local facts are hidden; \$\{missing\.length\} translation\(s\) will be needed before turning them on[\s\S]*?return;/);
  });

  it('approving hidden local facts sends no "live" notice and says they are hidden', async () => {
    const created = [];
    const sent = [];
    const payload = (shown) => ({
      config: { serverURL: 'https://cms.example' },
      create: async (args) => created.push(args),
      findByID: async () => ({ ...user(7, 'venue_manager'), venues: ['manassas'] }),
      findGlobal: async () => ({ showLocalFacts: shown }),
      sendEmail: async (message) => sent.push(message),
    });
    const doc = { id: 3, lastEditedBy: 7, locationSlug: 'manassas', published: true };

    await notifyReviewDecision(payload(false), { collection: 'local-facts', decision: 'approved', doc, goesLive: true });
    expect(created).toHaveLength(0);
    expect(sent[0].text).toContain('Local facts are hidden on the website');

    await notifyReviewDecision(payload(true), { collection: 'local-facts', decision: 'approved', doc, goesLive: true });
    expect(created).toHaveLength(1);
    expect(sent[1].text).toContain('goes on the website at the next deploy');
  });

  it('is registered, migrated and reachable from /admin', () => {
    expect(read('cms/payload.config.ts')).toContain('globals: [SiteSettings as GlobalConfig]');
    expect(read('cms/migrations/index.ts')).toContain("name: '20261206_090000_site_settings'");
    expect(read('cms/proxy.ts')).toContain("segments[1] === 'globals' && segments[2] === 'site-settings'");
    const migration = read('cms/migrations/20261206_090000_site_settings.ts');
    expect(migration).toContain('show_local_facts boolean DEFAULT false');
    expect(migration).toContain('WHERE NOT EXISTS (SELECT 1 FROM public.site_settings)');
  });
});
