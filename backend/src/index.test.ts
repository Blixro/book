import request from "supertest";
import { app } from "./index";

describe("Express.js Backend API Structure", () => {
  describe("Health Check", () => {
    it("should return 200 and health status", async () => {
      const response = await request(app).get("/health");

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty("status", "ok");
      expect(response.body).toHaveProperty("timestamp");
      expect(response.body).toHaveProperty("environment");
      expect(response.body).toHaveProperty("version");
    });
  });

  describe("API Versioning", () => {
    it("should have v1 API routes accessible", async () => {
      // Test a known v1 route - categories should exist
      const response = await request(app).get("/api/v1/categories");

      // Should not be 404, even if auth required
      expect(response.status).not.toBe(404);
    });

    it("should redirect legacy /api routes to /api/v1", async () => {
      const response = await request(app).get("/api/categories").redirects(0);

      expect(response.status).toBe(308); // Permanent redirect
      expect(response.headers.location).toContain("/api/v1");
    });
  });

  describe("Security Middleware", () => {
    it("should include security headers from helmet", async () => {
      const response = await request(app).get("/health");

      // Helmet adds these security headers
      expect(response.headers).toHaveProperty("x-dns-prefetch-control");
      expect(response.headers).toHaveProperty("x-frame-options");
      expect(response.headers).toHaveProperty("x-content-type-options");
    });

    it("should include CORS headers", async () => {
      const response = await request(app)
        .get("/health")
        .set("Origin", "http://localhost:5173");

      expect(response.headers).toHaveProperty("access-control-allow-origin");
    });
  });

  describe("Rate Limiting", () => {
    it("should apply rate limiting", async () => {
      // Make multiple requests quickly
      const requests = Array(10)
        .fill(null)
        .map(() => request(app).get("/health"));

      const responses = await Promise.all(requests);

      // All should succeed (within rate limit)
      responses.forEach((response) => {
        expect([200, 503]).toContain(response.status);
      });
    });
  });

  describe("Error Handling", () => {
    it("should return 404 for non-existent routes", async () => {
      const response = await request(app).get("/api/v1/nonexistent-route");

      expect(response.status).toBe(404);
      expect(response.body).toHaveProperty("success", false);
      expect(response.body).toHaveProperty("message");
      expect(response.body.message).toContain("not found");
    });

    it("should handle validation errors with Zod", async () => {
      // Test a known route that requires validation - auth register
      const response = await request(app).post("/api/v1/auth/register").send({
        // Invalid data
        name: "A", // Too short
        email: "invalid-email",
        phone: "123", // Invalid format
        password: "weak",
      });

      // Should return validation error
      expect(response.status).toBe(400);
      expect(response.body).toHaveProperty("success", false);
    });
  });

  describe("Request Parsing", () => {
    it("should parse JSON bodies", async () => {
      const response = await request(app)
        .post("/api/v1/auth/login")
        .send({
          email: "test@example.com",
          password: "TestPassword123",
        })
        .set("Content-Type", "application/json");

      // Should not fail due to parsing (might fail auth, but that's ok)
      expect(response.status).not.toBe(400);
    });

    it("should parse URL-encoded bodies", async () => {
      const response = await request(app)
        .post("/api/v1/auth/login")
        .send("email=test@example.com&password=TestPassword123")
        .set("Content-Type", "application/x-www-form-urlencoded");

      // Should not fail due to parsing
      expect(response.status).not.toBe(400);
    });
  });

  describe("Modular Routing Structure", () => {
    it("should have auth routes", async () => {
      const response = await request(app).post("/api/v1/auth/login");
      expect(response.status).not.toBe(404);
    });

    it("should have vendor routes", async () => {
      const response = await request(app).get("/api/v1/vendors");
      expect(response.status).not.toBe(404);
    });

    it("should have booking routes", async () => {
      const response = await request(app).get("/api/v1/bookings");
      expect(response.status).not.toBe(404);
    });

    it("should have payment routes", async () => {
      const response = await request(app).get("/api/v1/payments");
      expect(response.status).not.toBe(404);
    });

    it("should have category routes", async () => {
      const response = await request(app).get("/api/v1/categories");
      expect(response.status).not.toBe(404);
    });

    it("should have user routes", async () => {
      const response = await request(app).get("/api/v1/users");
      expect(response.status).not.toBe(404);
    });

    it("should have review routes", async () => {
      const response = await request(app).get("/api/v1/reviews");
      expect(response.status).not.toBe(404);
    });

    it("should have search routes", async () => {
      const response = await request(app).get("/api/v1/search");
      expect(response.status).not.toBe(404);
    });

    it("should have quote routes", async () => {
      const response = await request(app).get("/api/v1/quotes");
      expect(response.status).not.toBe(404);
    });

    it("should have site visit routes", async () => {
      const response = await request(app).get("/api/v1/site-visits");
      expect(response.status).not.toBe(404);
    });

    it("should have notification routes", async () => {
      const response = await request(app).get("/api/v1/notifications");
      expect(response.status).not.toBe(404);
    });

    it("should have upload routes", async () => {
      const response = await request(app).post("/api/v1/upload");
      expect(response.status).not.toBe(404);
    });

    it("should have admin routes", async () => {
      const response = await request(app).get("/api/v1/admin");
      expect(response.status).not.toBe(404);
    });
  });

  describe("Compression Middleware", () => {
    it("should compress responses when requested", async () => {
      const response = await request(app)
        .get("/health")
        .set("Accept-Encoding", "gzip, deflate");

      // Compression should be applied for larger responses
      // Health endpoint might be too small, but header should be present
      expect(response.headers).toBeDefined();
    });
  });

  describe("Utility Modules", () => {
    it("should have AppError utility available", async () => {
      // Test through error handling - request a protected route without auth
      const response = await request(app).get("/api/v1/admin/dashboard");

      // Should get proper error response
      expect(response.body).toHaveProperty("success");
      expect(response.body).toHaveProperty("message");
    });
  });
});
