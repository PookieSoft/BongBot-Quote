import { setupServer } from 'msw/node';
import { HANDLERS } from './handlers.js';

const server = setupServer(...HANDLERS);

export { server };
