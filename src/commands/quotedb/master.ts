import { SlashCommandBuilder, InteractionContextType } from 'discord.js';
import { buildError, buildUnknownError } from '@pookiesoft/bongbot-core';
import QuoteBuilder from './shared/quote_builder.js';
import { GET_LIMIT } from '../../services/quote_service.js';
import type { SlashCommandSubcommandBuilder, ChatInputCommandInteraction, Message } from 'discord.js';
import type { ExtendedClient } from '@pookiesoft/bongbot-core';
import type { QuoteOperations } from '../../services/quote_service.js';
import type { Quote } from '../../providers/quote_provider.js';

const EMPTY_REPLY_MESSAGE = "The message you replied to is empty or I can't access it.";

/** build the /quote command around an injected QuoteService (constructed once at startup) */
export function createQuoteCommand(service: QuoteOperations) {
    return {
        data: buildCommandData(),

        async execute(interaction: ChatInputCommandInteraction, client: ExtendedClient) {
            try {
                return await handleSubcommand(service, interaction, client);
            } catch (error) {
                return await buildError(interaction, error);
            }
        },

        async executeReply(message: Message, client: ExtendedClient) {
            try {
                const repliedTo = await message.fetchReference();
                if (!repliedTo?.content) return EMPTY_REPLY_MESSAGE;
                const quote = await service.create({
                    text: repliedTo.content,
                    author: repliedTo.member?.displayName ?? repliedTo.author.username,
                    serverId: repliedTo.guildId ?? null,
                    channelId: repliedTo.channelId,
                    sourceMessageId: repliedTo.id,
                    authorUserId: repliedTo.author.id,
                    submittedByUserId: message.author.id,
                });
                return renderCreated(quote, client);
            } catch (error) {
                return await buildUnknownError(error);
            }
        },

        fullDesc: {
            description: 'Create and retrieve quotes!',
            options: [
                {
                    name: 'create',
                    description: 'Create a new quote with the specified content and author',
                },
                {
                    name: 'recent',
                    description: `List the most recently recorded quotes. Up to ${GET_LIMIT} quotes will be shown at a time.`,
                },
                {
                    name: 'random',
                    description: `View a random selection of quotes. Up to ${GET_LIMIT} quotes will be shown at a time.`,
                },
            ],
        },
    };
}

function buildCommandData() {
    return new SlashCommandBuilder()
        .setName('quote')
        .setDescription('Create and retrieve quotes')
        .setContexts(InteractionContextType.Guild)
        .addSubcommand((subcommand) =>
            subcommand
                .setName('create')
                .setDescription('Create a new quote with the specified content and author')
                .addStringOption((option) =>
                    option.setName('quote').setDescription('The content of the quote').setRequired(true)
                )
                .addStringOption((option) =>
                    option.setName('author').setDescription('The author of the quote').setRequired(true)
                )
        )
        .addSubcommand((subcommand) =>
            addRetrievalOptions(
                subcommand
                    .setName('recent')
                    .setDescription(`List the most recently recorded quotes. Up to ${GET_LIMIT} quotes at a time.`)
            )
        )
        .addSubcommand((subcommand) =>
            addRetrievalOptions(
                subcommand.setName('random').setDescription(`View random quotes. Up to ${GET_LIMIT} quotes at a time.`)
            )
        );
}

function addRetrievalOptions(subcommand: SlashCommandSubcommandBuilder) {
    return subcommand
        .addIntegerOption((option) =>
            option
                .setName('amount')
                .setDescription(`The amount of quotes to show (max: ${GET_LIMIT})`)
                .setRequired(false)
        )
        .addBooleanOption((option) =>
            option
                .setName('current_server_only')
                .setDescription('Only show quotes from this server (default: true)')
                .setRequired(false)
        );
}

async function handleSubcommand(
    service: QuoteOperations,
    interaction: ChatInputCommandInteraction,
    client: ExtendedClient
) {
    const subcommand = interaction.options.getSubcommand();
    switch (subcommand) {
        case 'create':
            return renderCreated(
                await service.create({
                    text: interaction.options.getString('quote', true),
                    author: interaction.options.getString('author', true),
                    serverId: interaction.guildId,
                    channelId: interaction.channelId,
                    submittedByUserId: interaction.user.id,
                }),
                client
            );
        case 'recent':
        case 'random':
            return await handleRetrieval(service, subcommand, interaction, client);
        default:
            return {
                content: 'Unknown subcommand',
                ephemeral: true,
            };
    }
}

function renderCreated(quote: Quote, client: ExtendedClient) {
    return new QuoteBuilder().setTitle('New Quote Created').addQuotes([quote]).build(client);
}

async function handleRetrieval(
    service: QuoteOperations,
    subcommand: 'recent' | 'random',
    interaction: ChatInputCommandInteraction,
    client: ExtendedClient
) {
    const quotes = await service[subcommand]({
        serverId: interaction.guildId,
        amount: interaction.options.getInteger('amount'),
        currentServerOnly: interaction.options.getBoolean('current_server_only'),
    });
    if (quotes.length === 0) return await buildError(interaction, new Error('No quotes found.'));
    const title = `${subcommand === 'random' ? 'Random' : 'Recent'} Quote${quotes.length > 1 ? 's' : ''}`;
    return new QuoteBuilder().setTitle(title).addQuotes(quotes).build(client);
}
