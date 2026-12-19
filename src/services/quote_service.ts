import { QuoteValidationError } from '../providers/quote_errors.js';
import type { CreateQuoteInput, Quote, QuoteProvider, QuoteQuery } from '../providers/quote_provider.js';

export const GET_LIMIT = 10;
/** a quote renders as an embed field name (max 256 chars) wrapped in `*"..."*` */
export const MAX_TEXT_LENGTH = 250;
/** keeps GET_LIMIT quotes comfortably inside Discord's 6000 character embed limit */
export const MAX_AUTHOR_LENGTH = 100;

/**
 * Validates quote requests and resolves Discord context into provider queries.
 * Knows nothing about how quotes are stored or rendered.
 */
export class QuoteService {
    private readonly provider: QuoteProvider;

    constructor(provider: QuoteProvider) {
        this.provider = provider;
    }

    async create(input: CreateQuoteInput): Promise<Quote> {
        const text = validateField(input.text, 'text', MAX_TEXT_LENGTH);
        const author = validateField(input.author, 'author', MAX_AUTHOR_LENGTH);
        return this.provider.create({ ...input, text, author });
    }

    async recent(request: QuoteRequest): Promise<Quote[]> {
        return this.provider.recent(buildQuery(request));
    }

    async random(request: QuoteRequest): Promise<Quote[]> {
        return this.provider.random(buildQuery(request));
    }

    async close(): Promise<void> {
        await this.provider.close();
    }
}

function validateField(value: string, field: string, maxLength: number): string {
    const trimmed = value.trim();
    if (!trimmed) throw new QuoteValidationError(`Quote ${field} cannot be empty.`);
    if (trimmed.length > maxLength) {
        throw new QuoteValidationError(`Quote ${field} cannot exceed ${maxLength} characters.`);
    }
    return trimmed;
}

function buildQuery(request: QuoteRequest): QuoteQuery {
    const limit = request.amount ?? 1;
    if (!Number.isInteger(limit) || limit < 1 || limit > GET_LIMIT) {
        throw new QuoteValidationError(`Amount must be between 1 and ${GET_LIMIT}`);
    }
    if (request.currentServerOnly === false) return { limit };
    if (!request.serverId) {
        throw new QuoteValidationError('Server-only quotes can only be requested from inside a server.');
    }
    return { limit, serverId: request.serverId };
}

/** the operations commands depend on; QuoteService implements them */
export type QuoteOperations = Pick<QuoteService, 'create' | 'recent' | 'random'>;

export interface QuoteRequest {
    /** the server the request came from; null outside a server */
    serverId: string | null;
    /** defaults to 1 */
    amount?: number | null;
    /** defaults to true */
    currentServerOnly?: boolean | null;
}
