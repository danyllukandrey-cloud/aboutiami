FROM node:22-alpine AS base
RUN corepack enable
WORKDIR /app

# Dependencies (cached while the lockfile is unchanged)
FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

# One-off jobs: database migrations
FROM deps AS tools
COPY drizzle.config.ts ./
COPY drizzle ./drizzle
CMD ["pnpm", "db:migrate"]

# Production build
FROM deps AS build
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
# Build-time placeholder so Better Auth doesn't complain while pages prerender;
# this stage is discarded, the runtime gets the real secret from .env.prod.
RUN BETTER_AUTH_SECRET=build-time-placeholder-not-used-at-runtime pnpm build

# Runtime: standalone server only, non-root
FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
RUN addgroup -S app && adduser -S app -G app
COPY --from=build --chown=app:app /app/public ./public
COPY --from=build --chown=app:app /app/.next/standalone ./
COPY --from=build --chown=app:app /app/.next/static ./.next/static
USER app
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --retries=5 \
  CMD wget -qO- http://127.0.0.1:3000/api/health || exit 1
CMD ["node", "server.js"]
