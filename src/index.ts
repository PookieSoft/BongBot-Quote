/** exports for use on a composite bot: call createQuoteModule() once at startup and register its command */
export { createQuoteModule, DEFAULT_DATABASE_PATH } from './quote_module.js';
export type { QuoteModule, QuoteModuleOptions } from './quote_module.js';
export { createQuoteCommand } from './commands/quotedb/master.js';
export { QuoteService } from './services/quote_service.js';
export type { QuoteRequest } from './services/quote_service.js';
export { SqliteQuoteProvider } from './providers/sqlite_quote_provider.js';
export { openSqliteDatabase } from './providers/open_sqlite_database.js';
export { QuoteStorageError, QuoteValidationError } from './providers/quote_errors.js';
export type { Quote, CreateQuoteInput, QuoteQuery, QuoteProvider } from './providers/quote_provider.js';
