/**
 * Storage-agnostic contract for quote persistence.
 * Implementations own persistence and querying only; Discord presentation lives elsewhere.
 */
export interface QuoteProvider {
    /** persist a new quote, returning the stored record */
    create(input: CreateQuoteInput): Promise<Quote>;
    /** newest quotes first, filtered by server (when supplied) before limiting */
    recent(query: QuoteQuery): Promise<Quote[]>;
    /** random quotes without duplicates, filtered by server (when supplied) before limiting */
    random(query: QuoteQuery): Promise<Quote[]>;
    /** release resources; safe to call repeatedly */
    close(): Promise<void>;
}

export interface Quote {
    id: string;
    text: string;
    author: string;
    /** UTC ISO 8601 timestamp */
    createdAt: string;
    serverId: string | null;
    channelId: string | null;
    sourceMessageId: string | null;
    authorUserId: string | null;
    submittedByUserId: string | null;
}

export interface CreateQuoteInput {
    text: string;
    author: string;
    serverId: string | null;
    channelId?: string | null;
    sourceMessageId?: string | null;
    authorUserId?: string | null;
    submittedByUserId?: string | null;
}

export interface QuoteQuery {
    limit: number;
    /** omitted means global retrieval; supplied requires an exact match */
    serverId?: string;
}

/** the subset of bun:sqlite / node:sqlite the SQLite provider relies on */
export interface SqliteDatabase {
    exec(sql: string): void;
    prepare(sql: string): SqliteStatement;
    close(): void;
}

export interface SqliteStatement {
    run(...params: SqliteValue[]): unknown;
    get(...params: SqliteValue[]): unknown;
    all(...params: SqliteValue[]): unknown[];
}

export type SqliteValue = string | number | null;
