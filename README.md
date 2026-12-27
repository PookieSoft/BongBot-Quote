# BongBot-Quote

![Build Status](https://img.shields.io/github/actions/workflow/status/PookieSoft/BongBot-Quote/deploy.yml?label=Production%20Deploy&logo=github)
![Coverage](https://codecov.io/gh/PookieSoft/BongBot-Quote/branch/main/graph/badge.svg)
![License](https://img.shields.io/github/license/PookieSoft/BongBot-Quote?v=2)
![Node Version](https://img.shields.io/badge/node-%3E%3D24.0.0-brightgreen?logo=node.js)

A Discord bot that saves and shows quotes. It is a microservice in the BongBot ecosystem. Quotes are stored in a local SQLite database behind a storage-agnostic `QuoteProvider` interface.

- Create a quote with `/quote create`, or reply to a message and mention the bot.
- Show up to 10 recent or random quotes, from this server (default) or all servers.

## Run with Docker

You need [Docker](https://www.docker.com/get-started) and a Discord bot token from the [Discord Developer Portal](https://discord.com/developers/applications).

1. Clone the repository:

    ```bash
    git clone https://github.com/PookieSoft/BongBot-Quote.git
    cd BongBot-Quote
    ```

2. Create a `.env` file (see [Environment Variables](#environment-variables)):

    ```env
    DISCORD_API_KEY=your_discord_bot_token_here
    DISCORD_CHANNEL_ID=your_channel_id_here
    ```

3. Build and run the container:

    ```bash
    # Build and run the container
    docker build --secret id=NODE_AUTH_TOKEN,env=NODE_AUTH_TOKEN -t bongbot-quote .
    docker run --env-file .env --volume ./logs:/app/logs --volume ./data:/app/data bongbot-quote
    ```

    Or use a pre-built image:

    ```bash
    # Dev Build
    docker run --env-file .env --volume ./logs:/app/logs --volume ./data:/app/data mirasi/bongbot-quote-develop:latest
    ```

    ```bash
    # Release Build
    docker run --env-file .env --volume ./logs:/app/logs --volume ./data:/app/data mirasi/bongbot-quote:latest
    ```

Use Docker for local development too.

## Environment Variables

| Variable              | Required | Description                                       |
| --------------------- | -------- | ------------------------------------------------- |
| `DISCORD_API_KEY`     | ✅       | Your Discord bot token                            |
| `DISCORD_CHANNEL_ID`  | ❌       | Default channel ID for info card on bot launch    |
| `QUOTE_DATABASE_PATH` | ❌       | SQLite file location (default `./data/quotes.db`) |

## Commands

`/quote` works only in servers. It has three subcommands:

- `create` - Create a quote. Text is up to 250 characters, author up to 100.
- `recent` - Show up to 10 recent quotes. Options: `amount`, `current_server_only`.
- `random` - Show up to 10 random quotes. Options: `amount`, `current_server_only`.

To quote a message, reply to it and mention the bot with no other text.

Each quote records the server it was created in. `current_server_only` defaults to `true`; set it to `false` to include quotes from all servers.

## Quote Storage

Quotes are stored in SQLite at `QUOTE_DATABASE_PATH` (`/app/data/quotes.db` in the container).

**Mount `/app/data` as a volume, or quotes are lost when the container is replaced.**

- The schema is versioned with `PRAGMA user_version` and migrates automatically at startup.
- The bot refuses a database newer than its own build. It does not downgrade it.
- SQLite suits one bot with a local volume. Do not share a database file between hosts or bot instances.

### Back Up and Restore

```bash
# Consistent online backup (requires the sqlite3 CLI on the host)
sqlite3 /etc/bongbot/quote-data/quotes.db ".backup '/path/to/backups/quotes-$(date +%F).db'"

# Or stop the bot and copy the file
sudo systemctl stop bongbot-quote
cp /etc/bongbot/quote-data/quotes.db /path/to/backups/
sudo systemctl start bongbot-quote

# Restore: stop the bot, replace the file, start the bot
sudo systemctl stop bongbot-quote
cp /path/to/backups/quotes-YYYY-MM-DD.db /etc/bongbot/quote-data/quotes.db
sudo systemctl start bongbot-quote
```

## Use in Your Own Bot

Any discord.js bot can run `/quote` alongside its own commands. It needs Node 24 or later, or Bun 1.4 or later. You only import `@pookiesoft/bongbot-quote`: the BongBot code it uses is bundled into the package.

### 1. Install the Package

The package is on GitHub Packages. Add this `.npmrc` to your bot, and set `NODE_AUTH_TOKEN` to a token with `read:packages` (see [Local Development](#local-development)):

```ini
@pookiesoft:registry=https://npm.pkg.github.com
//npm.pkg.github.com/:_authToken=${NODE_AUTH_TOKEN}
```

```bash
npm install @pookiesoft/bongbot-quote discord.js@14
```

`discord.js` 14 is a peer dependency, so your bot must install it itself.

### 2. Register the Command with Discord

The `quotedb` export is a ready-made command. It opens the database at `QUOTE_DATABASE_PATH` (default `./data/quotes.db`) on first use.

Its `data` is a `SlashCommandBuilder`. Send it to Discord with the rest of your commands:

```ts
import { REST, Routes } from 'discord.js';
import { quotedb } from '@pookiesoft/bongbot-quote';

const rest = new REST().setToken(process.env.DISCORD_TOKEN!);
await rest.put(Routes.applicationCommands(process.env.DISCORD_CLIENT_ID!), {
    body: [quotedb.data.toJSON() /* ...your other commands */],
});
```

The command is named `quote` and only works in servers, not in DMs.

### 3. Handle the Slash Command

`execute(interaction, client)` does not reply. It returns a reply payload, which your bot sends:

```ts
import { Client, Events, GatewayIntentBits } from 'discord.js';
import type { InteractionReplyOptions } from 'discord.js';
import { quotedb } from '@pookiesoft/bongbot-quote';

type QuoteClient = Parameters<typeof quotedb.execute>[1];

const client = new Client({ intents: [GatewayIntentBits.Guilds] });
const quoteClient = client as unknown as QuoteClient;

client.on(Events.InteractionCreate, async (interaction) => {
    if (!interaction.isChatInputCommand() || interaction.commandName !== 'quote') return;
    const response = await quotedb.execute(interaction, quoteClient);
    await interaction.reply(response as InteractionReplyOptions);
});

await client.login(process.env.DISCORD_TOKEN);
```

- **`execute` never throws.** A failed command returns an ephemeral error embed, flagged `isError: true` (discord.js ignores that key).
- **TypeScript needs the two casts above.** The command's types expect BongBot's extended client, but it only reads `client.user` (for the embed footer), so a plain discord.js `Client` works at runtime. The error payload's `flags` type also differs from discord.js's reply options.

### 4. Quote by Reply (Optional)

To let users quote a message by replying to it and mentioning the bot, add a message handler that calls `executeReply(message, client)`. Like `execute`, it returns a payload and never throws.

It needs the `GuildMessages` and `MessageContent` intents, and Message Content enabled for your bot in the Discord Developer Portal. `quoteClient` is the cast client from step 3; import `MessageReplyOptions` from `discord.js`:

```ts
const client = new Client({
    intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent],
});

client.on(Events.MessageCreate, async (message) => {
    if (message.author.bot || !message.reference || !message.mentions.users.has(client.user!.id)) return;
    const content = message.content.replace(new RegExp(`<@!?${client.user!.id}>`, 'g'), '').trim();
    if (content) return; // a mention with text belongs to your other features
    const response = await quotedb.executeReply(message, quoteClient);
    await message.reply(response as string | MessageReplyOptions);
});
```

If the replied-to message is empty or unreadable, `executeReply` returns a plain string, which `message.reply` also accepts.

### 5. Choose the Database Path (Optional)

`quotedb` reads its path from `QUOTE_DATABASE_PATH`. To set the path in code, use `createQuoteModule` instead:

```ts
import { createQuoteModule } from '@pookiesoft/bongbot-quote';

const quotes = await createQuoteModule({ databasePath: './data/quotes.db' });
// use quotes.command in place of quotedb: same data, execute and executeReply
```

Either way, the database closes by itself when the process receives `SIGINT` or `SIGTERM`. Opening it adds a handler for both signals. If your bot has a handler of its own, it still decides when to exit. If it has none, the process exits once the database is closed.

Quotes are stored with `node:sqlite`, which is built into Node and Bun, so you do not need a native add-on.

### 6. Choose the Error Images (Optional)

Error messages attach a random picture. **You can skip this step:** the package comes with its own pictures.

To use your own, put them in `dist/responses`, in the folder your bot runs from. They replace the package's pictures.

If you bundle your bot into one file, the package's pictures are not in the bundle, and errors are sent without one. To keep them, copy them over:

```bash
mkdir -p dist/responses
cp -r node_modules/@pookiesoft/bongbot-quote/dist/responses/. dist/responses/
```

### 7. Keep the Database on a Volume

Quotes are stored in a SQLite file inside your bot, at `QUOTE_DATABASE_PATH`. A relative path is resolved from the bot's working directory.

**Mount that directory as a persistent volume, or quotes are lost when your bot's container is replaced.** For a container with working directory `/app`, mount `/app/data`. See [Quote Storage](#quote-storage) for backups.

### Upgrading from the QuoteDB API

Older versions stored quotes through the QuoteDB API.

- Remove `QUOTEDB_API_KEY` and `QUOTEDB_USER_ID` from your bot's environment. They are no longer used.
- Quotes stored in QuoteDB are not copied to SQLite. The new database starts empty.

## Local Development

Dependencies include `@pookiesoft/bongbot-core`, a private GitHub Packages package. You need a GitHub token to install it.

1. Create a GitHub classic personal access token:
    - Go to **GitHub Settings > Developer settings > Personal access tokens > Tokens (classic)**
    - Give it the `read:packages` scope
    - Authorise it for the **PookieSoft** organisation

2. Set the token in your environment:

    ```bash
    echo 'export NODE_AUTH_TOKEN=ghp_yourTokenHere' >> ~/.bashrc
    source ~/.bashrc
    ```

3. Install dependencies:

    ```bash
    npm install
    ```

4. Build and run with Docker, as in [Run with Docker](#run-with-docker) step 3.

## Testing

Tests use Vitest:

```bash
# Run all tests
npm test

# Watch mode
npx vitest

# Run specific test file
npm test -- tests/providers/sqlite_quote_provider.test.ts
```

## Contributing

1. Fork the repository
2. Create a feature branch: `git checkout -b feature-name`
3. Make your changes and add tests
4. Run tests: `npm test`
5. Commit your changes: `git commit -am 'Add feature'`
6. Push to the branch: `git push origin feature-name`
7. Submit a pull request

## Licence

MIT. See [LICENSE](LICENSE).
