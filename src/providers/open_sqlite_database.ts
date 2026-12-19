import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { QuoteStorageError } from './quote_errors.js';
import type { SqliteDatabase } from './sqlite_database.js';

/**
 * Open (creating if needed) a SQLite database with the runtime's built-in driver:
 * `bun:sqlite` under Bun (standalone container) and `node:sqlite` under Node (composite package).
 * Neither needs native add-ons, so nothing extra has to be bundled or installed.
 */
export async function openSqliteDatabase(
    databasePath: string,
    runtime: SqliteRuntime = detectRuntime()
): Promise<SqliteDatabase> {
    try {
        mkdirSync(path.dirname(databasePath), { recursive: true });
        return await openWithDriver(databasePath, runtime);
    } catch (error) {
        throw new QuoteStorageError(
            `Unable to open quote database at "${databasePath}". Check the path exists and is writable.`,
            { cause: error }
        );
    }
}

function detectRuntime(): SqliteRuntime {
    return process.versions.bun ? 'bun' : 'node';
}

async function openWithDriver(databasePath: string, runtime: SqliteRuntime): Promise<SqliteDatabase> {
    if (runtime === 'bun') {
        const { Database } = await import('bun:sqlite');
        return new Database(databasePath, { create: true, strict: true }) as unknown as SqliteDatabase;
    }
    // getBuiltinModule loads the node-only built-in without going through bundler/test module resolution
    const { DatabaseSync } = process.getBuiltinModule('node:sqlite') as typeof import('node:sqlite');
    return new DatabaseSync(databasePath) as unknown as SqliteDatabase;
}

export type SqliteRuntime = 'bun' | 'node';
