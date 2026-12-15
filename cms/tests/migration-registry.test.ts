import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import { migrations } from '../migrations/index';

const migrationsDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../migrations');

// Never registered, so it has never run. Registering it now would run it on the next CMS deploy
// and overwrite Orland Park's current weekday hours, so it stays out until someone decides.
const UNREGISTERED = new Set(['20260624_144500_orland_park_weekday_hours']);

// Every other file in cms/migrations except index.ts is a migration named after its file.
const migrationFiles = fs
  .readdirSync(migrationsDir)
  .filter((name) => name.endsWith('.ts') && name !== 'index.ts')
  .map((name) => name.replace(/\.ts$/, ''))
  .filter((name) => !UNREGISTERED.has(name))
  .sort();

describe('CMS migration registry', () => {
  it('finds the migration files', () => {
    expect(migrationFiles.length).toBeGreaterThan(100);
    for (const name of migrationFiles) expect(name).toMatch(/^\d{8}_\d{6}_[a-z0-9_]+$/);
    for (const name of UNREGISTERED) {
      expect(fs.existsSync(path.join(migrationsDir, `${name}.ts`)), name).toBe(true);
      expect(migrations.map((migration) => migration.name)).not.toContain(name);
    }
  });

  it('registers every migration file exactly once, under its file name', () => {
    const names = migrations.map((migration) => migration.name);
    expect(new Set(names).size).toBe(names.length);
    expect([...names].sort()).toEqual(migrationFiles);
  });

  it('registers an up and a down function for every migration', () => {
    for (const migration of migrations) {
      expect(migration.up, `${migration.name} up`).toBeTypeOf('function');
      expect(migration.down, `${migration.name} down`).toBeTypeOf('function');
    }
  });

  it('points each entry at the up and down exported by the file of the same name', () => {
    const modules = import.meta.glob<{ up?: unknown; down?: unknown }>('../migrations/2*.ts', { eager: true });
    for (const migration of migrations) {
      const module = modules[`../migrations/${migration.name}.ts`];
      expect(module, migration.name).toBeDefined();
      expect(migration.up, `${migration.name} up`).toBe(module.up);
      expect(migration.down, `${migration.name} down`).toBe(module.down);
    }
  });
});
