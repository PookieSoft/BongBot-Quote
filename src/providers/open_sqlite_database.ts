import { openSqliteDatabase as openCoreDatabase } from '@pookiesoft/bongbot-core';
import type { SqliteDatabase } from '@pookiesoft/bongbot-core';
import { QuoteStorageError } from './quote_errors.js';

/** Opens a database with bongbot-core's opener, reporting a failure as a {@link QuoteStorageError}. */
export async function openSqliteDatabase(databasePath: string): Promise<SqliteDatabase> {
    try {
        return openCoreDatabase(databasePath);
    } catch (error) {
        throw new QuoteStorageError(
            `Unable to open quote database at "${databasePath}". Check the path exists and is writable.`,
            { cause: error }
        );
    }
}
