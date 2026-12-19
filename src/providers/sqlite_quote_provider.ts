import { randomUUID } from 'node:crypto';
import { QuoteStorageError } from './quote_errors.js';
import type { CreateQuoteInput, Quote, QuoteProvider, QuoteQuery } from './quote_provider.js';
import type { SqliteDatabase, SqliteValue } from './sqlite_database.js';

/** ordered schema migrations; index + 1 is the schema version (PRAGMA user_version) */
const MIGRATIONS: string[] = [
    `CREATE TABLE quotes (
        id TEXT PRIMARY KEY,
        text TEXT NOT NULL,
        author TEXT NOT NULL,
        created_at TEXT NOT NULL,
        server_id TEXT,
        channel_id TEXT,
        source_message_id TEXT,
        author_user_id TEXT,
        submitted_by_user_id TEXT
    );
    CREATE INDEX idx_quotes_created_at ON quotes (created_at);
    CREATE INDEX idx_quotes_server_created_at ON quotes (server_id, created_at);`,
];
const COLUMNS = `id, text, author, created_at, server_id, channel_id, source_message_id, author_user_id, submitted_by_user_id`;
const INSERT_SQL = `INSERT INTO quotes (${COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`;

export class SqliteQuoteProvider implements QuoteProvider {
    private readonly db: SqliteDatabase;
    private readonly now: () => Date;
    private readonly generateId: () => string;
    private closed = false;

    constructor(db: SqliteDatabase, options: SqliteQuoteProviderOptions = {}) {
        this.db = db;
        this.now = options.now ?? (() => new Date());
        this.generateId = options.generateId ?? randomUUID;
        migrate(db);
    }

    async create(input: CreateQuoteInput): Promise<Quote> {
        const quote: Quote = {
            id: this.generateId(),
            text: input.text,
            author: input.author,
            createdAt: this.now().toISOString(),
            serverId: input.serverId ?? null,
            channelId: input.channelId ?? null,
            sourceMessageId: input.sourceMessageId ?? null,
            authorUserId: input.authorUserId ?? null,
            submittedByUserId: input.submittedByUserId ?? null,
        };
        this.withDb((db) =>
            db
                .prepare(INSERT_SQL)
                .run(
                    quote.id,
                    quote.text,
                    quote.author,
                    quote.createdAt,
                    quote.serverId,
                    quote.channelId,
                    quote.sourceMessageId,
                    quote.authorUserId,
                    quote.submittedByUserId
                )
        );
        return quote;
    }

    async recent(query: QuoteQuery): Promise<Quote[]> {
        return this.select(query, 'created_at DESC, rowid DESC');
    }

    async random(query: QuoteQuery): Promise<Quote[]> {
        return this.select(query, 'RANDOM()');
    }

    async close(): Promise<void> {
        if (this.closed) return;
        this.closed = true;
        this.db.close();
    }

    private select(query: QuoteQuery, orderBy: string): Quote[] {
        const where = query.serverId === undefined ? '' : 'WHERE server_id = ?';
        const params: SqliteValue[] = query.serverId === undefined ? [] : [query.serverId];
        const sql = `SELECT ${COLUMNS} FROM quotes ${where} ORDER BY ${orderBy} LIMIT ?`;
        const rows = this.withDb((db) => db.prepare(sql).all(...params, query.limit)) as QuoteRow[];
        return rows.map(toQuote);
    }

    private withDb<T>(operation: (db: SqliteDatabase) => T): T {
        if (this.closed) throw new QuoteStorageError('Quote storage is closed.');
        try {
            return operation(this.db);
        } catch (error) {
            throw new QuoteStorageError(undefined, { cause: error });
        }
    }
}

function migrate(db: SqliteDatabase) {
    const { user_version: current } = db.prepare('PRAGMA user_version').get() as { user_version: number };
    if (current > MIGRATIONS.length) {
        throw new QuoteStorageError(
            `Quote database schema version ${current} is newer than supported version ${MIGRATIONS.length}.`
        );
    }
    for (let version = current + 1; version <= MIGRATIONS.length; version++) {
        applyMigration(db, version);
    }
}

function applyMigration(db: SqliteDatabase, version: number) {
    try {
        db.exec('BEGIN');
        db.exec(MIGRATIONS[version - 1]);
        db.exec(`PRAGMA user_version = ${version}`);
        db.exec('COMMIT');
    } catch (error) {
        db.exec('ROLLBACK');
        throw new QuoteStorageError(`Failed to apply quote database migration ${version}.`, { cause: error });
    }
}

function toQuote(row: QuoteRow): Quote {
    return {
        id: row.id,
        text: row.text,
        author: row.author,
        createdAt: row.created_at,
        serverId: row.server_id,
        channelId: row.channel_id,
        sourceMessageId: row.source_message_id,
        authorUserId: row.author_user_id,
        submittedByUserId: row.submitted_by_user_id,
    };
}

export interface SqliteQuoteProviderOptions {
    now?: () => Date;
    generateId?: () => string;
}

interface QuoteRow {
    id: string;
    text: string;
    author: string;
    created_at: string;
    server_id: string | null;
    channel_id: string | null;
    source_message_id: string | null;
    author_user_id: string | null;
    submitted_by_user_id: string | null;
}
