import { vi, describe, it, expect, beforeEach } from 'vitest';
import type { ExtendedClient } from '@pookiesoft/bongbot-core';

const mockCommandBuilder = vi.fn((_bot: any, commands: any[]) => commands.map((c) => c.data.name));

vi.doMock('@pookiesoft/bongbot-core', () => ({
    commandBuilder: mockCommandBuilder,
}));

const { default: buildCommands } = await import('../../src/commands/build_commands.js');

const quoteCommand = { data: { name: 'quote' } } as any;

describe('buildCommands', () => {
    let mockClient: ExtendedClient;

    beforeEach(() => {
        vi.clearAllMocks();
        mockClient = { commands: new Map() } as unknown as ExtendedClient;
    });

    it('returns a builder that registers the supplied quote command via bongbot-core', () => {
        const builder = buildCommands(quoteCommand);

        const result = builder(mockClient);

        expect(mockCommandBuilder).toHaveBeenCalledWith(mockClient, [quoteCommand]);
        expect(result).toEqual(['quote']);
    });
});
