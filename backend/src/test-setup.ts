// Test setup file for Jest
// This file runs before all tests

// Set test environment variables
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-jwt-secret';
process.env.REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6379';
// Respect an externally-provided DATABASE_URL (e.g. a live Neon DB) so the
// DB-backed integration tests can run against it; fall back to a local default.
process.env.DATABASE_URL =
  process.env.DATABASE_URL || 'postgresql://test:test@localhost:5432/test_db';

// Set test timeouts
jest.setTimeout(10000);
