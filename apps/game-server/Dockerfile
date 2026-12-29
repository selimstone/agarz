FROM node:22-alpine AS build
WORKDIR /app
RUN corepack enable && corepack prepare pnpm@9.15.0 --activate
COPY . .
RUN pnpm install --frozen-lockfile
RUN pnpm --filter @agarz/database build
RUN pnpm --filter @agarz/game-core build
RUN pnpm --filter @agarz/protocol build
RUN pnpm --filter @agarz/game-server build

FROM node:22-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/package.json ./package.json
COPY --from=build --chown=node:node /app/pnpm-workspace.yaml ./pnpm-workspace.yaml
COPY --from=build --chown=node:node /app/apps/game-server/package.json ./apps/game-server/package.json
COPY --from=build --chown=node:node /app/apps/game-server/dist ./apps/game-server/dist
COPY --from=build --chown=node:node /app/packages/database/package.json ./packages/database/package.json
COPY --from=build --chown=node:node /app/packages/database/dist ./packages/database/dist
COPY --from=build --chown=node:node /app/packages/database/src ./packages/database/src
COPY --from=build --chown=node:node /app/packages/game-core/package.json ./packages/game-core/package.json
COPY --from=build --chown=node:node /app/packages/game-core/src ./packages/game-core/src
COPY --from=build --chown=node:node /app/packages/protocol/package.json ./packages/protocol/package.json
COPY --from=build --chown=node:node /app/packages/protocol/src ./packages/protocol/src
USER node
EXPOSE 4000
CMD ["node_modules/.bin/tsx", "apps/game-server/dist/index.js"]
