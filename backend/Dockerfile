# syntax=docker/dockerfile:1
# ---------------------------------------------------------------------------
# Backend API — multi-stage build
# Task 85.2 — Dockerfile for backend (Node.js + Express + TypeScript + Prisma)
# ---------------------------------------------------------------------------

# ---- Stage 1: dependencies -------------------------------------------------
FROM node:20-alpine AS deps
WORKDIR /app
# libc compat is required by some native deps (e.g. sharp, prisma engines).
RUN apk add --no-cache libc6-compat openssl
COPY package.json package-lock.json ./
RUN npm ci

# ---- Stage 2: build --------------------------------------------------------
FROM node:20-alpine AS build
WORKDIR /app
RUN apk add --no-cache libc6-compat openssl
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# Generate the Prisma client, then compile TypeScript to dist/.
RUN npx prisma generate
RUN npm run build
# Drop dev dependencies to keep the runtime image small.
RUN npm prune --omit=dev

# ---- Stage 3: runtime ------------------------------------------------------
FROM node:20-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=4000
RUN apk add --no-cache openssl curl tini

# Run as an unprivileged user.
RUN addgroup -g 1001 -S nodejs && adduser -u 1001 -S nodejs -G nodejs

COPY --from=build --chown=nodejs:nodejs /app/node_modules ./node_modules
COPY --from=build --chown=nodejs:nodejs /app/dist ./dist
COPY --from=build --chown=nodejs:nodejs /app/prisma ./prisma
COPY --from=build --chown=nodejs:nodejs /app/package.json ./package.json

USER nodejs

EXPOSE 4000

# Container-level health check hits the Express /health endpoint.
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
  CMD curl -fsS http://localhost:4000/health || exit 1

# tini handles PID 1 signal forwarding / zombie reaping.
ENTRYPOINT ["/sbin/tini", "--"]
CMD ["node", "dist/index.js"]
