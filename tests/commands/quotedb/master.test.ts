import { jest, describe, it, expect, beforeEach } from '@jest/globals';
import { InteractionContextType } from 'discord.js';
import type { ChatInputCommandInteraction, Message } from 'discord.js';
import type { Quote } from '../../../src/providers/quote_provider.js';

const mockBuildError = jest.fn<(...args: any[]) => Promise<any>>().mockResolvedValue({
    isError: true,
    content: 'mocked build error',
});
const mockBuildUnknownError = jest.fn<(...args: any[]) => Promise<any>>().mockResolvedValue({
    isError: true,
    content: 'mocked unknown error',
});

jest.unstable_mockModule('@pookiesoft/bongbot-core', () => ({
    buildError: mockBuildError,
    buildUnknownError: mockBuildUnknownError,
}));

const { createQuoteCommand } = await import('../../../src/commands/quotedb/master.js');

const makeQuote = (text: string, author: string): Quote => ({
    id: `id-${text}`,
    text,
    author,
    createdAt: '2026-01-01T00:00:00.000Z',
    serverId: 'server-a',
    channelId: null,
    sourceMessageId: null,
    authorUserId: null,
    submittedByUserId: null,
});

const createService = () => ({
    create: jest.fn<(...args: any[]) => Promise<Quote>>(),
    recent: jest.fn<(...args: any[]) => Promise<Quote[]>>(),
    random: jest.fn<(...args: any[]) => Promise<Quote[]>>(),
    close: jest.fn<() => Promise<void>>(),
});

const createInteraction = (subcommand: string, values: Record<string, any> = {}, overrides: Record<string, any> = {}) =>
    ({
        commandName: 'quote',
        guildId: 'server-a',
        channelId: 'channel-1',
        user: { id: 'submitter-1' },
        options: {
            getSubcommand: jest.fn(() => subcommand),
            getString: jest.fn((name: string) => values[name] ?? null),
            getInteger: jest.fn((name: string) => values[name] ?? null),
            getBoolean: jest.fn((name: string) => values[name] ?? null),
        },
        ...overrides,
    }) as unknown as ChatInputCommandInteraction;

const fakeClient = { user: { displayAvatarURL: jest.fn(() => 'http://example.com/avatar.png') } } as any;

const embedJson = (result: any) => result.embeds[0].toJSON();

describe('quote master command', () => {
    let service: ReturnType<typeof createService>;
    let command: ReturnType<typeof createQuoteCommand>;

    beforeEach(() => {
        jest.clearAllMocks();
        service = createService();
        command = createQuoteCommand(service as any);
    });

    describe('command structure', () => {
        it('has a SlashCommandBuilder named "quote" describing quotes', () => {
            expect(command.data.name).toBe('quote');
            expect(command.data.description).toBe('Create and retrieve quotes');
        });

        it('is only available inside servers', () => {
            expect(command.data.toJSON().contexts).toEqual([InteractionContextType.Guild]);
        });

        it('has execute and executeReply methods', () => {
            expect(command.execute).toBeInstanceOf(Function);
            expect(command.executeReply).toBeInstanceOf(Function);
        });

        it('has 3 subcommands: create, recent, random', () => {
            const names = command.data.toJSON().options!.map((o: any) => o.name);
            expect(names).toEqual(['create', 'recent', 'random']);
        });

        it('create subcommand has required quote and author string options', () => {
            const create = command.data.toJSON().options!.find((o: any) => o.name === 'create') as any;
            expect(create.options.find((o: any) => o.name === 'quote').required).toBe(true);
            expect(create.options.find((o: any) => o.name === 'author').required).toBe(true);
        });

        it.each(['recent', 'random'])('%s has optional amount and current-server-only options', (name) => {
            const sub = command.data.toJSON().options!.find((o: any) => o.name === name) as any;
            const names = sub.options.map((o: any) => o.name);
            expect(names).toEqual(['amount', 'current-server-only']);
            expect(sub.options.every((o: any) => !o.required)).toBe(true);
        });

        it('has a fullDesc without references to other services', () => {
            expect(command.fullDesc.description).toBe('Create and retrieve quotes!');
            expect(command.fullDesc.options.map((o) => o.name)).toEqual(['create', 'recent', 'random']);
        });
    });

    describe('execute', () => {
        it('creates a quote with the server, channel and submitter, and renders it', async () => {
            service.create.mockResolvedValueOnce(makeQuote('a quote', 'an author'));
            const interaction = createInteraction('create', { quote: 'a quote', author: 'an author' });

            const result = await command.execute(interaction, fakeClient);

            expect(service.create).toHaveBeenCalledWith({
                text: 'a quote',
                author: 'an author',
                serverId: 'server-a',
                channelId: 'channel-1',
                submittedByUserId: 'submitter-1',
            });
            expect(embedJson(result).title).toBe('📜 New Quote Created');
            expect(embedJson(result).fields).toEqual([{ name: '*"a quote"*', value: '🪶 - an author', inline: false }]);
        });

        it.each([
            ['recent', 'Recent Quote'],
            ['random', 'Random Quote'],
        ] as const)('routes %s to the service with the request options', async (subcommand, title) => {
            service[subcommand].mockResolvedValueOnce([makeQuote('q', 'a')]);
            const interaction = createInteraction(subcommand, { amount: 3, 'current-server-only': false });

            const result = await command.execute(interaction, fakeClient);

            expect(service[subcommand]).toHaveBeenCalledWith({
                serverId: 'server-a',
                amount: 3,
                currentServerOnly: false,
            });
            expect(embedJson(result).title).toBe(`📜 ${title}`);
        });

        it('passes unset options through as null so the service applies defaults', async () => {
            service.recent.mockResolvedValueOnce([makeQuote('q', 'a')]);

            await command.execute(createInteraction('recent'), fakeClient);

            expect(service.recent).toHaveBeenCalledWith({
                serverId: 'server-a',
                amount: null,
                currentServerOnly: null,
            });
        });

        it.each([
            ['recent', 'Recent Quotes'],
            ['random', 'Random Quotes'],
        ] as const)('pluralises the %s title for multiple quotes', async (subcommand, title) => {
            service[subcommand].mockResolvedValueOnce([makeQuote('q1', 'a1'), makeQuote('q2', 'a2')]);

            const result = await command.execute(createInteraction(subcommand), fakeClient);

            expect(embedJson(result).title).toBe(`📜 ${title}`);
            expect(embedJson(result).fields).toHaveLength(2);
        });

        it('returns a "No quotes found." error when nothing matches', async () => {
            service.random.mockResolvedValueOnce([]);
            const interaction = createInteraction('random');

            const result = await command.execute(interaction, fakeClient);

            expect(mockBuildError).toHaveBeenCalledWith(
                interaction,
                expect.objectContaining({ message: 'No quotes found.' })
            );
            expect(result).toEqual({ isError: true, content: 'mocked build error' });
        });

        it('returns an unknown subcommand response for an unrecognised subcommand', async () => {
            const result = await command.execute(createInteraction('mystery'), fakeClient);

            expect(result).toEqual({ content: 'Unknown subcommand', ephemeral: true });
        });

        it('forwards service errors to buildError', async () => {
            const err = new Error('Amount must be between 1 and 10');
            service.recent.mockRejectedValueOnce(err);
            const interaction = createInteraction('recent', { amount: 11 });

            const result = await command.execute(interaction, fakeClient);

            expect(mockBuildError).toHaveBeenCalledWith(interaction, err);
            expect(result).toEqual({ isError: true, content: 'mocked build error' });
        });
    });

    describe('executeReply', () => {
        const repliedTo = (overrides: Record<string, any> = {}) => ({
            id: 'source-msg',
            guildId: 'server-a',
            channelId: 'channel-1',
            content: 'a wise quote',
            member: { displayName: 'Nick' },
            author: { id: 'author-1', username: 'fallback' },
            ...overrides,
        });

        const createMessage = (reference: any): Message =>
            ({
                author: { id: 'submitter-1' },
                fetchReference: jest.fn<() => Promise<any>>().mockResolvedValue(reference),
            }) as unknown as Message;

        it('returns a hint when the replied-to message has no content', async () => {
            const result = await command.executeReply(createMessage(repliedTo({ content: '' })), fakeClient);

            expect(result).toBe("The message you replied to is empty or I can't access it.");
            expect(service.create).not.toHaveBeenCalled();
        });

        it('returns a hint when fetchReference resolves to null', async () => {
            const result = await command.executeReply(createMessage(null), fakeClient);

            expect(result).toBe("The message you replied to is empty or I can't access it.");
        });

        it('stores the source message metadata and renders the created quote', async () => {
            service.create.mockResolvedValueOnce(makeQuote('a wise quote', 'Nick'));

            const result = await command.executeReply(createMessage(repliedTo()), fakeClient);

            expect(service.create).toHaveBeenCalledWith({
                text: 'a wise quote',
                author: 'Nick',
                serverId: 'server-a',
                channelId: 'channel-1',
                sourceMessageId: 'source-msg',
                authorUserId: 'author-1',
                submittedByUserId: 'submitter-1',
            });
            expect(embedJson(result).title).toBe('📜 New Quote Created');
        });

        it('falls back to the username without a guild member, and a null server outside guilds', async () => {
            service.create.mockResolvedValueOnce(makeQuote('a quote', 'fallback'));

            await command.executeReply(createMessage(repliedTo({ member: null, guildId: null })), fakeClient);

            expect(service.create).toHaveBeenCalledWith(
                expect.objectContaining({ author: 'fallback', serverId: null })
            );
        });

        it('forwards fetchReference errors to buildUnknownError', async () => {
            const err = new Error('cannot fetch');
            const message = createMessage(null);
            (message.fetchReference as jest.Mock<any>).mockRejectedValueOnce(err);

            const result = await command.executeReply(message, fakeClient);

            expect(mockBuildUnknownError).toHaveBeenCalledWith(err);
            expect(result).toEqual({ isError: true, content: 'mocked unknown error' });
        });

        it('forwards service errors to buildUnknownError', async () => {
            const err = new Error('Quote text cannot exceed 250 characters.');
            service.create.mockRejectedValueOnce(err);

            await command.executeReply(createMessage(repliedTo()), fakeClient);

            expect(mockBuildUnknownError).toHaveBeenCalledWith(err);
        });
    });
});
