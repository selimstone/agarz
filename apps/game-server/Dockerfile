FROM node:22-alpine AS base
WORKDIR /app
RUN corepack enable
COPY . .
RUN pnpm install --no-frozen-lockfile
RUN pnpm --filter @agarz/game-server build
ENV NODE_ENV=production
EXPOSE 4000
CMD ["pnpm", "--filter", "@agarz/game-server", "exec", "tsx", "src/index.ts"]
