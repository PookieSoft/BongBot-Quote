import esbuild from 'esbuild';
import { cpSync, existsSync, mkdirSync } from 'fs';

/**
 * Library build for composite bots (npm run build:lib). The standalone bot is built with `bun build` instead.
 * bongbot-core is bundled; discord.js is a peer dependency and the SQLite drivers are runtime built-ins
 * (better-sqlite3 is only reached through bongbot-core's Node logger).
 */
const LIB_BUILD_OPTIONS = {
    entryPoints: ['src/index.ts'],
    bundle: true,
    platform: 'node',
    target: 'esnext',
    format: 'esm',
    outdir: 'dist',
    external: ['node:*', 'bun:sqlite', 'discord.js', 'better-sqlite3'],
    minify: false,
    sourcemap: true,
    keepNames: true,
    // bundled CommonJS (source-map-support, via bongbot-core) calls require(), which native ES modules lack under Node
    banner: { js: 'import { createRequire } from "module"; const require = createRequire(import.meta.url);' },
};
const CORE_RESPONSES_DIR = 'node_modules/@pookiesoft/bongbot-core/dist/responses';
const DEST_RESPONSES_DIR = 'dist/responses';

await esbuild.build(LIB_BUILD_OPTIONS);
copyCoreResponses();
console.log('Build complete!');

/** bundled bongbot-core reads its response files from dist/responses at runtime */
function copyCoreResponses() {
    if (!existsSync(CORE_RESPONSES_DIR)) {
        console.warn('⚠ bongbot-core responses not found, skipping copy');
        return;
    }
    try {
        mkdirSync(DEST_RESPONSES_DIR, { recursive: true });
        cpSync(CORE_RESPONSES_DIR, DEST_RESPONSES_DIR, { recursive: true });
        console.log('✓ Copied core response files');
    } catch (error) {
        throw new Error(`Error copying core responses: ${error.message}`);
    }
}
