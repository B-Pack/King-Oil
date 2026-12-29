# Run pnpm build:release at the repository root before building this image.
FROM node:24-bookworm-slim AS dependencies
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/server/package.json ./apps/server/
COPY packages/config/package.json ./packages/config/
COPY packages/engine/package.json ./packages/engine/
COPY packages/protocol/package.json ./packages/protocol/
RUN corepack enable && pnpm --filter @king/server... install --prod --frozen-lockfile

FROM node:24-bookworm-slim
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000 \
    DATABASE_PATH=/app/data/king-oil.sqlite TSX_DISABLE_CACHE=1
WORKDIR /app
COPY --chown=node:node --from=dependencies /app/ ./
# The private simulation is supplied by a read-only runtime mount.
COPY --chown=node:node tsconfig.json ./
COPY --chown=node:node apps/web/dist/ ./apps/web/dist/
RUN test -s apps/web/dist/index.html && test -s apps/web/dist/sw.js
COPY --chown=node:node packages/config/src/ ./packages/config/src/
COPY --chown=node:node packages/engine/src/ ./packages/engine/src/
COPY --chown=node:node packages/protocol/src/ ./packages/protocol/src/
COPY --chown=node:node apps/server/src/ ./apps/server/src/
WORKDIR /app/apps/server
USER node
EXPOSE 3000
CMD ["node", "--import", "tsx", "src/index.ts"]
