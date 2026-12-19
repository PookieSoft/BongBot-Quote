import { describe, it, expect, afterAll } from 'vitest';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const TEMP_DIR = mkdtempSync(path.join(tmpdir(), 'quote-index-'));
const DATABASE_PATH = path.join(TEMP_DIR, 'quotes.db');
const ORIGINAL_ENV = process.env.QUOTE_DATABASE_PATH;
process.env.QUOTE_DATABASE_PATH = DATABASE_PATH;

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
        if (ORIGINAL_ENV === undefined) delete process.env.QUOTE_DATABASE_PATH;
        else process.env.QUOTE_DATABASE_PATH = ORIGINAL_ENV;
        rmSync(TEMP_DIR, { recursive: true, force: true });
    });

    it('exports a ready-to-register quotedb command for composite bots', () => {
        const { quotedb } = indexModule as any;
        expect(quotedb.data.name).toBe('quote');
        expect(typeof quotedb.execute).toBe('function');
        expect(typeof quotedb.executeReply).toBe('function');
    });

    it('does not open the quote database at import time', () => {
        expect(existsSync(DATABASE_PATH)).toBe(false);
    });
});
