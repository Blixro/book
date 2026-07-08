import { createClient, RedisClientType } from "redis";
import { config } from "./index";
import { logger } from "../utils/logger";

/**
 * Redis Connection Module
 * --------------------------------------------------------------------------
 * Centralizes creation and lifecycle management of the Redis client used by
 * the application for caching, session storage, and distributed rate limiting.
 *
 * The `node-redis` v4 client maintains a single multiplexed TCP connection and
 * pipelines commands automatically, which removes the need for a manual
 * connection pool in most workloads. For high-throughput scenarios where a
 * pool of independent connections is desired, this module exposes
 * {@link createPooledClients} to spin up N isolated clients.
 *
 * This module is intentionally thin: it owns the *connection*, while the
 * higher level `redisService` and `cacheService` own the *behavior* (get/set,
 * sessions, rate limits, cache invalidation strategies). Keeping the wiring
 * here means there is a single, well-documented place that knows how to talk
 * to the Redis server.
 */

export interface RedisClientOptions {
  /** Connection URL, e.g. redis://localhost:6379 or rediss://host:6380 */
  url?: string;
  /** Maximum reconnection attempts before giving up (default: 10) */
  maxReconnectAttempts?: number;
  /** Upper bound on the exponential reconnect backoff, in ms (default: 3000) */
  maxReconnectDelayMs?: number;
  /** Command timeout in ms (default: 5000) */
  commandTimeoutMs?: number;
  /** Optional logical name used in log output (useful when pooling) */
  name?: string;
}

const DEFAULTS = {
  maxReconnectAttempts: 10,
  maxReconnectDelayMs: 3000,
  commandTimeoutMs: 5000,
};

/**
 * Build a configured (but not yet connected) Redis client.
 *
 * Centralizes the reconnect strategy and error/lifecycle event handlers so
 * every client created in the app behaves consistently.
 *
 * @param options - Optional overrides for URL and resiliency settings.
 * @returns A configured {@link RedisClientType}. Call `.connect()` to open it.
 */
export const createRedisClient = (
  options: RedisClientOptions = {}
): RedisClientType => {
  const url = options.url ?? config.redis.url;
  const maxReconnectAttempts =
    options.maxReconnectAttempts ?? DEFAULTS.maxReconnectAttempts;
  const maxReconnectDelayMs =
    options.maxReconnectDelayMs ?? DEFAULTS.maxReconnectDelayMs;
  const commandTimeoutMs =
    options.commandTimeoutMs ?? DEFAULTS.commandTimeoutMs;
  const name = options.name ?? "redis";

  const client: RedisClientType = createClient({
    url,
    socket: {
      connectTimeout: commandTimeoutMs,
      // Exponential backoff with a hard cap. Returning an Error tells the
      // client to stop retrying once we exceed the configured attempts.
      reconnectStrategy: (retries: number) => {
        if (retries > maxReconnectAttempts) {
          logger.error(
            `[${name}] Max reconnection attempts (${maxReconnectAttempts}) reached`
          );
          return new Error("Redis reconnection failed");
        }
        return Math.min(retries * 1000, maxReconnectDelayMs);
      },
    },
  });

  client.on("error", (err: Error) => {
    logger.error(`[${name}] Redis client error`, err);
  });
  client.on("connect", () => {
    logger.info(`[${name}] Redis connecting...`);
  });
  client.on("ready", () => {
    logger.info(`[${name}] Redis connected and ready`);
  });
  client.on("reconnecting", () => {
    logger.warn(`[${name}] Redis reconnecting...`);
  });
  client.on("end", () => {
    logger.info(`[${name}] Redis connection closed`);
  });

  return client;
};

/**
 * Create a pool of independent Redis connections.
 *
 * Useful for workloads that benefit from parallel blocking commands (e.g.
 * BLPOP-based queues) or that want to isolate hot paths from one another. For
 * ordinary caching the single shared client is sufficient.
 *
 * @param size - Number of clients to create (minimum 1).
 * @param options - Shared options applied to every client in the pool.
 * @returns An array of configured (not yet connected) clients.
 */
export const createPooledClients = (
  size: number,
  options: RedisClientOptions = {}
): RedisClientType[] => {
  const poolSize = Math.max(1, Math.floor(size));
  return Array.from({ length: poolSize }, (_, i) =>
    createRedisClient({ ...options, name: `${options.name ?? "redis"}#${i}` })
  );
};

export { config as redisConfig };
