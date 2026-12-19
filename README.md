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

## Use in a Composite Bot

Register the `quotedb` export like any other BongBot microbot command. It opens the database at `QUOTE_DATABASE_PATH` (default `./data/quotes.db`) on first use:

```ts
import { quotedb } from '@pookiesoft/bongbot-quote';

commands.push(quotedb);
```

To set the database path in code, or to close storage on shutdown, use `createQuoteModule`:

```ts
import { createQuoteModule } from '@pookiesoft/bongbot-quote';

const quotes = await createQuoteModule({ databasePath: './data/quotes.db' });
commands.push(quotes.command);
// on shutdown
await quotes.close();
```

The SQLite driver is picked at runtime: `bun:sqlite` under Bun, `node:sqlite` under Node (>= 24). No native add-ons are needed.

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
