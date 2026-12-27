import { vi, describe, it, expect, beforeEach, afterEach, type Mock } from 'vitest';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { ChatInputCommandInteraction } from 'discord.js';
import type { Quote } from '../src/providers/types.js';

vi.doMock('@pookiesoft/bongbot-core', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@pookiesoft/bongbot-core')>()),
    buildError: vi.fn(async (_i: any, error: any) => ({ isError: true, content: error.message })),
    buildUnknownError: vi.fn(async (error: any) => ({ isError: true, content: error.message })),
}));

const { createQuoteModule, createLazyQuoteCommand, DEFAULT_DATABASE_PATH } = await import('../src/quote_module.js');

const ORIGINAL_CWD = process.cwd();
const ORIGINAL_ENV = process.env.QUOTE_DATABASE_PATH;
const STORED_QUOTE: Quote = {
    id: 'id-1',
    text: 'lazy quote',
    author: 'me',
    createdAt: '2026-01-01T00:00:00.000Z',
    serverId: 'server-a',
    channelId: null,
    sourceMessageId: null,
    authorUserId: null,
    submittedByUserId: null,
};

const FAKE_CLIENT = { user: { displayAvatarURL: () => undefined } } as any;

const createFakeModule = () => ({
    command: {} as any,
    service: {
        create: vi.fn<(...args: any[]) => Promise<Quote>>().mockResolvedValue(STORED_QUOTE),
        recent: vi.fn<(...args: any[]) => Promise<Quote[]>>().mockResolvedValue([STORED_QUOTE]),
        random: vi.fn<(...args: any[]) => Promise<Quote[]>>().mockResolvedValue([STORED_QUOTE]),
    },
    close: vi.fn<() => Promise<void>>().mockResolvedValue(undefined),
});

const interaction = (subcommand: string) =>
    ({
        commandName: 'quote',
        guildId: 'server-a',
        channelId: 'channel-1',
        user: { id: 'user-1' },
        options: {
            getSubcommand: () => subcommand,
            getString: (name: string) => (name === 'quote' ? 'lazy quote' : 'me'),
            getInteger: () => null,
            getBoolean: () => null,
        },
    }) as unknown as ChatInputCommandInteraction;

let tempDir: string;

describe('createQuoteModule', () => {
    beforeEach(() => {
        tempDir = mkdtempSync(path.join(tmpdir(), 'quote-module-'));
        delete process.env.QUOTE_DATABASE_PATH;
    });

    afterEach(() => {
        process.chdir(ORIGINAL_CWD);
        if (ORIGINAL_ENV === undefined) delete process.env.QUOTE_DATABASE_PATH;
        else process.env.QUOTE_DATABASE_PATH = ORIGINAL_ENV;
        rmSync(tempDir, { recursive: true, force: true });
    });

    it('wires a quote command to a SQLite-backed service at the given path', async () => {
        const databasePath = path.join(tempDir, 'quotes.db');
        const quotes = await createQuoteModule({ databasePath });

        await quotes.service.create({ text: 'stored', author: 'me', serverId: 'server-a' });
        const recent = await quotes.service.recent({ serverId: 'server-a' });
        await quotes.close();

        expect(quotes.command.data.name).toBe('quote');
        expect(recent.map((q) => q.text)).toEqual(['stored']);
        expect(existsSync(databasePath)).toBe(true);
    });

    it('uses QUOTE_DATABASE_PATH when no path is given', async () => {
        const databasePath = path.join(tempDir, 'from-env', 'quotes.db');
        process.env.QUOTE_DATABASE_PATH = databasePath;

        const quotes = await createQuoteModule();
        await quotes.close();

        expect(existsSync(databasePath)).toBe(true);
    });

    it('defaults to ./data/quotes.db relative to the working directory', async () => {
        process.chdir(tempDir);

        const quotes = await createQuoteModule();
        await quotes.close();

        expect(DEFAULT_DATABASE_PATH).toBe('./data/quotes.db');
        expect(existsSync(path.join(tempDir, 'data', 'quotes.db'))).toBe(true);
    });

    it('close is safe to call repeatedly', async () => {
        const quotes = await createQuoteModule({ databasePath: path.join(tempDir, 'quotes.db') });
        await quotes.close();
        await expect(quotes.close()).resolves.toBeUndefined();
    });

    it('closes itself when the process is told to stop', async () => {
        const exit = vi.spyOn(process, 'exit').mockReturnValue(undefined as never);
        const quotes = await createQuoteModule({ databasePath: path.join(tempDir, 'quotes.db') });

        process.emit('SIGTERM', 'SIGTERM');

        await expect(quotes.service.recent({ serverId: 'server-a' })).rejects.toThrow('Quote storage is closed.');
        await vi.waitFor(() => expect(exit).toHaveBeenCalled());
    });
});

describe('createLazyQuoteCommand', () => {
    let fakeModule: ReturnType<typeof createFakeModule>;
    let factory: Mock<(...args: any[]) => Promise<any>>;

    beforeEach(() => {
        fakeModule = createFakeModule();
        factory = vi.fn<(...args: any[]) => Promise<any>>().mockResolvedValue(fakeModule);
    });

    it('exposes the same command shape as the injected command without opening storage', () => {
        const command = createLazyQuoteCommand({}, factory);

        expect(command.data.name).toBe('quote');
        expect(command.execute).toBeInstanceOf(Function);
        expect(command.executeReply).toBeInstanceOf(Function);
        expect(command.fullDesc.options).toHaveLength(3);
        expect(factory).not.toHaveBeenCalled();
    });

    it('initialises storage on first use with the given options, and only once', async () => {
        const options = { databasePath: '/somewhere/quotes.db' };
        const command = createLazyQuoteCommand(options, factory);

        await command.execute(interaction('create'), FAKE_CLIENT);
        await command.execute(interaction('recent'), FAKE_CLIENT);
        await command.execute(interaction('random'), FAKE_CLIENT);

        expect(factory).toHaveBeenCalledTimes(1);
        expect(factory).toHaveBeenCalledWith(options);
        expect(fakeModule.service.create).toHaveBeenCalledTimes(1);
        expect(fakeModule.service.recent).toHaveBeenCalledTimes(1);
        expect(fakeModule.service.random).toHaveBeenCalledTimes(1);
    });

    it('shares one initialisation between concurrent first uses', async () => {
        const command = createLazyQuoteCommand({}, factory);

        await Promise.all([
            command.execute(interaction('recent'), FAKE_CLIENT),
            command.execute(interaction('random'), FAKE_CLIENT),
        ]);

        expect(factory).toHaveBeenCalledTimes(1);
    });

    it('reports initialisation failures to the user and retries on the next use', async () => {
        factory.mockRejectedValueOnce(new Error('Unable to open quote database'));
        const command = createLazyQuoteCommand({}, factory);

        const failed = await command.execute(interaction('recent'), FAKE_CLIENT);
        const retried = await command.execute(interaction('recent'), FAKE_CLIENT);

        expect(failed).toEqual({ isError: true, content: 'Unable to open quote database' });
        expect(factory).toHaveBeenCalledTimes(2);
        expect((retried as any).embeds).toBeDefined();
    });

    it('defaults to createQuoteModule and environment configuration', () => {
        const command = createLazyQuoteCommand();

        expect(command.data.name).toBe('quote');
    });
});
