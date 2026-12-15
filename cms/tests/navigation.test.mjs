import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

function read(rel) {
  return fs.readFileSync(path.join(root, rel), 'utf8');
}

describe('CMS navigation', () => {
  it('keeps Mission Control reachable from custom workflow pages and Payload chrome', () => {
    expect(read('components/TimeMissionLogo.tsx')).toContain('href="/" aria-label="CMS home"');
    expect(read('app/page.tsx')).toContain('<CmsTopbar current="home"');
    expect(read('app/page.tsx')).toContain('What do you need to update?');
    expect(read('app/page.tsx')).toContain('Edit the website');
    expect(read('app/page.tsx')).toContain('How changes go live');
    expect(read('components/LandingWizardDashboard.tsx')).toContain('Back to CMS home');
    expect(read('components/LandingWizardDashboard.tsx')).toContain('Use this bridge only for landing-page work.');
    expect(read('components/LandingWizardDashboard.tsx')).not.toContain('Payload shortcuts');
    expect(read('app/deploy/page.tsx')).toContain("<CmsTopbar crumbs={[{ label: 'Deploy' }]}");
    expect(read('components/CmsChrome.tsx')).toContain('aria-label="Breadcrumb"');
    expect(read('app/deploy/page.tsx')).toContain('Deploy request sent');
    expect(read('app/deploy/page.tsx')).toContain('Open public site');
    expect(read('app/landings/new/page.tsx')).toContain("<CmsTopbar crumbs={[{ href: '/landings', label: 'Landing pages' }");
    expect(read('app/preview/landings/[id]/page.tsx')).toContain('CMS home');
    expect(read('app/preview/landings/[id]/page.tsx')).toContain('Open live page');
    expect(read('app/preview/landings/[id]/page.tsx')).toContain('Draft saved');
  });

  it('keeps the raw Payload dashboard out of the primary CMS workflow', () => {
    const missionControl = read('app/page.tsx');
    const workflowPages = [
      missionControl,
      read('app/deploy/page.tsx'),
      read('app/landings/new/page.tsx'),
    ];
    const proxy = read('proxy.ts');

    expect(workflowPages.join('\n')).not.toContain('href="/admin"');
    expect(missionControl).not.toContain('Payload Admin Tools');
    expect(missionControl).not.toContain('raw Payload dashboard');
    expect(missionControl).not.toContain('drop into Payload');
    expect(missionControl).toContain('Less common work');
    expect(missionControl).toContain('/locations/bulk');
    expect(proxy).toContain('export function proxy');
    expect(proxy).toContain("matcher: ['/admin/:path*']");
    expect(proxy).toContain("collection === 'blog-posts'");
    expect(proxy).toContain("destination = '/announcements'");
  });
});
