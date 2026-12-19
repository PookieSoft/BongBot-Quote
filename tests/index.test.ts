import { describe, it, expect } from '@jest/globals';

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

    it('no longer exports a pre-built quotedb command', () => {
        expect((indexModule as any).quotedb).toBeUndefined();
    });
});
