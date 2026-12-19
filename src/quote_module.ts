import { createQuoteCommand } from './commands/quotedb/master.js';
import { openSqliteDatabase } from './providers/open_sqlite_database.js';
import { SqliteQuoteProvider } from './providers/sqlite_quote_provider.js';
import { QuoteService } from './services/quote_service.js';

export const DEFAULT_DATABASE_PATH = './data/quotes.db';

/**
 * Composition root: open storage, build the provider, service and command exactly once.
 * Used by the standalone bot and exported for composite bots, which own the returned lifecycle.
 */
export async function createQuoteModule(options: QuoteModuleOptions = {}): Promise<QuoteModule> {
    const databasePath = options.databasePath ?? process.env.QUOTE_DATABASE_PATH ?? DEFAULT_DATABASE_PATH;
    const provider = new SqliteQuoteProvider(await openSqliteDatabase(databasePath));
    const service = new QuoteService(provider);
    return {
        command: createQuoteCommand(service),
        service,
        close: () => service.close(),
    };
}

export interface QuoteModuleOptions {
    /** SQLite file location; defaults to QUOTE_DATABASE_PATH, then ./data/quotes.db */
    databasePath?: string;
}

export interface QuoteModule {
    command: ReturnType<typeof createQuoteCommand>;
    service: QuoteService;
    /** release storage; safe to call repeatedly */
    close(): Promise<void>;
}
