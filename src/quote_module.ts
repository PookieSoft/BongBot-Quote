import { onShutdown } from '@pookiesoft/bongbot-core';
import { createQuoteCommand } from './commands/quotedb/master.js';
import { openSqliteDatabase } from './providers/open_sqlite_database.js';
import { SqliteQuoteProvider } from './providers/sqlite_quote_provider.js';
import { QuoteService } from './services/quote_service.js';

export const DEFAULT_DATABASE_PATH = './data/quotes.db';

/**
 * Composition root: open storage, build the provider, service and command exactly once.
 * Used by the standalone bot and exported for composite bots. Storage closes itself when the process is told to stop.
 */
export async function createQuoteModule({
    databasePath = process.env.QUOTE_DATABASE_PATH ?? DEFAULT_DATABASE_PATH,
}: QuoteModuleOptions = {}): Promise<QuoteModule> {
    const provider = new SqliteQuoteProvider(await openSqliteDatabase(databasePath));
    const service = new QuoteService(provider);
    onShutdown('the quotes database', () => service.close());
    return {
        command: createQuoteCommand(service),
        service,
        close() {
            return service.close();
        },
    };
}

/**
 * Build a ready-to-register quote command that opens storage on first use, exactly once.
 * Backs the `quotedb` export so composite bots can register it like any other microbot command.
 * A failed initialisation is reported to the user and retried on the next use.
 */
export function createLazyQuoteCommand(
    options: QuoteModuleOptions = {},
    factory: (options: QuoteModuleOptions) => Promise<QuoteModule> = createQuoteModule
) {
    let pending: Promise<QuoteModule> | undefined;
    const load = () => {
        pending ??= factory(options).catch((error) => {
            pending = undefined;
            throw error;
        });
        return pending;
    };
    return createQuoteCommand({
        async create(input) {
            return (await load()).service.create(input);
        },
        async recent(request) {
            return (await load()).service.recent(request);
        },
        async random(request) {
            return (await load()).service.random(request);
        },
    });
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
