import { describe, it, expect, beforeEach, afterEach } from '@jest/globals';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { SqliteQuoteProvider } from '../../src/providers/sqlite_quote_provider.js';
import { QuoteStorageError } from '../../src/providers/quote_errors.js';
import type { SqliteDatabase } from '../../src/providers/sqlite_database.js';

const BASE_TIME = Date.parse('2026-01-01T00:00:00.000Z');

let tempDir: string;
let dbPath: string;

const openDb = () => new DatabaseSync(dbPath) as unknown as SqliteDatabase;

/** clock that advances one second per call, so creation order is deterministic */
const steppingClock = (start = BASE_TIME) => {
    let tick = 0;
    return () => new Date(start + tick++ * 1000);
};

const createProvider = (options: { now?: () => Date } = {}) =>
    new SqliteQuoteProvider(openDb(), { now: options.now ?? steppingClock() });

const baseInput = (overrides: Partial<Record<string, any>> = {}) => ({
    text: 'a quote',
    author: 'an author',
    serverId: 'server-a',
    ...overrides,
});

describe('SqliteQuoteProvider', () => {
    beforeEach(() => {
        tempDir = mkdtempSync(path.join(tmpdir(), 'quote-provider-'));
        dbPath = path.join(tempDir, 'quotes.db');
    });

    afterEach(() => {
        rmSync(tempDir, { recursive: true, force: true });
    });

    describe('schema', () => {
        it('initialises the quotes table and records the schema version', async () => {
            const provider = createProvider();
            await provider.close();

            const db = new DatabaseSync(dbPath);
            const table = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'quotes'").get();
            const version = db.prepare('PRAGMA user_version').get() as { user_version: number };
            const indexes = db
                .prepare("SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = 'quotes'")
                .all()
                .map((row: any) => row.name);
            db.close();

            expect(table).toBeDefined();
            expect(version.user_version).toBe(1);
            expect(indexes).toEqual(expect.arrayContaining(['idx_quotes_created_at', 'idx_quotes_server_created_at']));
        });

        it('reopens an existing database without re-running migrations or losing data', async () => {
            const first = createProvider();
            await first.create(baseInput({ text: 'persisted' }));
            await first.close();

            const second = createProvider();
            const quotes = await second.recent({ limit: 10 });
            await second.close();

            expect(quotes.map((q) => q.text)).toEqual(['persisted']);
        });

        it('rejects a database whose schema is newer than this build supports', async () => {
            const db = new DatabaseSync(dbPath);
            db.exec('PRAGMA user_version = 99');
            db.close();

            expect(() => createProvider()).toThrow(QuoteStorageError);
        });

        it('rolls back and reports a storage error when a migration fails', () => {
            const db = new DatabaseSync(dbPath);
            db.exec('CREATE TABLE quotes (unrelated TEXT)');
            db.close();

            expect(() => createProvider()).toThrow(QuoteStorageError);

            const check = new DatabaseSync(dbPath);
            const version = check.prepare('PRAGMA user_version').get() as { user_version: number };
            check.close();
            expect(version.user_version).toBe(0);
        });
    });

    describe('create', () => {
        it('returns the stored quote with a generated id, UTC timestamp and normalised metadata', async () => {
            const provider = new SqliteQuoteProvider(openDb(), {
                now: () => new Date(BASE_TIME),
                generateId: () => 'fixed-id',
            });

            const quote = await provider.create({ text: 'hello', author: 'Alice', serverId: null });
            await provider.close();

            expect(quote).toEqual({
                id: 'fixed-id',
                text: 'hello',
                author: 'Alice',
                createdAt: '2026-01-01T00:00:00.000Z',
                serverId: null,
                channelId: null,
                sourceMessageId: null,
                authorUserId: null,
                submittedByUserId: null,
            });
        });

        it('persists all supplied attribution metadata', async () => {
            const provider = createProvider();
            const input = {
                text: 'hello',
                author: 'Alice',
                serverId: 'server-a',
                channelId: 'channel-1',
                sourceMessageId: 'message-1',
                authorUserId: 'user-1',
                submittedByUserId: 'user-2',
            };

            const created = await provider.create(input);
            const [stored] = await provider.recent({ limit: 1 });
            await provider.close();

            expect(stored).toEqual(created);
            expect(stored).toMatchObject(input);
        });

        it('stamps quotes with the current time by default', async () => {
            const provider = new SqliteQuoteProvider(openDb());
            const before = Date.now();
            const quote = await provider.create(baseInput());
            await provider.close();

            expect(Date.parse(quote.createdAt)).toBeGreaterThanOrEqual(before);
            expect(quote.createdAt).toMatch(/Z$/);
        });

        it('generates unique ids by default', async () => {
            const provider = createProvider();
            const a = await provider.create(baseInput());
            const b = await provider.create(baseInput());
            await provider.close();

            expect(a.id).toEqual(expect.any(String));
            expect(a.id).not.toBe(b.id);
        });
    });

    describe('recent', () => {
        it('returns an empty array when there are no quotes', async () => {
            const provider = createProvider();
            expect(await provider.recent({ limit: 5 })).toEqual([]);
            await provider.close();
        });

        it('returns the newest quotes first, limited to the requested amount', async () => {
            const provider = createProvider();
            for (const text of ['one', 'two', 'three']) {
                await provider.create(baseInput({ text }));
            }

            const quotes = await provider.recent({ limit: 2 });
            await provider.close();

            expect(quotes.map((q) => q.text)).toEqual(['three', 'two']);
        });

        it('returns all available quotes when the limit exceeds the collection', async () => {
            const provider = createProvider();
            await provider.create(baseInput({ text: 'only' }));

            const quotes = await provider.recent({ limit: 10 });
            await provider.close();

            expect(quotes).toHaveLength(1);
        });

        it('breaks timestamp ties by insertion order, newest first', async () => {
            const provider = createProvider({ now: () => new Date(BASE_TIME) });
            for (const text of ['first', 'second', 'third']) {
                await provider.create(baseInput({ text }));
            }

            const quotes = await provider.recent({ limit: 3 });
            await provider.close();

            expect(quotes.map((q) => q.text)).toEqual(['third', 'second', 'first']);
        });

        it('filters by server before limiting', async () => {
            const provider = createProvider();
            await provider.create(baseInput({ text: 'a-old', serverId: 'server-a' }));
            await provider.create(baseInput({ text: 'b-1', serverId: 'server-b' }));
            await provider.create(baseInput({ text: 'b-2', serverId: 'server-b' }));
            await provider.create(baseInput({ text: 'global', serverId: null }));

            const quotes = await provider.recent({ limit: 1, serverId: 'server-a' });
            await provider.close();

            expect(quotes.map((q) => q.text)).toEqual(['a-old']);
        });

        it('includes quotes from every server, and unattributed quotes, when no server is given', async () => {
            const provider = createProvider();
            await provider.create(baseInput({ text: 'a', serverId: 'server-a' }));
            await provider.create(baseInput({ text: 'b', serverId: 'server-b' }));
            await provider.create(baseInput({ text: 'none', serverId: null }));

            const quotes = await provider.recent({ limit: 10 });
            await provider.close();

            expect(quotes.map((q) => q.text)).toEqual(['none', 'b', 'a']);
        });
    });

    describe('random', () => {
        it('returns an empty array when there are no quotes', async () => {
            const provider = createProvider();
            expect(await provider.random({ limit: 5 })).toEqual([]);
            await provider.close();
        });

        it('returns up to the limit with no duplicates', async () => {
            const provider = createProvider();
            for (let i = 0; i < 6; i++) {
                await provider.create(baseInput({ text: `quote ${i}` }));
            }

            const quotes = await provider.random({ limit: 4 });
            await provider.close();

            expect(quotes).toHaveLength(4);
            expect(new Set(quotes.map((q) => q.id)).size).toBe(4);
        });

        it('returns every quote once when the limit exceeds the collection', async () => {
            const provider = createProvider();
            await provider.create(baseInput({ text: 'x' }));
            await provider.create(baseInput({ text: 'y' }));

            const quotes = await provider.random({ limit: 10 });
            await provider.close();

            expect(quotes.map((q) => q.text).sort()).toEqual(['x', 'y']);
        });

        it('only returns quotes from the requested server', async () => {
            const provider = createProvider();
            await provider.create(baseInput({ text: 'a', serverId: 'server-a' }));
            for (let i = 0; i < 5; i++) {
                await provider.create(baseInput({ text: `b${i}`, serverId: 'server-b' }));
            }
            await provider.create(baseInput({ text: 'none', serverId: null }));

            const quotes = await provider.random({ limit: 10, serverId: 'server-a' });
            await provider.close();

            expect(quotes.map((q) => q.text)).toEqual(['a']);
        });
    });

    describe('lifecycle and errors', () => {
        it('close is safe to call repeatedly', async () => {
            const provider = createProvider();
            await provider.close();
            await expect(provider.close()).resolves.toBeUndefined();
        });

        it('rejects operations after close with a storage error', async () => {
            const provider = createProvider();
            await provider.close();

            await expect(provider.create(baseInput())).rejects.toThrow(QuoteStorageError);
            await expect(provider.recent({ limit: 1 })).rejects.toThrow(QuoteStorageError);
            await expect(provider.random({ limit: 1 })).rejects.toThrow(QuoteStorageError);
        });

        it('translates driver failures into storage errors that keep the cause', async () => {
            const cause = new Error('disk I/O error');
            const db = openDb();
            const provider = new SqliteQuoteProvider(db);
            const originalPrepare = db.prepare.bind(db);
            db.prepare = () => {
                throw cause;
            };

            const error = await provider.recent({ limit: 1 }).catch((e) => e);
            db.prepare = originalPrepare;
            await provider.close();

            expect(error).toBeInstanceOf(QuoteStorageError);
            expect(error.message).toBe('Quote storage is unavailable.');
            expect(error.cause).toBe(cause);
        });
    });
});
