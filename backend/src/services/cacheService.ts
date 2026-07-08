import { redisService } from "./redis.service";
import { logger } from "../utils/logger";

/**
 * Cache Service
 * --------------------------------------------------------------------------
 * High-level, application-facing caching API built on top of {@link redisService}.
 *
 * Responsibilities:
 *  - Namespaced get/set/delete with JSON (de)serialization.
 *  - The cache-aside (read-through) pattern via {@link CacheService.getOrSet}.
 *  - Three cache invalidation strategies:
 *      1. By key      -> remove one or more exact keys.
 *      2. By pattern  -> remove every key matching a glob (e.g. "vendor:*").
 *      3. By tag      -> remove every key associated with a logical tag, even
 *                        when those keys live under different namespaces.
 *  - Thin pass-through helpers for session management and rate limiting so
 *    callers have a single cohesive caching entrypoint.
 *
 * Every method degrades gracefully when Redis is unavailable: reads return
 * `null`/the computed value and writes become no-ops, so the application keeps
 * functioning (just without the performance benefit of caching).
 */

/** Default cache TTL applied when a caller does not specify one (5 minutes). */
export const DEFAULT_CACHE_TTL_SECONDS = 300;

/** Namespace prefix applied to all cache entries managed by this service. */
const CACHE_PREFIX = "cache";

/** Prefix for the reverse index sets that back tag-based invalidation. */
const TAG_PREFIX = "cachetag";

export interface CacheSetOptions {
  /** Time-to-live in seconds. Defaults to {@link DEFAULT_CACHE_TTL_SECONDS}. */
  ttl?: number;
  /** Logical tags to associate with this entry for grouped invalidation. */
  tags?: string[];
}

class CacheService {
  /**
   * Build the fully-qualified Redis key for a logical cache key.
   * Ensures every entry written by this service shares a common namespace so
   * it can be cleared without touching sessions or rate-limit counters.
   */
  private buildKey(key: string): string {
    return key.startsWith(`${CACHE_PREFIX}:`) ? key : `${CACHE_PREFIX}:${key}`;
  }

  /** Build the Redis key for the set that tracks members of a tag. */
  private buildTagKey(tag: string): string {
    return `${TAG_PREFIX}:${tag}`;
  }

  /**
   * Retrieve and deserialize a cached value.
   * @param key - Logical cache key (namespacing is applied automatically).
   * @returns The parsed value, or `null` on miss / unavailable cache.
   */
  async get<T>(key: string): Promise<T | null> {
    return redisService.getJSON<T>(this.buildKey(key));
  }

  /**
   * Serialize and store a value, optionally tagging it for grouped invalidation.
   * @param key - Logical cache key.
   * @param value - Any JSON-serializable value.
   * @param options - TTL and tag configuration.
   * @returns true when the write succeeded, false otherwise.
   */
  async set(
    key: string,
    value: unknown,
    options: CacheSetOptions = {}
  ): Promise<boolean> {
    const ttl = options.ttl ?? DEFAULT_CACHE_TTL_SECONDS;
    const fullKey = this.buildKey(key);

    const ok = await redisService.setJSON(fullKey, value, ttl);
    if (ok && options.tags && options.tags.length > 0) {
      await this.associateTags(fullKey, options.tags, ttl);
    }
    return ok;
  }

  /**
   * Cache-aside helper: return the cached value if present, otherwise run the
   * provided producer, cache its result, and return it.
   *
   * This collapses the common "check cache -> miss -> load -> populate" dance
   * into a single call and guarantees the producer runs even if caching is
   * down (the result is simply not stored).
   *
   * @param key - Logical cache key.
   * @param producer - Async function that computes the value on a cache miss.
   * @param options - TTL and tag configuration for the stored value.
   * @returns The cached or freshly produced value.
   */
  async getOrSet<T>(
    key: string,
    producer: () => Promise<T>,
    options: CacheSetOptions = {}
  ): Promise<T> {
    const cached = await this.get<T>(key);
    if (cached !== null && cached !== undefined) {
      return cached;
    }

    const value = await producer();
    // Never cache null/undefined to avoid masking real data on later reads.
    if (value !== null && value !== undefined) {
      await this.set(key, value, options);
    }
    return value;
  }

  // ============================================
  // INVALIDATION STRATEGY 1: BY KEY
  // ============================================

  /**
   * Invalidate one or more exact cache keys.
   * @param keys - Logical cache key(s) to remove.
   * @returns The number of keys deleted.
   */
  async invalidateKey(...keys: string[]): Promise<number> {
    if (keys.length === 0) return 0;
    const fullKeys = keys.map((k) => this.buildKey(k));
    return redisService.delete(...fullKeys);
  }

  // ============================================
  // INVALIDATION STRATEGY 2: BY PATTERN
  // ============================================

  /**
   * Invalidate every cache key matching a glob pattern.
   * The pattern is scoped to this service's namespace, so callers can pass
   * either "vendor:*" or the already-namespaced "cache:vendor:*".
   * @param pattern - Glob pattern (Redis KEYS syntax).
   * @returns The number of keys deleted.
   */
  async invalidatePattern(pattern: string): Promise<number> {
    const scoped = pattern.startsWith(`${CACHE_PREFIX}:`)
      ? pattern
      : `${CACHE_PREFIX}:${pattern}`;
    return redisService.deleteByPattern(scoped);
  }

  // ============================================
  // INVALIDATION STRATEGY 3: BY TAG
  // ============================================

  /**
   * Record the relationship between a set of tags and a cache key. Each tag is
   * backed by a Redis Set whose members are the fully-qualified cache keys that
   * carry the tag. The tag set's TTL is extended to outlive its members so the
   * reverse index does not expire before the data it points to.
   *
   * @param fullKey - The already-namespaced cache key.
   * @param tags - Logical tags to associate with the key.
   * @param ttl - TTL of the cached value (the index lives slightly longer).
   */
  private async associateTags(
    fullKey: string,
    tags: string[],
    ttl: number
  ): Promise<void> {
    const client = redisService.getClient();
    if (!redisService.isReady() || !client) return;

    try {
      // Give the index a small buffer beyond the data TTL so a key is never
      // orphaned in the cache without an index entry pointing at it.
      const indexTtl = ttl + 60;
      await Promise.all(
        tags.map(async (tag) => {
          const tagKey = this.buildTagKey(tag);
          await client.sAdd(tagKey, fullKey);
          await client.expire(tagKey, indexTtl);
        })
      );
    } catch (error) {
      logger.error(`Cache: failed to associate tags for ${fullKey}`, error);
    }
  }

  /**
   * Invalidate every cache entry associated with any of the given tags.
   * Reads each tag's reverse-index Set, deletes all referenced cache keys, then
   * removes the index Set itself.
   *
   * @param tags - Logical tag(s) whose members should be evicted.
   * @returns The total number of cache keys deleted across all tags.
   */
  async invalidateTag(...tags: string[]): Promise<number> {
    const client = redisService.getClient();
    if (!redisService.isReady() || !client || tags.length === 0) return 0;

    let deleted = 0;
    try {
      for (const tag of tags) {
        const tagKey = this.buildTagKey(tag);
        const members = await client.sMembers(tagKey);
        if (members.length > 0) {
          deleted += await redisService.delete(...members);
        }
        // Drop the now-stale index set.
        await redisService.delete(tagKey);
      }
    } catch (error) {
      logger.error(`Cache: failed to invalidate tags ${tags.join(", ")}`, error);
    }
    return deleted;
  }

  /**
   * Remove all cache entries managed by this service without touching sessions
   * or rate-limit counters. Use sparingly.
   * @returns The number of cache keys deleted.
   */
  async invalidateAll(): Promise<number> {
    const cacheKeys = await redisService.deleteByPattern(`${CACHE_PREFIX}:*`);
    await redisService.deleteByPattern(`${TAG_PREFIX}:*`);
    return cacheKeys;
  }

  // ============================================
  // SESSION MANAGEMENT (pass-through)
  // ============================================

  /**
   * Persist a session payload.
   * @param sessionId - Unique session identifier.
   * @param data - Arbitrary session data.
   * @param ttl - Session lifetime in seconds (default: 24h via redisService).
   */
  async setSession(
    sessionId: string,
    data: unknown,
    ttl?: number
  ): Promise<boolean> {
    return redisService.setSession(sessionId, data, ttl);
  }

  /** Retrieve a session payload, or null if missing/expired. */
  async getSession<T = unknown>(sessionId: string): Promise<T | null> {
    return redisService.getSession<T>(sessionId);
  }

  /** Remove a session (e.g. on logout). */
  async destroySession(sessionId: string): Promise<number> {
    return redisService.deleteSession(sessionId);
  }

  /** Extend a session's lifetime (sliding expiration). */
  async touchSession(sessionId: string, ttl?: number): Promise<boolean> {
    return redisService.refreshSession(sessionId, ttl);
  }

  // ============================================
  // RATE LIMITING (pass-through)
  // ============================================

  /**
   * Evaluate a fixed-window rate limit for an identifier.
   * @param identifier - Stable identifier (IP, user id, API key, ...).
   * @param limit - Maximum allowed requests in the window.
   * @param windowSeconds - Window size in seconds.
   */
  async checkRateLimit(
    identifier: string,
    limit: number,
    windowSeconds: number
  ): Promise<{
    exceeded: boolean;
    count: number;
    remaining: number;
    resetAt: number;
  }> {
    return redisService.checkRateLimit(identifier, limit, windowSeconds);
  }

  /** Clear a rate-limit counter for an identifier. */
  async resetRateLimit(identifier: string): Promise<number> {
    return redisService.resetRateLimit(identifier);
  }
}

/** Singleton cache service shared across the application. */
export const cacheService = new CacheService();
