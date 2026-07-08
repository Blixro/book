import { Client, ClientOptions } from "@elastic/elasticsearch";
import { config } from "./index";
import { logger } from "../utils/logger";

/**
 * Elasticsearch Connection Module
 * --------------------------------------------------------------------------
 * Centralizes creation and lifecycle management of the Elasticsearch client
 * used by the Search & Discovery subsystem.
 *
 * This module is intentionally thin: it owns the *connection* (how to reach
 * the cluster, auth, timeouts, retries), while `elasticsearch.service.ts`
 * owns the *behavior* (index mappings, analyzers, sync, search, facets,
 * suggestions). Keeping the wiring here gives the app a single, documented
 * place that knows how to talk to the cluster.
 *
 * Resilience: Elasticsearch is treated as an *optional* dependency in
 * development. The application must still boot and serve search traffic when
 * the cluster is unavailable, in which case the higher-level service degrades
 * to a PostgreSQL/Prisma backed search. This module therefore never throws on
 * construction; failures only surface when an operation is actually attempted.
 */

let client: Client | null = null;

/**
 * Build (lazily, once) the singleton Elasticsearch client.
 *
 * The client is configured with:
 *  - the connection node from config
 *  - optional API-key or basic-auth credentials for managed clusters
 *  - a bounded request timeout and retry count so a slow/unhealthy cluster
 *    cannot stall request handlers indefinitely
 *
 * @returns The shared {@link Client} instance.
 */
export const getElasticsearchClient = (): Client => {
  if (client) return client;

  const options: ClientOptions = {
    node: config.elasticsearch.node,
    requestTimeout: config.elasticsearch.requestTimeoutMs,
    maxRetries: config.elasticsearch.maxRetries,
    // Keep connections warm; ES rejects requests far less often than it
    // throttles brand new TCP handshakes under load.
    pingTimeout: config.elasticsearch.requestTimeoutMs,
  };

  // Prefer API key auth when provided (recommended for ES Cloud), otherwise
  // fall back to basic auth when a username/password pair is configured.
  if (config.elasticsearch.apiKey) {
    options.auth = { apiKey: config.elasticsearch.apiKey };
  } else if (config.elasticsearch.username && config.elasticsearch.password) {
    options.auth = {
      username: config.elasticsearch.username,
      password: config.elasticsearch.password,
    };
  }

  client = new Client(options);
  logger.info(
    `[elasticsearch] Client created for node ${config.elasticsearch.node}`
  );
  return client;
};

/**
 * Verify connectivity to the cluster.
 *
 * Used during startup and by the search service to decide whether to use ES
 * or transparently fall back to the database. Never throws — returns a simple
 * boolean so callers can branch without try/catch noise.
 *
 * @returns true when the cluster responds to a ping, false otherwise.
 */
export const pingElasticsearch = async (): Promise<boolean> => {
  if (!config.elasticsearch.enabled) {
    return false;
  }
  try {
    const c = getElasticsearchClient();
    await c.ping();
    return true;
  } catch (error) {
    logger.warn(
      "[elasticsearch] Ping failed - cluster unavailable",
      error instanceof Error ? error.message : error
    );
    return false;
  }
};

/**
 * Close the Elasticsearch client and release its connection pool. Safe to call
 * during graceful shutdown even if the client was never used.
 */
export const closeElasticsearch = async (): Promise<void> => {
  if (client) {
    try {
      await client.close();
      logger.info("[elasticsearch] Client connection closed");
    } catch (error) {
      logger.warn("[elasticsearch] Error closing client", error);
    } finally {
      client = null;
    }
  }
};
