FROM node:22-alpine AS build
WORKDIR /app
RUN corepack enable && corepack prepare pnpm@9.15.0 --activate
COPY . .
RUN pnpm install --frozen-lockfile --filter @agarz/game-server...
RUN pnpm --filter @agarz/database build
RUN pnpm --filter @agarz/game-core build
RUN pnpm --filter @agarz/protocol build
RUN pnpm --filter @agarz/game-server build
RUN pnpm --filter @agarz/game-server deploy --prod /prod

FROM node:22-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build --chown=node:node /prod ./
USER node
EXPOSE 4000
CMD ["node_modules/.bin/tsx", "dist/index.js"]
