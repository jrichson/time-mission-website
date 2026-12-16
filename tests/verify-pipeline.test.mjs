import { describe, expect, it } from 'vitest';
import verifyPipeline from '../scripts/lib/verify-pipeline.cjs';

const { CHECK_GROUPS, VERIFY_STEPS, VERIFY_SUCCESS_MESSAGE, formatNpmStep, resolveNpmStep } = verifyPipeline;

describe('Verification pipeline', () => {
  it('owns the Pages readiness order', () => {
    expect(VERIFY_STEPS[0][0]).toBe('check');
    expect(VERIFY_STEPS[1][0]).toBe('build:astro');
    expect(VERIFY_STEPS.at(-2)[0]).toBe('test:smoke');
    expect(VERIFY_STEPS.at(-1)[0]).toBe('test:providers');
    expect(formatNpmStep(VERIFY_STEPS[0])).toBe('npm run check');
    expect(resolveNpmStep(VERIFY_STEPS[0], 'win32')).toEqual({
      command: 'npm.cmd',
      args: ['run', 'check'],
    });
    expect(VERIFY_SUCCESS_MESSAGE).toBe('verify-site-output.mjs: all steps passed.');
  });

  it('runs the dist checks as one step between the build and the browser tests', () => {
    expect(VERIFY_STEPS.map(([name]) => name)).toEqual([
      'check',
      'build:astro',
      'check:dist',
      'test:smoke',
      'test:providers',
    ]);
  });

  it('lists each check once per group, with compile:routes as the source setup step', () => {
    expect(CHECK_GROUPS.source.setup).toEqual([['compile:routes', []]]);
    expect(CHECK_GROUPS.dist.setup).toEqual([]);
    for (const group of Object.values(CHECK_GROUPS)) {
      const names = group.checks.map(([name]) => name);
      expect(new Set(names).size).toBe(names.length);
    }
    expect(CHECK_GROUPS.dist.checks).toContainEqual(['check:routes', ['--dist']]);
  });
});
