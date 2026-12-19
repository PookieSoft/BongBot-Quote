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
