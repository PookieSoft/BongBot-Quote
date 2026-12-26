import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = fileURLToPath(new URL('..', import.meta.url));
const BUNDLE_URL = new URL('../dist/index.js', import.meta.url).href;
const BUILD_TIMEOUT_MS = 60_000;
const IMPORT_SCRIPT = `const bundle = await import(${JSON.stringify(BUNDLE_URL)}); console.log(typeof bundle.quotedb);`;

// the bug only shows in runtimes without a global require (Node), so check every runtime installed here
const RUNTIMES = ['node', 'bun'].filter(isInstalled);
const TEMP_DIR = mkdtempSync(path.join(tmpdir(), 'quote-bundle-'));
const IMPORT_SCRIPT_PATH = path.join(TEMP_DIR, 'import_bundle.mjs');

describe('esbuild.config.mjs (library bundle)', () => {
    beforeAll(() => {
        execFileSync(process.execPath, ['esbuild.config.mjs'], { cwd: REPO_ROOT, stdio: 'pipe' });
        writeFileSync(IMPORT_SCRIPT_PATH, IMPORT_SCRIPT);
    }, BUILD_TIMEOUT_MS);

    afterAll(() => {
        rmSync(TEMP_DIR, { recursive: true, force: true });
    });

    it.each(RUNTIMES)('builds dist/index.js that imports under %s', (runtime) => {
        const result = spawnSync(runtime, [IMPORT_SCRIPT_PATH], {
            cwd: REPO_ROOT,
            encoding: 'utf8',
        });

        expect(result.stderr).not.toContain('Dynamic require');
        expect(result.status).toBe(0);
        expect(result.stdout.trim()).toBe('object');
    });

    it('builds dist/index.js without importing better-sqlite3', () => {
        const bundle = readFileSync(fileURLToPath(BUNDLE_URL), 'utf8');

        expect(bundle).not.toContain('better-sqlite3');
    });

    it('builds dist/index.js without bun:sqlite, so host bots need not mark it as external', () => {
        const bundle = readFileSync(fileURLToPath(BUNDLE_URL), 'utf8');

        expect(bundle).not.toContain('bun:sqlite');
    });
});

function isInstalled(runtime: string): boolean {
    return spawnSync(runtime, ['--version']).status === 0;
}
