import { commandBuilder } from '@pookiesoft/bongbot-core';
import type { ExtendedClient } from '@pookiesoft/bongbot-core';
import type { QuoteModule } from '../quote_module.js';

/** returns the command builder passed to bongbot-core's startup, bound to an already-constructed quote command */
export default function buildCommands(quoteCommand: QuoteModule['command']) {
    return (client: ExtendedClient) => commandBuilder(client, [quoteCommand]);
}
