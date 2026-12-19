/** minimal declaration for Bun's built-in SQLite driver; only the members this package uses */
declare module 'bun:sqlite' {
    export class Database {
        constructor(filename: string, options?: { create?: boolean; strict?: boolean; readonly?: boolean });
        exec(sql: string): void;
        prepare(sql: string): unknown;
        close(): void;
    }
}
