// ============================================================================
// Database / Prisma connection-pooling configuration (Task 80)
// ============================================================================
// Centralises how PrismaClient instances are created so the whole application
// shares one tuned connection pool and (optionally) routes heavy reads to a
// read replica.
//
// Prisma's query engine owns an internal connection pool. Its two primary
// knobs are exposed through query-string parameters on the connection URL:
//
//   • connection_limit — max simultaneous DB connections held by this client.
//   • pool_timeout     — seconds to wait for a free connection before P2024.
//   • connect_timeout  — seconds to wait for the initial TCP/handshake.
//
// We append these here from `config.database` so they are applied uniformly,
// instead of being hand-encoded in DATABASE_URL.
// ============================================================================

import { PrismaClient, Prisma } from "@prisma/client";
import { config } from "./index";
import { logger } from "../utils/logger";

/**
 * Append pooling parameters to a Postgres connection string.
 *
 * Existing query params on the URL are preserved; pooling params are only
 * added when not already present (an explicit value in DATABASE_URL wins).
 *
 * When `usePgBouncer` is enabled we intentionally DO NOT set connection_limit
 * (the external pooler owns sizing) and add `pgbouncer=true` so Prisma disables
 * prepared statements, which are incompatible with transaction-mode pooling.
 */
export function buildPooledDatabaseUrl(
  rawUrl: string = config.database.url
): string {
  if (!rawUrl) return rawUrl;

  // Only Postgres URLs are tuned here; pass anything else through untouched.
  const isPostgres =
    rawUrl.startsWith("postgres://") || rawUrl.startsWith("postgresql://");
  if (!isPostgres) return rawUrl;

  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    // Malformed URL — return as-is and let Prisma surface the error.
    return rawUrl;
  }

  const setIfAbsent = (key: string, value: string) => {
    if (!url.searchParams.has(key)) url.searchParams.set(key, value);
  };

  if (config.database.usePgBouncer) {
    // Behind PgBouncer (transaction mode) / Prisma Accelerate: let the external
    // pooler own connection sizing and disable prepared statements.
    setIfAbsent("pgbouncer", "true");
    setIfAbsent("pool_timeout", String(config.database.poolTimeoutSeconds));
    setIfAbsent("connect_timeout", String(config.database.connectTimeoutSeconds));
  } else {
    setIfAbsent("connection_limit", String(config.database.connectionLimit));
    setIfAbsent("pool_timeout", String(config.database.poolTimeoutSeconds));
    setIfAbsent("connect_timeout", String(config.database.connectTimeoutSeconds));
  }

  return url.toString();
}

/** Prisma log levels enabled based on config (query timing in dev). */
function prismaLogConfig(): Prisma.LogLevel[] {
  const levels: Prisma.LogLevel[] = ["warn", "error"];
  if (config.database.logQueries) levels.unshift("query");
  return levels;
}

/**
 * Create a PrismaClient bound to the pooled PRIMARY connection.
 *
 * This is the canonical way to construct the client across the app; it ensures
 * the tuned pool settings and consistent logging are always applied.
 */
export function createPrismaClient(): PrismaClient {
  const url = buildPooledDatabaseUrl();
  const client = new PrismaClient({
    datasources: { db: { url } },
    log: prismaLogConfig(),
  });
  return client;
}

/**
 * Create a PrismaClient bound to the READ REPLICA, when one is configured.
 *
 * Returns `null` when no replica URL is set so callers can transparently fall
 * back to the primary client for reads. Heavy read-only workloads (analytics,
 * admin list views, the Postgres search fallback) can prefer this client.
 *
 * NOTE: the replica is eventually-consistent. Never read-after-write critical
 * state (e.g. a freshly-created booking inside the same request) from it.
 */
export function createReadReplicaClient(): PrismaClient | null {
  const replicaUrl = config.database.readReplicaUrl;
  if (!replicaUrl) return null;

  const url = buildPooledDatabaseUrl(replicaUrl);
  logger.info("Read replica configured - routing heavy reads to replica");
  return new PrismaClient({
    datasources: { db: { url } },
    log: prismaLogConfig(),
  });
}
