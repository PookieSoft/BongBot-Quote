/** stand-in for Bun's built-in bun:sqlite under Node; tests replace it with vi.doMock */
export class Database {
    constructor() {
        throw new Error('bun:sqlite is only available under Bun');
    }
}
