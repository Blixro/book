import { cacheService, DEFAULT_CACHE_TTL_SECONDS } from "./cacheService";
import { redisService } from "./redis.service";

/**
 * Integration tests for the high-level CacheService. These exercise real Redis
 * behavior (no mocks) and therefore require a reachable Redis instance, exactly
 * like redis.service.test.ts.
 */
describe("CacheService", () => {
  beforeAll(async () => {
    await redisService.connect();
  });

  afterAll(async () => {
    await redisService.disconnect();
  });

  beforeEach(async () => {
    // Clear cache + tag-index keys created by these tests.
    await redisService.deleteByPattern("cache:*");
    await redisService.deleteByPattern("cachetag:*");
  });

  describe("get / set with namespacing", () => {
    it("stores and retrieves a JSON value", async () => {
      const value = { id: "v1", name: "Grand Banquet", rating: 4.5 };
      await cacheService.set("vendor:v1", value);

      const retrieved = await cacheService.get<typeof value>("vendor:v1");
      expect(retrieved).toEqual(value);
    });

    it("namespaces entries under the cache prefix", async () => {
      await cacheService.set("vendor:v2", { id: "v2" });

      // The raw key should be namespaced so it never collides with sessions
      // or rate-limit counters.
      const raw = await redisService.exists("cache:vendor:v2");
      expect(raw).toBe(true);
    });

    it("applies the default TTL when none is provided", async () => {
      await cacheService.set("vendor:v3", { id: "v3" });
      const ttl = await redisService.ttl("cache:vendor:v3");

      expect(ttl).toBeGreaterThan(0);
      expect(ttl).toBeLessThanOrEqual(DEFAULT_CACHE_TTL_SECONDS);
    });

    it("returns null on a cache miss", async () => {
      const missing = await cacheService.get("vendor:does-not-exist");
      expect(missing).toBeNull();
    });
  });

  describe("getOrSet (cache-aside)", () => {
    it("invokes the producer on a miss and caches the result", async () => {
      let calls = 0;
      const producer = async () => {
        calls += 1;
        return { id: "svc1", computed: true };
      };

      const first = await cacheService.getOrSet("service:svc1", producer);
      const second = await cacheService.getOrSet("service:svc1", producer);

      expect(first).toEqual({ id: "svc1", computed: true });
      expect(second).toEqual({ id: "svc1", computed: true });
      // Producer should run only once; second call is served from cache.
      expect(calls).toBe(1);
    });
  });

  describe("invalidation by key", () => {
    it("removes specific keys", async () => {
      await cacheService.set("vendor:a", { id: "a" });
      await cacheService.set("vendor:b", { id: "b" });

      const deleted = await cacheService.invalidateKey("vendor:a");
      expect(deleted).toBe(1);

      expect(await cacheService.get("vendor:a")).toBeNull();
      expect(await cacheService.get("vendor:b")).not.toBeNull();
    });
  });

  describe("invalidation by pattern", () => {
    it("removes all keys matching a glob", async () => {
      await cacheService.set("vendor:1", { id: 1 });
      await cacheService.set("vendor:2", { id: 2 });
      await cacheService.set("service:1", { id: 1 });

      const deleted = await cacheService.invalidatePattern("vendor:*");
      expect(deleted).toBe(2);

      expect(await cacheService.get("vendor:1")).toBeNull();
      expect(await cacheService.get("vendor:2")).toBeNull();
      expect(await cacheService.get("service:1")).not.toBeNull();
    });
  });

  describe("invalidation by tag", () => {
    it("removes every key associated with a tag across namespaces", async () => {
      await cacheService.set("vendor:42", { id: 42 }, { tags: ["vendor:42"] });
      await cacheService.set(
        "service:99",
        { id: 99, vendorId: 42 },
        { tags: ["vendor:42"] }
      );
      await cacheService.set("service:100", { id: 100 }, { tags: ["other"] });

      const deleted = await cacheService.invalidateTag("vendor:42");
      expect(deleted).toBe(2);

      expect(await cacheService.get("vendor:42")).toBeNull();
      expect(await cacheService.get("service:99")).toBeNull();
      // Untagged / differently-tagged entries survive.
      expect(await cacheService.get("service:100")).not.toBeNull();
    });
  });

  describe("session pass-through", () => {
    it("sets, gets, and destroys sessions", async () => {
      await cacheService.setSession("sess-1", { userId: "u1" }, 60);
      expect(await cacheService.getSession("sess-1")).toEqual({ userId: "u1" });

      await cacheService.destroySession("sess-1");
      expect(await cacheService.getSession("sess-1")).toBeNull();
    });
  });

  describe("rate limiting pass-through", () => {
    it("flags when the limit is exceeded", async () => {
      const id = "cache-rl-test";
      for (let i = 1; i <= 3; i++) {
        const res = await cacheService.checkRateLimit(id, 3, 60);
        expect(res.exceeded).toBe(false);
      }
      const over = await cacheService.checkRateLimit(id, 3, 60);
      expect(over.exceeded).toBe(true);
    });
  });
});
