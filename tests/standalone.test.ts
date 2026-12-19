import { vi, describe, it, expect, beforeAll, beforeEach, type Mock } from 'vitest';

const FAKE_BOT_USER_ID = 'bot123';
const mockOn = vi.fn();
const mockExecuteReply = vi.fn<(...args: any[]) => Promise<any>>();
const FAKE_BOT: any = {
    user: { id: FAKE_BOT_USER_ID },
    on: mockOn,
    commands: new Map([['quote', { data: { name: 'quote' }, executeReply: mockExecuteReply }]]),
};

const mockBasicStart = vi.fn<(...args: any[]) => Promise<any>>().mockResolvedValue(FAKE_BOT);
const mockBuildUnknownError = vi.fn<(...args: any[]) => Promise<any>>().mockResolvedValue({
    content: 'mock-unknown-error',
    isError: true,
});

vi.doMock('@pookiesoft/bongbot-core', () => ({
    basicStart: mockBasicStart,
    buildUnknownError: mockBuildUnknownError,
}));

const mockCommandBuilderFn = vi.fn();
const mockBuildCommands = vi.fn(() => mockCommandBuilderFn);
vi.doMock('../src/commands/build_commands.js', () => ({
    default: mockBuildCommands,
}));

const FAKE_QUOTE_COMMAND = { data: { name: 'quote' } };
const mockQuoteModuleClose = vi.fn<() => Promise<void>>().mockResolvedValue(undefined);
const mockCreateQuoteModule = vi.fn<(...args: any[]) => Promise<any>>().mockResolvedValue({
    command: FAKE_QUOTE_COMMAND,
    close: mockQuoteModuleClose,
});
vi.doMock('../src/quote_module.js', () => ({
    createQuoteModule: mockCreateQuoteModule,
}));

const mockProcessOnce = vi.spyOn(process, 'once');
const mockProcessExit = vi.spyOn(process, 'exit').mockImplementation((() => undefined) as any);

const createMessage = (overrides: Partial<any> = {}) => {
    const mentions = {
        users: { has: vi.fn(() => true) },
    };
    const message: any = {
        author: { bot: false },
        mentions,
        reference: { messageId: 'parent' },
        content: `<@${FAKE_BOT_USER_ID}>`,
        reply: vi.fn(),
        ...overrides,
    };
    if (overrides.mentions) message.mentions = overrides.mentions;
    return message;
};

describe('standalone (quote bot entry point)', () => {
    let messageHandler: (message: any) => Promise<any>;

    beforeAll(async () => {
        await import('../src/standalone.js');
        const onCall = mockOn.mock.calls.find((c) => c[0] === 'messageCreate');
        if (!onCall) throw new Error('messageCreate handler was not registered');
        messageHandler = onCall[1] as any;
    });

    beforeEach(() => {
        mockExecuteReply.mockReset();
        mockBuildUnknownError.mockClear();
        mockBuildUnknownError.mockResolvedValue({
            content: 'mock-unknown-error',
            isError: true,
        });
    });

    it('creates the quote module before starting the bot', () => {
        expect(mockCreateQuoteModule).toHaveBeenCalledTimes(1);
        expect(mockCreateQuoteModule.mock.invocationCallOrder[0]).toBeLessThan(
            mockBasicStart.mock.invocationCallOrder[0]
        );
    });

    it('calls basicStart with the right owner, repo and a command builder for the quote command', () => {
        expect(mockBuildCommands).toHaveBeenCalledWith(FAKE_QUOTE_COMMAND);
        expect(mockBasicStart).toHaveBeenCalledTimes(1);
        expect(mockBasicStart).toHaveBeenCalledWith('PookieSoft', 'BongBot-Quote', mockCommandBuilderFn);
    });

    it.each(['SIGINT', 'SIGTERM'])('closes quote storage and exits on %s', async (signal) => {
        const call = mockProcessOnce.mock.calls.find((c) => c[0] === signal);
        expect(call).toBeDefined();
        mockQuoteModuleClose.mockClear();
        mockProcessExit.mockClear();

        await (call![1] as () => Promise<void>)();

        expect(mockQuoteModuleClose).toHaveBeenCalledTimes(1);
        expect(mockProcessExit).toHaveBeenCalledWith(0);
    });

    it('registers a messageCreate listener on the bot', () => {
        expect(mockOn).toHaveBeenCalledWith('messageCreate', expect.any(Function));
    });

    describe('messageCreate handler', () => {
        it('ignores messages from other bots', async () => {
            const msg = createMessage({ author: { bot: true } });
            await messageHandler(msg);
            expect(msg.reply).not.toHaveBeenCalled();
            expect(mockExecuteReply).not.toHaveBeenCalled();
        });

        it('ignores messages that do not mention the bot', async () => {
            const msg = createMessage({
                mentions: { users: { has: vi.fn(() => false) } },
            });
            await messageHandler(msg);
            expect(msg.reply).not.toHaveBeenCalled();
            expect(mockExecuteReply).not.toHaveBeenCalled();
        });

        it('replies with a hint when the message is not a reply', async () => {
            const msg = createMessage({ reference: null });
            await messageHandler(msg);
            expect(msg.reply).toHaveBeenCalledWith('You need to reply to a message to create a quote from it.');
            expect(mockExecuteReply).not.toHaveBeenCalled();
        });

        it('shows a thinking message, calls executeReply, deletes the thinking message and replies with the result', async () => {
            const thinking = { delete: vi.fn<() => Promise<any>>().mockResolvedValue(undefined) };
            const msg = createMessage();
            (msg.reply as Mock).mockResolvedValueOnce(thinking).mockResolvedValueOnce(undefined);
            mockExecuteReply.mockResolvedValueOnce({ embeds: ['quote-embed'] });

            await messageHandler(msg);

            expect(msg.reply).toHaveBeenNthCalledWith(1, {
                content: 'BongBot is thinking...',
                allowedMentions: { repliedUser: false },
            });
            expect(mockExecuteReply).toHaveBeenCalledWith(msg, FAKE_BOT);
            expect(thinking.delete).toHaveBeenCalled();
            expect(msg.reply).toHaveBeenNthCalledWith(2, { embeds: ['quote-embed'] });
        });

        it('strips the bot mention before checking for additional content', async () => {
            const thinking = { delete: vi.fn<() => Promise<any>>().mockResolvedValue(undefined) };
            const msg = createMessage({ content: `   <@${FAKE_BOT_USER_ID}>   ` });
            (msg.reply as Mock).mockResolvedValueOnce(thinking).mockResolvedValueOnce(undefined);
            mockExecuteReply.mockResolvedValueOnce({ embeds: ['quote-embed'] });

            await messageHandler(msg);

            expect(mockExecuteReply).toHaveBeenCalled();
        });

        it('also handles the nickname mention form (<@!id>)', async () => {
            const thinking = { delete: vi.fn<() => Promise<any>>().mockResolvedValue(undefined) };
            const msg = createMessage({ content: `<@!${FAKE_BOT_USER_ID}>` });
            (msg.reply as Mock).mockResolvedValueOnce(thinking).mockResolvedValueOnce(undefined);
            mockExecuteReply.mockResolvedValueOnce({ embeds: ['quote-embed'] });

            await messageHandler(msg);

            expect(mockExecuteReply).toHaveBeenCalled();
        });

        it('returns early without replying when there is extra content beyond the mention', async () => {
            const msg = createMessage({
                content: `<@${FAKE_BOT_USER_ID}> some extra text`,
            });

            await messageHandler(msg);

            expect(msg.reply).not.toHaveBeenCalled();
            expect(mockExecuteReply).not.toHaveBeenCalled();
        });

        it('falls back to buildUnknownError and deletes the thinking reply when an error is thrown', async () => {
            const thinking = { delete: vi.fn<() => Promise<any>>().mockResolvedValue(undefined) };
            const msg = createMessage();
            (msg.reply as Mock).mockResolvedValueOnce(thinking).mockResolvedValueOnce(undefined);
            const err = new Error('boom');
            mockExecuteReply.mockRejectedValueOnce(err);

            await messageHandler(msg);

            expect(mockBuildUnknownError).toHaveBeenCalledWith(err);
            expect(thinking.delete).toHaveBeenCalled();
            expect(msg.reply).toHaveBeenNthCalledWith(2, {
                content: 'mock-unknown-error',
                isError: true,
            });
        });

        it('does not try to delete a thinking reply if creating it failed', async () => {
            const msg = createMessage();
            const err = new Error('reply failed');
            (msg.reply as Mock).mockImplementationOnce(() => {
                throw err;
            });
            (msg.reply as Mock).mockResolvedValueOnce(undefined);

            await messageHandler(msg);

            expect(mockBuildUnknownError).toHaveBeenCalledWith(err);
            expect(msg.reply).toHaveBeenLastCalledWith({
                content: 'mock-unknown-error',
                isError: true,
            });
        });
    });
});
