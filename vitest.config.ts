import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
    resolve: {
        // bun:sqlite only exists under Bun; under Node give tests a resolvable stand-in they can mock
        alias: process.versions.bun
            ? {}
            : { 'bun:sqlite': fileURLToPath(new URL('./tests/mocks/bun_sqlite.ts', import.meta.url)) },
    },
    test: {
        environment: 'node',
        // keep Jest's behaviour: call history persists until a test clears it explicitly
        clearMocks: false,
        include: ['tests/**/*.test.ts'],
        setupFiles: ['./tests/setup.ts'],
        // shared CI reads test-results/junit.xml (Codecov test results)
        reporters: ['default', 'junit', 'json'],
        outputFile: {
            junit: './test-results/junit.xml',
            json: './report.json',
        },
        coverage: {
            enabled: true,
            provider: 'v8',
            include: ['src/**/*.{js,ts}'],
            exclude: ['src/types/**'],
            // shared CI reads coverage/coverage-summary.json (PR comment) and coverage/lcov.info (Codecov)
            reporter: ['text', 'text-summary', 'json', 'json-summary', 'lcov'],
            reportsDirectory: './coverage',
        },
    },
});
