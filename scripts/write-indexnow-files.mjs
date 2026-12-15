#!/usr/bin/env node
/** Writes the IndexNow key file and page manifest into dist. See scripts/lib/indexnow.mjs. */
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { INDEXNOW_KEY } from '../config/deployment-targets.mjs';
import { resolveSiteProfile } from '../config/site-profiles.mjs';
import { writeIndexNowFiles } from './lib/indexnow.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { origin } = resolveSiteProfile(process.env);

try {
  const manifest = writeIndexNowFiles(path.join(root, 'dist'), origin, INDEXNOW_KEY);
  console.log(`IndexNow: fingerprinted ${Object.keys(manifest.urls).length} sitemap pages for ${origin}.`);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}
