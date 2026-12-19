import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const mockBunDatabase = vi.fn();
vi.doMock('bun:sqlite', () => ({ Database: mockBunDatabase }));

const { openSqliteDatabase } = await import('../../src/providers/open_sqlite_database.js');
const { QuoteStorageError } = await import('../../src/providers/quote_errors.js');

let tempDir: string;

describe('openSqliteDatabase', () => {
    beforeEach(() => {
        tempDir = mkdtempSync(path.join(tmpdir(), 'quote-open-'));
        mockBunDatabase.mockReset();
    });

    afterEach(() => {
        rmSync(tempDir, { recursive: true, force: true });
    });

    it('opens a node:sqlite database outside Bun, creating missing parent directories', async () => {
        const dbPath = path.join(tempDir, 'nested', 'data', 'quotes.db');

        const db = await openSqliteDatabase(dbPath, 'node');
        db.exec('CREATE TABLE t (x INTEGER)');
        db.prepare('INSERT INTO t (x) VALUES (?)').run(7);
        const row = db.prepare('SELECT x FROM t').get() as { x: number };
        db.close();

        expect(row.x).toBe(7);
        expect(existsSync(dbPath)).toBe(true);
    });

    it('opens a bun:sqlite database when running under Bun', async () => {
        const fakeDb = { exec: vi.fn(), prepare: vi.fn(), close: vi.fn() };
        mockBunDatabase.mockImplementation(function () {
            return fakeDb;
        });
        const dbPath = path.join(tempDir, 'quotes.db');

        const db = await openSqliteDatabase(dbPath, 'bun');

        expect(mockBunDatabase).toHaveBeenCalledWith(dbPath, { create: true, strict: true });
        expect(db).toBe(fakeDb);
    });

    it('detects the host runtime when none is supplied', async () => {
        mockBunDatabase.mockImplementation(function () {
            return { close: vi.fn() };
        });

        const db = await openSqliteDatabase(path.join(tempDir, 'quotes.db'));
        db.close();

        // the suite may run under Node or under Bun (e.g. bun's node fallback in CI)
        expect(mockBunDatabase).toHaveBeenCalledTimes(process.versions.bun ? 1 : 0);
    });

    it('detects Bun from the process versions', async () => {
        mockBunDatabase.mockImplementation(function () {
            return {};
        });
        Object.defineProperty(process.versions, 'bun', { value: '1.0.0', configurable: true });
        try {
            await openSqliteDatabase(path.join(tempDir, 'quotes.db'));
        } finally {
            delete (process.versions as any).bun;
        }

        expect(mockBunDatabase).toHaveBeenCalled();
    });

    it('raises an actionable storage error naming the path when the database cannot be opened', async () => {
        const blocker = path.join(tempDir, 'not-a-directory');
        writeFileSync(blocker, '');
        const dbPath = path.join(blocker, 'quotes.db');

        const error = await openSqliteDatabase(dbPath, 'node').catch((e) => e);

        expect(error).toBeInstanceOf(QuoteStorageError);
        expect(error.message).toContain(dbPath);
        expect(error.cause).toBeDefined();
    });
});
