# CLAUDE.md

# Project: BongBot-Quote

## Project Description

A Discord Bot built on NodeJS in TypeScript for Pterodactyl server management. Shared infrastructure (helpers, loggers, config, responses) lives in the `@pookiesoft/bongbot-core` package.

## Tech Stack:

- Bot: TypeScript
- Database: SQLite
- Testing: Vitest (`@vitest/coverage-v8`), MSW
- Core Library: @pookiesoft/bongbot-core

## Code Conventions

- 4-space indentation
- PascalCase for class declarations
- snake_case preferred for file names and bot input variables
- camelCase for code variables and functions
- Functional components with Object-Orientated design where appropriate for code re-usabilities, e.g. separating database interactions from implementation for re-usability.
- Early return statements should be used to prevent nesting, e.g. instead of `if (condition) { ...logic }`, do `if (condition) { return; } ...logic`. Create helper functions if necessary to facilitate this.
- Files should be structured according to the following design implementation:
    - import statements
    - constant declarations
    - "main" function/export
    - helper functions, in the order that they appear
    - interface declarations

## Project Structure

- /src - Main source code
    - /commands - Slash commands
    - /helpers - Ptero-specific helpers (database.ts)
    - /services - Ptero-specific services (databasePool.ts)
- tests - Test Files
- data - .db files for SQLite usage (data folder is in gitignore and shouldn't be committed)

## Shared Code (bongbot-core)

The following are imported from `@pookiesoft/bongbot-core` and should NOT be duplicated locally:

- `Caller` - HTTP client wrapper with SSRF protection
- `buildError`, `buildUnknownError` - Standardized error response formatting
- `EMBED_BUILDER` - Discord embed construction utilities
- `LOGGER` - Logging service (DefaultLogger, BunLogger + FileLogger)
- `generateCard` - GitHub info card embed generator
- `validateRequiredConfig` - Config validation utility
- `ExtendedClient`, `Logger` - TypeScript interfaces

## Important Notes

- API calls should use `Caller` from `@pookiesoft/bongbot-core`
- New components should have an accompanying test file and aim for 100% coverage
- Dependency Injection should be used to reduce individual complexity

## Test-Driven Development (Mandatory)

All code changes MUST strictly follow TDD using the Red-Green-Refactor cycle. No exceptions for "small" or "trivial" changes.

1. **Red** - Write a failing test first that describes the desired behaviour. Run it and confirm it fails for the expected reason (not a syntax/import error) before writing any production code.
2. **Green** - Write the minimum production code needed to make the failing test pass. Do not add untested behaviour, speculative features, or extra branches.
3. **Refactor** - With all tests green, clean up the code and tests while keeping the full suite passing. Re-run tests after every refactor.

Rules:

- Never write or modify production code in `src/` without a failing test that requires the change.
- Work in small increments: one behaviour per Red-Green-Refactor cycle.
- Bug fixes start with a test that reproduces the bug and fails before the fix is applied.
- Do not delete, skip (`.skip`, `.todo`), or weaken existing tests to make a change pass. If a test is genuinely wrong, fix the test as its own explicit step and explain why.
- Run the relevant test file after each step, and run the full suite (`npm test`) before considering a task complete. Coverage must not decrease.
- When reporting work, state the test(s) written, that they were observed failing, and that they now pass.
- Once a Red - Green - Refactor cycle is complete, commit that increment.
- Negative paths must be explicitly tested. If a branch is unreachable, ask "why". If it is truly unreachable, remove it.

## Build and Development Commands

```bash
# Build for production (minified)
npm run build

# Build for dev (requires docker)
npm run dev

# Run all tests with coverage
npm test

# Run a single test file
npx vitest run tests/commands/quotedb/master.test.ts

# Run tests matching a pattern
npx vitest run -t "should return"

# Watch mode
npx vitest
```

### Entry Point and Bot Lifecycle

`src/index.ts` bootstraps the bot:

1. Calls the BongBot Core startup handler
2. Adds a message handler to the bot to handle replies.

### Command Structure

Commands follow a consistent pattern with required exports:

- `data`: SlashCommandBuilder definition
- `execute(interaction, bot)`: Main handler for slash commands
- `fullDesc`: Object with `description` and `options` for the help command

Commands are registered in `src/commands/buildCommands.ts` - add new commands to the `commandsArray`.
They are passed to the commandBuilder helper from bongbot-core.

### Subcommand Pattern (Quotes)

Complex features use a master command with subcommands. See `src/commands/quotedb/master.ts`:

- Master file defines the SlashCommandBuilder with `.addSubcommand()`
- Subcommands are simple and use an API layer class to interact with quotedb
- Master's `execute()` routes to subcommand handlers via switch statement
  This is a new structure that is expected to be the standard structure going forward for when multiple commands interact with a system.

### Testing Setup

Tests use **Vitest** (not Jest; the project migrated away from Jest) with MSW for HTTP mocking. Configuration lives in `vitest.config.ts`:

- `tests/setup.ts`: Global MSW server lifecycle (listen/reset/close) and a `better-sqlite3` mock for bongbot-core's logger
- `tests/mocks/server.ts`: MSW server instance
- `tests/mocks/handlers.ts`: Default HTTP handlers
- `tests/mocks/bun_sqlite.ts`: Stand-in for `bun:sqlite`, aliased in only when tests run under Node

Vitest conventions:

- Import test APIs explicitly from `vitest` (`import { vi, describe, it, expect } from 'vitest'`); globals are not enabled. Do not use `jest.*` or `@jest/globals`.
- Mock modules with `vi.doMock(path, factory)` followed by `await import(...)` of the module under test, or with hoisted `vi.mock` plus `vi.hoisted` for shared mock state.
- Mocks used with `new` need `function` implementations (`mockImplementation(function () { ... })`); arrow functions cannot be constructed.
- `clearMocks` is disabled (matching Jest's default): call history persists across tests until a test clears it, so call `vi.clearAllMocks()` in `beforeEach` where needed.
- Use `vi.useFakeTimers()` for time-dependent tests.
- Storage tests use real temporary SQLite databases (`node:sqlite`), not mocks.
- The suite must pass under both Node (latest LTS) and Bun: `bun run test` runs Vitest under Bun when no `node` binary is present.
- `npm test` writes `coverage/coverage-summary.json`, `coverage/lcov.info` and `test-results/junit.xml`, which the shared CI reads. Keep those reporters when changing the config.
