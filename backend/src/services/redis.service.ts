import { createClient, RedisClientType } from 'redis';
import { config } from '../config';

/**
 * Redis Service for caching, session management, and rate limiting
 * Provides a singleton Redis client with connection pooling and error handling
 */
class RedisService {
  private client: RedisClientType | null = null;
  private isConnected: boolean = false;
  private reconnectAttempts: number = 0;
  private maxReconnectAttempts: number = 10;
  private reconnectDelay: number = 3000; // 3 seconds

  /**
   * Initialize and connect to Redis
   */
  async connect(): Promise<void> {
    if (this.isConnected && this.client) {
      console.log('Redis: Already connected');
      return;
    }

    try {
      this.client = createClient({
        url: config.redis.url,
        socket: {
          reconnectStrategy: (retries: number) => {
            if (retries > this.maxReconnectAttempts) {
              console.error('Redis: Max reconnection attempts reached');
              return new Error('Redis reconnection failed');
            }
            return Math.min(retries * 1000, this.reconnectDelay);
          },
        },
      });

      // Error handling
      this.client.on('error', (err: Error) => {
        console.error('Redis Client Error:', err);
        this.isConnected = false;
      });

      this.client.on('connect', () => {
        console.log('Redis: Connecting...');
      });

      this.client.on('ready', () => {
        console.log('Redis: Connected and ready');
        this.isConnected = true;
        this.reconnectAttempts = 0;
      });

      this.client.on('reconnecting', () => {
        this.reconnectAttempts++;
        console.log(`Redis: Reconnecting (attempt ${this.reconnectAttempts})...`);
      });

      this.client.on('end', () => {
        console.log('Redis: Connection closed');
        this.isConnected = false;
      });

      await this.client.connect();
    } catch (error) {
      console.error('Redis: Connection failed:', error);
      this.isConnected = false;
      throw error;
    }
  }

  /**
   * Disconnect from Redis
   */
  async disconnect(): Promise<void> {
    if (this.client && this.isConnected) {
      await this.client.quit();
      this.client = null;
      this.isConnected = false;
      console.log('Redis: Disconnected');
    }
  }

  /**
   * Check if Redis is connected
   */
  isReady(): boolean {
    return this.isConnected && this.client !== null;
  }

  /**
   * Get the Redis client instance
   */
  getClient(): RedisClientType | null {
    return this.client;
  }

  /**
   * Get a value from Redis
   * @param key - The key to retrieve
   * @returns The value or null if not found
   */
  async get(key: string): Promise<string | null> {
    if (!this.isReady()) {
      console.warn('Redis: Client not ready for GET operation');
      return null;
    }

    try {
      return await this.client!.get(key);
    } catch (error) {
      console.error(`Redis GET error for key ${key}:`, error);
      return null;
    }
  }

  /**
   * Get a value from Redis and parse as JSON
   * @param key - The key to retrieve
   * @returns The parsed value or null if not found
   */
  async getJSON<T>(key: string): Promise<T | null> {
    const value = await this.get(key);
    if (!value) return null;

    try {
      return JSON.parse(value) as T;
    } catch (error) {
      console.error(`Redis JSON parse error for key ${key}:`, error);
      return null;
    }
  }

  /**
   * Set a value in Redis
   * @param key - The key to set
   * @param value - The value to store
   * @param ttl - Time to live in seconds (optional)
   * @returns true if successful, false otherwise
   */
  async set(key: string, value: string, ttl?: number): Promise<boolean> {
    if (!this.isReady()) {
      console.warn('Redis: Client not ready for SET operation');
      return false;
    }

    try {
      if (ttl) {
        await this.client!.setEx(key, ttl, value);
      } else {
        await this.client!.set(key, value);
      }
      return true;
    } catch (error) {
      console.error(`Redis SET error for key ${key}:`, error);
      return false;
    }
  }

  /**
   * Set a value in Redis as JSON
   * @param key - The key to set
   * @param value - The value to store (will be stringified)
   * @param ttl - Time to live in seconds (optional)
   * @returns true if successful, false otherwise
   */
  async setJSON(key: string, value: any, ttl?: number): Promise<boolean> {
    try {
      const jsonString = JSON.stringify(value);
      return await this.set(key, jsonString, ttl);
    } catch (error) {
      console.error(`Redis JSON stringify error for key ${key}:`, error);
      return false;
    }
  }

  /**
   * Delete one or more keys from Redis
   * @param keys - The key(s) to delete
   * @returns The number of keys deleted
   */
  async delete(...keys: string[]): Promise<number> {
    if (!this.isReady()) {
      console.warn('Redis: Client not ready for DELETE operation');
      return 0;
    }

    try {
      return await this.client!.del(keys);
    } catch (error) {
      console.error(`Redis DELETE error for keys ${keys.join(', ')}:`, error);
      return 0;
    }
  }

  /**
   * Check if a key exists in Redis
   * @param key - The key to check
   * @returns true if exists, false otherwise
   */
  async exists(key: string): Promise<boolean> {
    if (!this.isReady()) {
      console.warn('Redis: Client not ready for EXISTS operation');
      return false;
    }

    try {
      const result = await this.client!.exists(key);
      return result === 1;
    } catch (error) {
      console.error(`Redis EXISTS error for key ${key}:`, error);
      return false;
    }
  }

  /**
   * Get the time to live (TTL) of a key
   * @param key - The key to check
   * @returns The TTL in seconds, -1 if no expiry, -2 if key doesn't exist
   */
  async ttl(key: string): Promise<number> {
    if (!this.isReady()) {
      console.warn('Redis: Client not ready for TTL operation');
      return -2;
    }

    try {
      return await this.client!.ttl(key);
    } catch (error) {
      console.error(`Redis TTL error for key ${key}:`, error);
      return -2;
    }
  }

  /**
   * Set expiry time for a key
   * @param key - The key to set expiry for
   * @param seconds - Expiry time in seconds
   * @returns true if successful, false otherwise
   */
  async expire(key: string, seconds: number): Promise<boolean> {
    if (!this.isReady()) {
      console.warn('Redis: Client not ready for EXPIRE operation');
      return false;
    }

    try {
      const result = await this.client!.expire(key, seconds);
      return result;
    } catch (error) {
      console.error(`Redis EXPIRE error for key ${key}:`, error);
      return false;
    }
  }

  /**
   * Delete all keys matching a pattern (use with caution)
   * @param pattern - The pattern to match (e.g., 'user:*')
   * @returns The number of keys deleted
   */
  async deleteByPattern(pattern: string): Promise<number> {
    if (!this.isReady()) {
      console.warn('Redis: Client not ready for DELETE BY PATTERN operation');
      return 0;
    }

    try {
      const keys = await this.client!.keys(pattern);
      if (keys.length === 0) return 0;
      return await this.delete(...keys);
    } catch (error) {
      console.error(`Redis DELETE BY PATTERN error for pattern ${pattern}:`, error);
      return 0;
    }
  }

  /**
   * Increment a counter
   * @param key - The key to increment
   * @param by - Amount to increment by (default: 1)
   * @returns The new value after increment
   */
  async increment(key: string, by: number = 1): Promise<number> {
    if (!this.isReady()) {
      console.warn('Redis: Client not ready for INCREMENT operation');
      return 0;
    }

    try {
      if (by === 1) {
        return await this.client!.incr(key);
      } else {
        return await this.client!.incrBy(key, by);
      }
    } catch (error) {
      console.error(`Redis INCREMENT error for key ${key}:`, error);
      return 0;
    }
  }

  /**
   * Decrement a counter
   * @param key - The key to decrement
   * @param by - Amount to decrement by (default: 1)
   * @returns The new value after decrement
   */
  async decrement(key: string, by: number = 1): Promise<number> {
    if (!this.isReady()) {
      console.warn('Redis: Client not ready for DECREMENT operation');
      return 0;
    }

    try {
      if (by === 1) {
        return await this.client!.decr(key);
      } else {
        return await this.client!.decrBy(key, by);
      }
    } catch (error) {
      console.error(`Redis DECREMENT error for key ${key}:`, error);
      return 0;
    }
  }

  // ============================================
  // SESSION MANAGEMENT METHODS
  // ============================================

  /**
   * Store a session
   * @param sessionId - The session ID
   * @param data - Session data to store
   * @param ttl - Session expiry in seconds (default: 24 hours)
   */
  async setSession(sessionId: string, data: any, ttl: number = 86400): Promise<boolean> {
    const key = `session:${sessionId}`;
    return await this.setJSON(key, data, ttl);
  }

  /**
   * Get a session
   * @param sessionId - The session ID
   * @returns The session data or null
   */
  async getSession<T = any>(sessionId: string): Promise<T | null> {
    const key = `session:${sessionId}`;
    return await this.getJSON<T>(key);
  }

  /**
   * Delete a session
   * @param sessionId - The session ID
   */
  async deleteSession(sessionId: string): Promise<number> {
    const key = `session:${sessionId}`;
    return await this.delete(key);
  }

  /**
   * Refresh session TTL
   * @param sessionId - The session ID
   * @param ttl - New TTL in seconds (default: 24 hours)
   */
  async refreshSession(sessionId: string, ttl: number = 86400): Promise<boolean> {
    const key = `session:${sessionId}`;
    return await this.expire(key, ttl);
  }

  // ============================================
  // RATE LIMITING METHODS
  // ============================================

  /**
   * Increment rate limit counter
   * @param identifier - Rate limit identifier (e.g., IP address, user ID)
   * @param windowSeconds - Time window in seconds
   * @returns Current count and remaining TTL
   */
  async incrementRateLimit(
    identifier: string,
    windowSeconds: number
  ): Promise<{ count: number; ttl: number }> {
    const key = `ratelimit:${identifier}`;
    
    if (!this.isReady()) {
      return { count: 0, ttl: 0 };
    }

    try {
      const count = await this.increment(key);
      
      // Set expiry only on first increment
      if (count === 1) {
        await this.expire(key, windowSeconds);
      }
      
      const ttl = await this.ttl(key);
      return { count, ttl };
    } catch (error) {
      console.error(`Redis RATE LIMIT error for identifier ${identifier}:`, error);
      return { count: 0, ttl: 0 };
    }
  }

  /**
   * Check if rate limit is exceeded
   * @param identifier - Rate limit identifier
   * @param limit - Maximum allowed requests
   * @param windowSeconds - Time window in seconds
   * @returns Whether limit is exceeded and current count
   */
  async checkRateLimit(
    identifier: string,
    limit: number,
    windowSeconds: number
  ): Promise<{ exceeded: boolean; count: number; remaining: number; resetAt: number }> {
    const { count, ttl } = await this.incrementRateLimit(identifier, windowSeconds);
    
    return {
      exceeded: count > limit,
      count,
      remaining: Math.max(0, limit - count),
      resetAt: Date.now() + (ttl * 1000),
    };
  }

  /**
   * Reset rate limit for an identifier
   * @param identifier - Rate limit identifier
   */
  async resetRateLimit(identifier: string): Promise<number> {
    const key = `ratelimit:${identifier}`;
    return await this.delete(key);
  }

  // ============================================
  // CACHE INVALIDATION METHODS
  // ============================================

  /**
   * Invalidate cache for a specific resource
   * @param resource - Resource type (e.g., 'user', 'vendor', 'booking')
   * @param id - Resource ID
   */
  async invalidateCache(resource: string, id: string): Promise<number> {
    const pattern = `cache:${resource}:${id}*`;
    return await this.deleteByPattern(pattern);
  }

  /**
   * Invalidate all cache for a resource type
   * @param resource - Resource type (e.g., 'user', 'vendor', 'booking')
   */
  async invalidateCacheByType(resource: string): Promise<number> {
    const pattern = `cache:${resource}:*`;
    return await this.deleteByPattern(pattern);
  }

  /**
   * Clear all cache (use with extreme caution)
   */
  async clearAllCache(): Promise<boolean> {
    if (!this.isReady()) {
      console.warn('Redis: Client not ready for CLEAR ALL CACHE operation');
      return false;
    }

    try {
      await this.client!.flushDb();
      console.log('Redis: All cache cleared');
      return true;
    } catch (error) {
      console.error('Redis CLEAR ALL CACHE error:', error);
      return false;
    }
  }

  // ============================================
  // UTILITY METHODS
  // ============================================

  /**
   * Ping Redis to check connection
   * @returns true if connected, false otherwise
   */
  async ping(): Promise<boolean> {
    if (!this.isReady()) {
      return false;
    }

    try {
      const result = await this.client!.ping();
      return result === 'PONG';
    } catch (error) {
      console.error('Redis PING error:', error);
      return false;
    }
  }

  /**
   * Get Redis server info
   * @returns Server information or null
   */
  async info(): Promise<string | null> {
    if (!this.isReady()) {
      return null;
    }

    try {
      return await this.client!.info();
    } catch (error) {
      console.error('Redis INFO error:', error);
      return null;
    }
  }
}

// Export singleton instance
export const redisService = new RedisService();
