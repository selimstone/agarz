FROM node:22-alpine AS base
WORKDIR /app
RUN corepack enable
COPY . .
RUN pnpm install --no-frozen-lockfile
RUN pnpm --filter @agarz/web build
ENV NODE_ENV=production
EXPOSE 3000
CMD ["pnpm", "--filter", "@agarz/web", "start"]
