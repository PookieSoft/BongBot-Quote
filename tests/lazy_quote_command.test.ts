import { jest, describe, it, expect, beforeEach } from '@jest/globals';
import type { ChatInputCommandInteraction } from 'discord.js';
import type { Quote } from '../src/providers/quote_provider.js';

jest.unstable_mockModule('@pookiesoft/bongbot-core', () => ({
    buildError: jest.fn(async (_i: any, error: any) => ({ isError: true, content: error.message })),
    buildUnknownError: jest.fn(async (error: any) => ({ isError: true, content: error.message })),
}));

const { createLazyQuoteCommand } = await import('../src/quote_module.js');

const quote: Quote = {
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

const createFakeModule = () => ({
    command: {} as any,
    service: {
        create: jest.fn<(...args: any[]) => Promise<Quote>>().mockResolvedValue(quote),
        recent: jest.fn<(...args: any[]) => Promise<Quote[]>>().mockResolvedValue([quote]),
        random: jest.fn<(...args: any[]) => Promise<Quote[]>>().mockResolvedValue([quote]),
    },
    close: jest.fn<() => Promise<void>>().mockResolvedValue(undefined),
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

const fakeClient = { user: { displayAvatarURL: () => undefined } } as any;

describe('createLazyQuoteCommand', () => {
    let fakeModule: ReturnType<typeof createFakeModule>;
    let factory: jest.Mock<(...args: any[]) => Promise<any>>;

    beforeEach(() => {
        fakeModule = createFakeModule();
        factory = jest.fn<(...args: any[]) => Promise<any>>().mockResolvedValue(fakeModule);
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

        await command.execute(interaction('create'), fakeClient);
        await command.execute(interaction('recent'), fakeClient);
        await command.execute(interaction('random'), fakeClient);

        expect(factory).toHaveBeenCalledTimes(1);
        expect(factory).toHaveBeenCalledWith(options);
        expect(fakeModule.service.create).toHaveBeenCalledTimes(1);
        expect(fakeModule.service.recent).toHaveBeenCalledTimes(1);
        expect(fakeModule.service.random).toHaveBeenCalledTimes(1);
    });

    it('shares one initialisation between concurrent first uses', async () => {
        const command = createLazyQuoteCommand({}, factory);

        await Promise.all([
            command.execute(interaction('recent'), fakeClient),
            command.execute(interaction('random'), fakeClient),
        ]);

        expect(factory).toHaveBeenCalledTimes(1);
    });

    it('reports initialisation failures to the user and retries on the next use', async () => {
        factory.mockRejectedValueOnce(new Error('Unable to open quote database'));
        const command = createLazyQuoteCommand({}, factory);

        const failed = await command.execute(interaction('recent'), fakeClient);
        const retried = await command.execute(interaction('recent'), fakeClient);

        expect(failed).toEqual({ isError: true, content: 'Unable to open quote database' });
        expect(factory).toHaveBeenCalledTimes(2);
        expect((retried as any).embeds).toBeDefined();
    });

    it('defaults to createQuoteModule and environment configuration', () => {
        const command = createLazyQuoteCommand();

        expect(command.data.name).toBe('quote');
    });
});
