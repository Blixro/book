import { redisService } from './redis.service';

describe('RedisService', () => {
  beforeAll(async () => {
    await redisService.connect();
  });

  afterAll(async () => {
    await redisService.disconnect();
  });

  beforeEach(async () => {
    // Clear test keys before each test
    await redisService.deleteByPattern('test:*');
  });

  describe('Connection', () => {
    it('should connect to Redis successfully', async () => {
      const isReady = redisService.isReady();
      expect(isReady).toBe(true);
    });

    it('should respond to ping', async () => {
      const pong = await redisService.ping();
      expect(pong).toBe(true);
    });
  });

  describe('Basic Operations', () => {
    it('should set and get a string value', async () => {
      const key = 'test:string';
      const value = 'hello world';
      
      await redisService.set(key, value);
      const retrieved = await redisService.get(key);
      
      expect(retrieved).toBe(value);
    });

    it('should set a value with TTL', async () => {
      const key = 'test:ttl';
      const value = 'expires soon';
      
      await redisService.set(key, value, 2);
      const ttl = await redisService.ttl(key);
      
      expect(ttl).toBeGreaterThan(0);
      expect(ttl).toBeLessThanOrEqual(2);
    });

    it('should set and get JSON objects', async () => {
      const key = 'test:json';
      const value = { name: 'Test User', age: 25, active: true };
      
      await redisService.setJSON(key, value);
      const retrieved = await redisService.getJSON<typeof value>(key);
      
      expect(retrieved).toEqual(value);
    });

    it('should delete keys', async () => {
      const key = 'test:delete';
      
      await redisService.set(key, 'to be deleted');
      const deleted = await redisService.delete(key);
      
      expect(deleted).toBe(1);
      
      const exists = await redisService.exists(key);
      expect(exists).toBe(false);
    });

    it('should check if key exists', async () => {
      const key = 'test:exists';
      
      const beforeSet = await redisService.exists(key);
      expect(beforeSet).toBe(false);
      
      await redisService.set(key, 'exists now');
      
      const afterSet = await redisService.exists(key);
      expect(afterSet).toBe(true);
    });

    it('should get TTL of key', async () => {
      const key = 'test:ttl-check';
      
      await redisService.set(key, 'value', 10);
      const ttl = await redisService.ttl(key);
      
      expect(ttl).toBeGreaterThan(0);
      expect(ttl).toBeLessThanOrEqual(10);
    });

    it('should expire a key', async () => {
      const key = 'test:expire';
      
      await redisService.set(key, 'value');
      await redisService.expire(key, 5);
      
      const ttl = await redisService.ttl(key);
      expect(ttl).toBeGreaterThan(0);
      expect(ttl).toBeLessThanOrEqual(5);
    });

    it('should delete keys by pattern', async () => {
      await redisService.set('test:pattern:1', 'value1');
      await redisService.set('test:pattern:2', 'value2');
      await redisService.set('test:other', 'value3');
      
      const deleted = await redisService.deleteByPattern('test:pattern:*');
      
      expect(deleted).toBe(2);
      
      const exists1 = await redisService.exists('test:pattern:1');
      const exists2 = await redisService.exists('test:pattern:2');
      const exists3 = await redisService.exists('test:other');
      
      expect(exists1).toBe(false);
      expect(exists2).toBe(false);
      expect(exists3).toBe(true);
    });
  });

  describe('Counter Operations', () => {
    it('should increment a counter', async () => {
      const key = 'test:counter';
      
      const count1 = await redisService.increment(key);
      expect(count1).toBe(1);
      
      const count2 = await redisService.increment(key);
      expect(count2).toBe(2);
      
      const count3 = await redisService.increment(key, 5);
      expect(count3).toBe(7);
    });

    it('should decrement a counter', async () => {
      const key = 'test:counter-down';
      
      await redisService.set(key, '10');
      
      const count1 = await redisService.decrement(key);
      expect(count1).toBe(9);
      
      const count2 = await redisService.decrement(key, 3);
      expect(count2).toBe(6);
    });
  });

  describe('Session Management', () => {
    it('should set and get a session', async () => {
      const sessionId = 'test-session-123';
      const sessionData = {
        userId: 'user-456',
        email: 'test@example.com',
        role: 'USER',
      };
      
      await redisService.setSession(sessionId, sessionData, 60);
      const retrieved = await redisService.getSession(sessionId);
      
      expect(retrieved).toEqual(sessionData);
    });

    it('should delete a session', async () => {
      const sessionId = 'test-session-delete';
      
      await redisService.setSession(sessionId, { userId: 'test' });
      await redisService.deleteSession(sessionId);
      
      const retrieved = await redisService.getSession(sessionId);
      expect(retrieved).toBeNull();
    });

    it('should refresh session TTL', async () => {
      const sessionId = 'test-session-refresh';
      
      await redisService.setSession(sessionId, { userId: 'test' }, 10);
      await redisService.refreshSession(sessionId, 60);
      
      const ttl = await redisService.ttl(`session:${sessionId}`);
      expect(ttl).toBeGreaterThan(10);
    });
  });

  describe('Rate Limiting', () => {
    it('should increment rate limit counter', async () => {
      const identifier = 'test-ip-192.168.1.1';
      
      const result1 = await redisService.incrementRateLimit(identifier, 60);
      expect(result1.count).toBe(1);
      expect(result1.ttl).toBeGreaterThan(0);
      
      const result2 = await redisService.incrementRateLimit(identifier, 60);
      expect(result2.count).toBe(2);
    });

    it('should check rate limit correctly', async () => {
      const identifier = 'test-rate-limit';
      const limit = 5;
      
      // First 5 requests should not exceed limit
      for (let i = 1; i <= 5; i++) {
        const result = await redisService.checkRateLimit(identifier, limit, 60);
        expect(result.exceeded).toBe(false);
        expect(result.count).toBe(i);
        expect(result.remaining).toBe(limit - i);
      }
      
      // 6th request should exceed limit
      const result = await redisService.checkRateLimit(identifier, limit, 60);
      expect(result.exceeded).toBe(true);
      expect(result.count).toBe(6);
      expect(result.remaining).toBe(0);
    });

    it('should reset rate limit', async () => {
      const identifier = 'test-reset-limit';
      
      await redisService.incrementRateLimit(identifier, 60);
      await redisService.incrementRateLimit(identifier, 60);
      
      const deleted = await redisService.resetRateLimit(identifier);
      expect(deleted).toBe(1);
      
      const result = await redisService.incrementRateLimit(identifier, 60);
      expect(result.count).toBe(1);
    });
  });

  describe('Cache Invalidation', () => {
    it('should invalidate cache for specific resource', async () => {
      await redisService.set('cache:user:123:profile', 'data1');
      await redisService.set('cache:user:123:settings', 'data2');
      await redisService.set('cache:user:456:profile', 'data3');
      
      const deleted = await redisService.invalidateCache('user', '123');
      
      expect(deleted).toBe(2);
      
      const exists1 = await redisService.exists('cache:user:123:profile');
      const exists2 = await redisService.exists('cache:user:123:settings');
      const exists3 = await redisService.exists('cache:user:456:profile');
      
      expect(exists1).toBe(false);
      expect(exists2).toBe(false);
      expect(exists3).toBe(true);
    });

    it('should invalidate cache by type', async () => {
      await redisService.set('cache:vendor:123:data', 'data1');
      await redisService.set('cache:vendor:456:data', 'data2');
      await redisService.set('cache:user:789:data', 'data3');
      
      const deleted = await redisService.invalidateCacheByType('vendor');
      
      expect(deleted).toBe(2);
      
      const exists1 = await redisService.exists('cache:vendor:123:data');
      const exists2 = await redisService.exists('cache:vendor:456:data');
      const exists3 = await redisService.exists('cache:user:789:data');
      
      expect(exists1).toBe(false);
      expect(exists2).toBe(false);
      expect(exists3).toBe(true);
    });
  });

  describe('Error Handling', () => {
    it('should handle non-existent keys gracefully', async () => {
      const value = await redisService.get('non-existent-key');
      expect(value).toBeNull();
    });

    it('should handle JSON parse errors', async () => {
      const key = 'test:invalid-json';
      await redisService.set(key, 'not valid json {');
      
      const result = await redisService.getJSON(key);
      expect(result).toBeNull();
    });

    it('should return -2 TTL for non-existent key', async () => {
      const ttl = await redisService.ttl('non-existent-key');
      expect(ttl).toBe(-2);
    });
  });
});
