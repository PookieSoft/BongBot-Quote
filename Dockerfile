FROM oven/bun:1 AS builder

WORKDIR /app

COPY ./src /app/src
COPY ./package.json /app/package.json
COPY ./tsconfig.json /app/tsconfig.json
COPY ./bunfig.toml /app/bunfig.toml

RUN --mount=type=secret,id=NODE_AUTH_TOKEN \
    export NODE_AUTH_TOKEN=$(cat /run/secrets/NODE_AUTH_TOKEN) && bun install --ignore-scripts

RUN mkdir -p /app/logs /app/data
RUN bun build src/standalone.ts --outdir dist --minify --target bun --sourcemap

FROM oven/bun:1-distroless AS release

WORKDIR /app

COPY --from=builder /app/dist /app/dist
COPY --from=builder /app/node_modules/@pookiesoft/bongbot-core/dist/responses /app/dist/responses
COPY --from=builder /app/logs /app/logs
# SQLite quote storage (QUOTE_DATABASE_PATH defaults to ./data/quotes.db); mount a volume here to persist quotes
COPY --from=builder /app/data /app/data

CMD ["run", "--no-deprecation", "--enable-source-maps", "dist/standalone.js"]