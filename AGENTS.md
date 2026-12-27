# Project: BongBot-Quote

## Project Description

A Discord bot built in TypeScript for creating and retrieving quotes, stored in SQLite. It runs standalone (Bun, in Docker) and is also published as a package that composite bots register under Node. Shared infrastructure (helpers, loggers, config, responses) lives in the `@pookiesoft/bongbot-core` package.

## Tech Stack:

- Bot: TypeScript
- Database: SQLite
- Testing: Vitest (`@vitest/coverage-v8`)
- Core Library: @pookiesoft/bongbot-core

## Code Conventions

Follow the TypeScript conventions in [`.claude/skills/typescript/SKILL.md`](.claude/skills/typescript/SKILL.md): naming and casing (including `snake_case` file names), formatting, file layout order, early returns, `interface` vs `type`, imports, type co-location, constant naming and dependency injection. Read it before writing or reviewing code.

The rules in this file are specific to this project and take precedence over the skill where they are more detailed.

## Project Structure

- `src/` - Main source code
    - `standalone.ts` - Entry point for the standalone bot
    - `index.ts` - Package exports for composite bots
    - `quote_module.ts` - Composition root: opens storage and builds the provider, service and command
    - `commands/` - Slash commands
        - `build_commands.ts` - Builds the command list passed to bongbot-core
        - `quotedb/master.ts` - The `/quote` master command
        - `quotedb/shared/` - Shared command helpers (`quote_builder.ts`)
    - `services/` - Business logic and validation (`quote_service.ts`)
    - `providers/` - Storage: provider contract and types (`types.ts`), SQLite implementation, database opening and errors
- `tests/` - Test files, mirroring the `src/` layout
- `data/` - SQLite `.db` files (in `.gitignore`, never commit)

## Shared Code (bongbot-core)

The following are imported from `@pookiesoft/bongbot-core` and should NOT be duplicated locally:

- `Caller` - HTTP client wrapper with SSRF protection
- `buildError`, `buildUnknownError` - Standardized error response formatting
- `EMBED_BUILDER` - Discord embed construction utilities
- `LOGGER` - Logging service (DefaultLogger, BunLogger + FileLogger)
- `openSqliteDatabase` and the `SqliteDatabase` types - SQLite access under Node and Bun (`src/providers/open_sqlite_database.ts` wraps it to throw `QuoteStorageError`)
- `generateCard` - GitHub info card embed generator
- `validateRequiredConfig` - Config validation utility
- `ExtendedClient`, `Logger` - TypeScript interfaces

## Important Notes

- API calls should use `Caller` from `@pookiesoft/bongbot-core`
- New components should have an accompanying test file and aim for 100% coverage
- Dependency Injection should be used to reduce individual complexity

## Test-Driven Development (Mandatory)

Every change in behaviour MUST strictly follow TDD using the Red-Green-Refactor cycle, however small or trivial it seems.

Tests assert behaviour, not implementation. A change that does not alter behaviour (e.g. re-architecting a service) needs no new failing test. The existing tests must cover the code and pass before and after, without changing what they assert. If coverage is missing, first add tests for the current behaviour.

1. **Red** - Write a failing test first that describes the desired behaviour. Run it and confirm it fails for the expected reason (not a syntax/import error) before writing any production code.
2. **Green** - Write the minimum production code needed to make the failing test pass. Do not add untested behaviour, speculative features, or extra branches.
3. **Refactor** - With all tests green, clean up the code and tests while keeping the full suite passing. Re-run tests after every refactor. Read the whole diff for the cycle, looking for duplication, dead branches, needless types and overlapping tests.

Rules:

- Never change behaviour in `src/` without a failing test that requires the change.
- Work in small increments: one behaviour per Red-Green-Refactor cycle.
- Bug fixes start with a test that reproduces the bug and fails before the fix is applied.
- Do not delete, skip (`.skip`, `.todo`), or weaken existing tests to make a change pass. If a test is genuinely wrong, fix the test as its own explicit step and explain why.
- Run the relevant test file after each step, and run the full suite (`npm test`) before considering a task complete. Coverage must not decrease.
- When reporting work, state the test(s) written, that they were observed failing, and that they now pass.
- Commit each cycle in three steps: the test as one commit, the code that passes it as the second, then a separate `refactor:` commit.
- Every cycle needs its `refactor:` commit. If there is nothing to refactor, add an empty one that says so: `git commit --allow-empty -m "refactor: nothing to refactor in <cycle>"`.
- A PR that changes behaviour without a `refactor:` commit for each cycle will be rejected.
- Negative paths must be explicitly tested. If a branch is unreachable, ask "why". If it is truly unreachable, remove it.

### Final pass: remove verbosity

After complete, validate all code with a sub agent for verbose logic, and refactor away any verbosity as a final pass to ensure minimal code is the final output.

The sub agent gives an unbiased review, because it starts with a fresh context and has this one task.

## Build and Development Commands

```bash
# Build for production (minified)
npm run build

# Build the package for composite bots (ESM bundle + type declarations)
npm run build:lib

# Build and run in Docker for dev (requires docker and NODE_AUTH_TOKEN)
npm run build-dev

# Run all tests with coverage
npm test

# Run a single test file
npx vitest run tests/commands/quotedb/master.test.ts

# Run tests matching a pattern
npx vitest run -t "should return"

# Watch mode
npx vitest

# Format all files with Prettier / check formatting without writing
npm run format
npm run format:check
```

### Entry Point and Bot Lifecycle

`src/standalone.ts` bootstraps the standalone bot:

1. Creates the quote module (`createQuoteModule`), which opens the SQLite database once
2. Calls the BongBot Core startup handler (`basicStart`) with the quote command
3. Adds a message handler so replying to a message and mentioning the bot creates a quote

On `SIGINT` or `SIGTERM`, Core runs the registered cleanup, disconnects and exits. `createQuoteModule` registers its own cleanup with Core's `onShutdown`, so a host bot does not have to close it.

`src/index.ts` is the package entry for composite bots. It exports `quotedb`, a command that opens storage on first use, plus the module, service, provider and types for bots that manage the database themselves.

### Command Structure

Commands follow a consistent pattern with required exports:

- `data`: SlashCommandBuilder definition
- `execute(interaction, bot)`: Main handler for slash commands
- `fullDesc`: Object with `description` and `options` for the help command

Commands are registered in `src/commands/build_commands.ts`, which takes already-constructed commands and passes them to bongbot-core's `commandBuilder`. Add new commands to the array passed there.

### Subcommand Pattern (Quotes)

Complex features use a master command with subcommands. See `src/commands/quotedb/master.ts`:

- Master file defines the SlashCommandBuilder with `.addSubcommand()`
- Subcommands are simple and call `QuoteService` (injected as `QuoteOperations`), which validates input and calls the storage provider
- Master's `execute()` routes to subcommand handlers via switch statement
  This is a new structure that is expected to be the standard structure going forward for when multiple commands interact with a system.

### Testing Setup

Tests use **Vitest** (not Jest; the project migrated away from Jest). Configuration lives in `vitest.config.ts`; there is no global setup file.

- No test currently makes HTTP requests. If one is needed, mock it locally in that test (e.g. add MSW as a dev dependency and create a server in the test file)

Vitest conventions:

- Import test APIs explicitly from `vitest` (`import { vi, describe, it, expect } from 'vitest'`); globals are not enabled. Do not use `jest.*` or `@jest/globals`.
- Mock modules with `vi.doMock(path, factory)` followed by `await import(...)` of the module under test, or with hoisted `vi.mock` plus `vi.hoisted` for shared mock state.
- Mocks used with `new` need `function` implementations (`mockImplementation(function () { ... })`); arrow functions cannot be constructed.
- `clearMocks` is disabled (matching Jest's default): call history persists across tests until a test clears it, so call `vi.clearAllMocks()` in `beforeEach` where needed.
- Use `vi.useFakeTimers()` for time-dependent tests.
- Storage tests use real temporary SQLite databases (`node:sqlite`), not mocks.
- The suite must pass under both Node (latest LTS) and Bun: `bun run test` runs Vitest under Bun when no `node` binary is present.
- `npm test` writes `coverage/coverage-summary.json`, `coverage/lcov.info` and `test-results/junit.xml`, which the shared CI reads. Keep those reporters when changing the config.
