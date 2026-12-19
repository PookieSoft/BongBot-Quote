import { describe, it, expect, afterAll } from '@jest/globals';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const tempDir = mkdtempSync(path.join(tmpdir(), 'quote-index-'));
const databasePath = path.join(tempDir, 'quotes.db');
const originalEnv = process.env.QUOTE_DATABASE_PATH;
process.env.QUOTE_DATABASE_PATH = databasePath;

const indexModule = await import('../src/index.js');

describe('index.ts (composite-bot entry point)', () => {
    it.each([
        'createQuoteModule',
        'createQuoteCommand',
        'QuoteService',
        'SqliteQuoteProvider',
        'openSqliteDatabase',
        'QuoteStorageError',
        'QuoteValidationError',
    ])('exports %s', (name) => {
        expect(typeof (indexModule as any)[name]).toBe('function');
    });

    afterAll(() => {
        if (originalEnv === undefined) delete process.env.QUOTE_DATABASE_PATH;
        else process.env.QUOTE_DATABASE_PATH = originalEnv;
        rmSync(tempDir, { recursive: true, force: true });
    });

    it('exports a ready-to-register quotedb command for composite bots', () => {
        const { quotedb } = indexModule as any;
        expect(quotedb.data.name).toBe('quote');
        expect(typeof quotedb.execute).toBe('function');
        expect(typeof quotedb.executeReply).toBe('function');
    });

    it('does not open the quote database at import time', () => {
        expect(existsSync(databasePath)).toBe(false);
    });
});
