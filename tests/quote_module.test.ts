import { describe, it, expect, beforeEach, afterEach } from '@jest/globals';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const { createQuoteModule, DEFAULT_DATABASE_PATH } = await import('../src/quote_module.js');

let tempDir: string;
const originalCwd = process.cwd();
const originalEnv = process.env.QUOTE_DATABASE_PATH;

describe('createQuoteModule', () => {
    beforeEach(() => {
        tempDir = mkdtempSync(path.join(tmpdir(), 'quote-module-'));
        delete process.env.QUOTE_DATABASE_PATH;
    });

    afterEach(() => {
        process.chdir(originalCwd);
        if (originalEnv === undefined) delete process.env.QUOTE_DATABASE_PATH;
        else process.env.QUOTE_DATABASE_PATH = originalEnv;
        rmSync(tempDir, { recursive: true, force: true });
    });

    it('wires a quote command to a SQLite-backed service at the given path', async () => {
        const databasePath = path.join(tempDir, 'quotes.db');
        const quotes = await createQuoteModule({ databasePath });

        await quotes.service.create({ text: 'stored', author: 'me', serverId: 'server-a' });
        const recent = await quotes.service.recent({ serverId: 'server-a' });
        await quotes.close();

        expect(quotes.command.data.name).toBe('quote');
        expect(recent.map((q) => q.text)).toEqual(['stored']);
        expect(existsSync(databasePath)).toBe(true);
    });

    it('uses QUOTE_DATABASE_PATH when no path is given', async () => {
        const databasePath = path.join(tempDir, 'from-env', 'quotes.db');
        process.env.QUOTE_DATABASE_PATH = databasePath;

        const quotes = await createQuoteModule();
        await quotes.close();

        expect(existsSync(databasePath)).toBe(true);
    });

    it('defaults to ./data/quotes.db relative to the working directory', async () => {
        process.chdir(tempDir);

        const quotes = await createQuoteModule();
        await quotes.close();

        expect(DEFAULT_DATABASE_PATH).toBe('./data/quotes.db');
        expect(existsSync(path.join(tempDir, 'data', 'quotes.db'))).toBe(true);
    });

    it('close is safe to call repeatedly', async () => {
        const quotes = await createQuoteModule({ databasePath: path.join(tempDir, 'quotes.db') });
        await quotes.close();
        await expect(quotes.close()).resolves.toBeUndefined();
    });
});
