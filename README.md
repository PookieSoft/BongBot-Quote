# BongBot-Quote

![Build Status](https://img.shields.io/github/actions/workflow/status/PookieSoft/BongBot-Quote/deploy.yml?label=Production%20Deploy&logo=github)
![Coverage](https://codecov.io/gh/PookieSoft/BongBot-Quote/branch/main/graph/badge.svg)
![License](https://img.shields.io/github/license/PookieSoft/BongBot-Quote?v=2)
![Node Version](https://img.shields.io/badge/node-%3E%3D24.0.0-brightgreen?logo=node.js)

Welcome to BongBot-Quote! 🤖

BongBot-Quote is a microservice in the BongBot ecosystem that stores and retrieves quotes via a Discord bot. Quotes are kept in a local SQLite database behind a storage-agnostic `QuoteProvider` interface.

## Features

- **Quote Creation**: Create quotes with `/quote create`, or by replying to a message and mentioning the bot
- **Quote Retrieval**: Retrieve up to 10 recent or random quotes, from the current server (default) or every server

## Quick Start with Docker

### Prerequisites

- [Docker](https://www.docker.com/get-started) installed on your system
- A Discord Bot Token (see [Discord Developer Portal](https://discord.com/developers/applications))

### Running the Bot

1. **Clone the repository**:

    ```bash
    git clone https://github.com/PookieSoft/BongBot-Quote.git
    cd BongBot-Quote
    ```

2. **Configure environment variables**:
   Copy the example environment file and update it with your credentials:

    ```bash
    cp .env.example .env
    ```

    Edit `.env` and add your Discord bot token and other API keys:

    ```env
    DISCORD_API_KEY=your_discord_bot_token_here
    DISCORD_CHANNEL_ID=your_channel_id_here
    # Add other API keys as needed
    ```

3. **Run with Docker**:

    ```bash
    # Build and run the container
    docker build --secret id=NODE_AUTH_TOKEN,env=NODE_AUTH_TOKEN -t bongbot-quote .
    docker run --env-file .env --volume ./logs:/app/logs --volume ./data:/app/data bongbot-quote
    ```

    Or use the pre-built image:

    ```bash
    # Dev Build
    docker run --env-file .env --volume ./logs:/app/logs --volume ./data:/app/data mirasi/bongbot-quote-develop:latest
    ```

    ```bash
    # Release Build
    docker run --env-file .env --volume ./logs:/app/logs --volume ./data:/app/data mirasi/bongbot-quote:latest
    ```

    **It is recommended you use docker for local development.**

## Environment Configuration

| Variable              | Required | Description                                               |
| --------------------- | -------- | --------------------------------------------------------- |
| `DISCORD_API_KEY`     | ✅       | Your Discord bot token                                    |
| `DISCORD_BOT_USER_ID` | ✅       | Your Discord Bot User Id for detecting replies to the bot |
| `DISCORD_CHANNEL_ID`  | ❌       | Default channel ID for info card on bot launch            |
| `QUOTE_DATABASE_PATH` | ❌       | SQLite file location (default `./data/quotes.db`)         |

## Available Commands

- `/quote` - Server-only command with the following subcommands:
    - `create` - Create a new quote (text up to 250 characters, author up to 100)
    - `recent` - Get up to 10 recent quotes (`amount`, `current-server-only`)
    - `random` - Get up to 10 random quotes (`amount`, `current-server-only`)
- Reply to a message and mention the bot (with no other text) to quote that message.

`current-server-only` defaults to `true`. Every quote records the server it was created in; set the option to `false` to include quotes from all servers.

## Quote Storage

Quotes are stored in SQLite at `QUOTE_DATABASE_PATH` (`/app/data/quotes.db` in the container). The schema is versioned with `PRAGMA user_version` and migrated automatically at startup. A database newer than the running build is refused, not downgraded.

Mount `/app/data` as a volume or quotes are lost when the container is replaced. SQLite suits a single bot deployment with a local volume. Do not share one database file between several hosts or bot instances.

### Backup and restore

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

## Composite Bot Usage

Register the `quotedb` export like any other BongBot microbot command. It opens the database at `QUOTE_DATABASE_PATH` (default `./data/quotes.db`) on first use:

```ts
import { quotedb } from '@pookiesoft/bongbot-quote';

commands.push(quotedb);
```

To set the database path in code, or to close storage on shutdown, use `createQuoteModule` instead:

```ts
import { createQuoteModule } from '@pookiesoft/bongbot-quote';

const quotes = await createQuoteModule({ databasePath: './data/quotes.db' });
commands.push(quotes.command);
// on shutdown
await quotes.close();
```

The SQLite driver is chosen at runtime: `bun:sqlite` under Bun and `node:sqlite` under Node (>= 24). No native add-ons are needed.

## Local Development Setup

This project uses `@pookiesoft/bongbot-core` from GitHub Packages (private). You'll need a GitHub Personal Access Token to install dependencies.

1. **Create a GitHub Classic PAT**:
    - Go to **GitHub Settings > Developer settings > Personal access tokens > Tokens (classic)**
    - Generate a new token with the `read:packages` scope
    - Ensure the token is authorized for the **PookieSoft** organization

2. **Set the token in your environment**:

    ```bash
    echo 'export NODE_AUTH_TOKEN=ghp_yourTokenHere' >> ~/.bashrc
    source ~/.bashrc
    ```

3. **Install dependencies**:

    ```bash
    npm install
    ```

4. **Build and run locally with Docker**:
    ```bash
    docker build --secret id=NODE_AUTH_TOKEN,env=NODE_AUTH_TOKEN -t bongbot-Quote .
    docker run --env-file .env --volume ./data:/app/data --volume ./logs:/app/logs bongbot-Quote
    ```

## Contributing

1. Fork the repository
2. Create a feature branch: `git checkout -b feature-name`
3. Make your changes and add tests
4. Run tests: `npm test`
5. Commit your changes: `git commit -am 'Add feature'`
6. Push to the branch: `git push origin feature-name`
7. Submit a pull request

## Testing

The bot includes comprehensive test coverage using Jest:

```bash
# Run all tests
npm test

# Run tests with coverage report
npm test -- --coverage

# Run specific test file
npm test -- tests/providers/sqlite_quote_provider.test.ts
```

## License

This project is open source and available under the [MIT License](LICENSE).
