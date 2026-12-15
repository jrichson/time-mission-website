import { defineConfig } from 'vitest/config';

// The CMS's own unit tests. Vitest is installed with the site (the repository root), not in
// cms/node_modules, so `npm test` here needs both `npm ci` and `npm ci --prefix cms`.
export default defineConfig({
  test: {
    include: ['tests/**/*.test.mjs', 'tests/**/*.test.ts'],
  },
});
