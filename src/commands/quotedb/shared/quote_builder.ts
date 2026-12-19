import { EmbedBuilder, Colors } from 'discord.js';
import type { ExtendedClient } from '@pookiesoft/bongbot-core';
import type { Quote } from '../../../providers/quote_provider.js';

export default class QuoteBuilder {
    private embed: EmbedBuilder;
    constructor() {
        this.embed = new EmbedBuilder();
        return this;
    }

    setTitle(title: string): QuoteBuilder {
        this.embed.setTitle(`📜 ${title}`);
        return this;
    }

    addQuotes(quotes: Pick<Quote, 'text' | 'author'>[]): QuoteBuilder {
        this.embed.addFields(
            quotes.map((quote) => ({
                name: `*"${quote.text}"*`,
                value: `🪶 - ${quote.author}`,
                inline: false,
            }))
        );
        return this;
    }

    build(client: ExtendedClient): { embeds: [EmbedBuilder] } {
        this.embed.setFooter({
            text: 'BongBot • Quotes',
            iconURL: client.user?.displayAvatarURL(),
        });
        this.embed.setTimestamp();
        this.embed.setColor(Colors.Purple);
        return { embeds: [this.embed] };
    }
}
