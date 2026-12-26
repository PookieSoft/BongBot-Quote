import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { openSqliteDatabase } from '../../src/providers/open_sqlite_database.js';
import { QuoteStorageError } from '../../src/providers/quote_errors.js';

let tempDir: string;

describe('openSqliteDatabase', () => {
    beforeEach(() => {
        tempDir = mkdtempSync(path.join(tmpdir(), 'quote-open-'));
    });

    afterEach(() => {
        rmSync(tempDir, { recursive: true, force: true });
    });

    it('opens a working database, creating missing parent directories', async () => {
        const dbPath = path.join(tempDir, 'nested', 'data', 'quotes.db');

        const db = await openSqliteDatabase(dbPath);
        db.exec('CREATE TABLE t (x INTEGER)');
        db.prepare('INSERT INTO t (x) VALUES (?)').run(7);
        const row = db.prepare('SELECT x FROM t').get() as { x: number };
        db.close();

        expect(row.x).toBe(7);
        expect(existsSync(dbPath)).toBe(true);
    });

    it('waits up to 5 seconds for a database that another program has locked', async () => {
        const db = await openSqliteDatabase(path.join(tempDir, 'quotes.db'));

        const pragma = db.prepare('PRAGMA busy_timeout').get();
        db.close();

        expect(pragma).toEqual({ timeout: 5000 });
    });

    it('raises an actionable storage error naming the path when the database cannot be opened', async () => {
        const blocker = path.join(tempDir, 'not-a-directory');
        writeFileSync(blocker, '');
        const dbPath = path.join(blocker, 'quotes.db');

        const error = await openSqliteDatabase(dbPath).catch((e) => e);

        expect(error).toBeInstanceOf(QuoteStorageError);
        expect(error.message).toContain(dbPath);
        expect(error.cause).toBeDefined();
    });
});
