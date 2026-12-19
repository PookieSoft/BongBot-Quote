import { createLazyQuoteCommand } from './quote_module.js';

/** ready-to-register quote command for composite bots; opens QUOTE_DATABASE_PATH on first use */
export const quotedb = createLazyQuoteCommand();

/** for composite bots that want to control the database path and lifecycle themselves */
export { createQuoteModule, createLazyQuoteCommand, DEFAULT_DATABASE_PATH } from './quote_module.js';
export type { QuoteModule, QuoteModuleOptions } from './quote_module.js';
export { createQuoteCommand } from './commands/quotedb/master.js';
export { QuoteService } from './services/quote_service.js';
export type { QuoteRequest, QuoteOperations } from './services/quote_service.js';
export { SqliteQuoteProvider } from './providers/sqlite_quote_provider.js';
export { openSqliteDatabase } from './providers/open_sqlite_database.js';
export { QuoteStorageError, QuoteValidationError } from './providers/quote_errors.js';
export type { Quote, CreateQuoteInput, QuoteQuery, QuoteProvider } from './providers/quote_provider.js';
