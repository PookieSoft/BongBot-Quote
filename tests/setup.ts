import { beforeAll, afterEach, afterAll, vi } from 'vitest';
import { server } from './mocks/server.js';

// bongbot-core's Node logger loads better-sqlite3; mock it so tests never need its native bindings.
// Quote storage tests use real node:sqlite databases instead.
const { mockDb } = vi.hoisted(() => {
    const mockRun = vi.fn();
    return {
        mockDb: {
            prepare: vi.fn(() => ({ run: mockRun })),
            exec: vi.fn(),
            close: vi.fn(),
        },
    };
});
vi.mock('better-sqlite3', () => ({
    default: vi.fn(() => mockDb),
}));

beforeAll(() => server.listen({ onUnhandledRequest: 'bypass' }));
afterEach(() => server.resetHandlers());
afterAll(() => {
    server.close();
});
