import { jest, describe, it, expect, beforeEach } from '@jest/globals';
import { QuoteService, GET_LIMIT, MAX_TEXT_LENGTH, MAX_AUTHOR_LENGTH } from '../../src/services/quote_service.js';
import { QuoteValidationError } from '../../src/providers/quote_errors.js';
import type { Quote, QuoteProvider } from '../../src/providers/quote_provider.js';

const storedQuote: Quote = {
    id: 'id-1',
    text: 'a quote',
    author: 'an author',
    createdAt: '2026-01-01T00:00:00.000Z',
    serverId: 'server-a',
    channelId: null,
    sourceMessageId: null,
    authorUserId: null,
    submittedByUserId: null,
};

const createFakeProvider = () => ({
    create: jest.fn<QuoteProvider['create']>().mockResolvedValue(storedQuote),
    recent: jest.fn<QuoteProvider['recent']>().mockResolvedValue([storedQuote]),
    random: jest.fn<QuoteProvider['random']>().mockResolvedValue([storedQuote]),
    close: jest.fn<QuoteProvider['close']>().mockResolvedValue(undefined),
});

describe('QuoteService', () => {
    let provider: ReturnType<typeof createFakeProvider>;
    let service: QuoteService;

    beforeEach(() => {
        provider = createFakeProvider();
        service = new QuoteService(provider);
    });

    describe('create', () => {
        it('passes the input to the provider and returns the stored quote', async () => {
            const input = { text: 'hello', author: 'Alice', serverId: 'server-a', submittedByUserId: 'user-1' };

            const result = await service.create(input);

            expect(provider.create).toHaveBeenCalledWith(input);
            expect(result).toBe(storedQuote);
        });

        it('trims surrounding whitespace from the text and author', async () => {
            await service.create({ text: '  hello  ', author: '\tAlice\n', serverId: null });

            expect(provider.create).toHaveBeenCalledWith(expect.objectContaining({ text: 'hello', author: 'Alice' }));
        });

        it.each([
            ['text', { text: '   ', author: 'Alice' }, 'Quote text cannot be empty.'],
            ['author', { text: 'hello', author: '  ' }, 'Quote author cannot be empty.'],
        ])('rejects an empty %s', async (_field, fields, message) => {
            await expect(service.create({ ...fields, serverId: null })).rejects.toThrow(
                new QuoteValidationError(message)
            );
            expect(provider.create).not.toHaveBeenCalled();
        });

        it('accepts text and author at their maximum lengths', async () => {
            await service.create({
                text: 'x'.repeat(MAX_TEXT_LENGTH),
                author: 'y'.repeat(MAX_AUTHOR_LENGTH),
                serverId: null,
            });

            expect(provider.create).toHaveBeenCalled();
        });

        it.each([
            [
                'text',
                { text: 'x'.repeat(MAX_TEXT_LENGTH + 1), author: 'Alice' },
                `Quote text cannot exceed ${MAX_TEXT_LENGTH} characters.`,
            ],
            [
                'author',
                { text: 'hello', author: 'y'.repeat(MAX_AUTHOR_LENGTH + 1) },
                `Quote author cannot exceed ${MAX_AUTHOR_LENGTH} characters.`,
            ],
        ])('rejects %s that is too long', async (_field, fields, message) => {
            await expect(service.create({ ...fields, serverId: null })).rejects.toThrow(
                new QuoteValidationError(message)
            );
            expect(provider.create).not.toHaveBeenCalled();
        });
    });

    describe.each(['recent', 'random'] as const)('%s', (method) => {
        it('defaults to one quote from the current server', async () => {
            const result = await service[method]({ serverId: 'server-a' });

            expect(provider[method]).toHaveBeenCalledWith({ limit: 1, serverId: 'server-a' });
            expect(result).toEqual([storedQuote]);
        });

        it('queries every server when current-server-only is disabled', async () => {
            await service[method]({ serverId: 'server-a', amount: 3, currentServerOnly: false });

            expect(provider[method]).toHaveBeenCalledWith({ limit: 3 });
        });

        it('treats null options as their defaults', async () => {
            await service[method]({ serverId: 'server-a', amount: null, currentServerOnly: null });

            expect(provider[method]).toHaveBeenCalledWith({ limit: 1, serverId: 'server-a' });
        });

        it(`accepts the boundary amounts 1 and ${GET_LIMIT}`, async () => {
            await service[method]({ serverId: 'server-a', amount: 1 });
            await service[method]({ serverId: 'server-a', amount: GET_LIMIT });

            expect(provider[method]).toHaveBeenNthCalledWith(1, expect.objectContaining({ limit: 1 }));
            expect(provider[method]).toHaveBeenNthCalledWith(2, expect.objectContaining({ limit: GET_LIMIT }));
        });

        it.each([0, GET_LIMIT + 1, 2.5])('rejects an amount of %p', async (amount) => {
            await expect(service[method]({ serverId: 'server-a', amount })).rejects.toThrow(
                new QuoteValidationError(`Amount must be between 1 and ${GET_LIMIT}`)
            );
            expect(provider[method]).not.toHaveBeenCalled();
        });

        it('rejects current-server-only outside a server before querying storage', async () => {
            await expect(service[method]({ serverId: null })).rejects.toThrow(
                new QuoteValidationError('Server-only quotes can only be requested from inside a server.')
            );
            expect(provider[method]).not.toHaveBeenCalled();
        });

        it('allows global retrieval outside a server', async () => {
            await service[method]({ serverId: null, currentServerOnly: false });

            expect(provider[method]).toHaveBeenCalledWith({ limit: 1 });
        });
    });

    describe('close', () => {
        it('closes the provider', async () => {
            await service.close();

            expect(provider.close).toHaveBeenCalledTimes(1);
        });
    });
});
