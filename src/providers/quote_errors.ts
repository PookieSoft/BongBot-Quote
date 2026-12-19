/** storage backend is missing, closed, or failed to complete an operation */
export class QuoteStorageError extends Error {
    constructor(message = 'Quote storage is unavailable.', options?: ErrorOptions) {
        super(message, options);
        this.name = 'QuoteStorageError';
    }
}

/** user-supplied input was rejected before reaching storage */
export class QuoteValidationError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'QuoteValidationError';
    }
}
