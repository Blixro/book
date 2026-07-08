/**
 * Tests for the periodic search-reindex sync job (Task 20.2 — Requirement 4.1).
 *
 * The scheduling concern is unit-tested in isolation: the heavy ES reindex is
 * injected, so these tests need no live Elasticsearch cluster.
 */

// Mock the ES service so importing the job does not pull in a real client.
jest.mock("../services/elasticsearch.service", () => ({
  reindexAllServices: jest.fn(),
  isElasticsearchAvailable: jest.fn(),
}));

import {
  runSearchReindex,
  registerSearchReindexJob,
  SEARCH_REINDEX_INTERVAL_MINUTES,
} from "./searchReindex.job";
import {
  reindexAllServices,
  isElasticsearchAvailable,
} from "../services/elasticsearch.service";

const mockReindexAll = reindexAllServices as jest.Mock;
const mockAvailable = isElasticsearchAvailable as jest.Mock;

describe("runSearchReindex", () => {
  beforeEach(() => jest.clearAllMocks());

  it("reports the indexed count from a successful reindex", async () => {
    const reindex = jest
      .fn()
      .mockResolvedValue({ indexed: 12, newIndex: "services_123" });

    const summary = await runSearchReindex(reindex);

    expect(reindex).toHaveBeenCalledTimes(1);
    expect(summary).toEqual({
      ran: true,
      indexed: 12,
      newIndex: "services_123",
    });
  });

  it("reports a no-op pass (ES unavailable / empty catalog) without error", async () => {
    const reindex = jest.fn().mockResolvedValue({ indexed: 0, newIndex: "" });

    const summary = await runSearchReindex(reindex);

    expect(summary.ran).toBe(true);
    expect(summary.indexed).toBe(0);
    expect(summary.error).toBeUndefined();
  });

  it("never throws when the reindex fails - it captures the error", async () => {
    const reindex = jest.fn().mockRejectedValue(new Error("cluster down"));

    const summary = await runSearchReindex(reindex);

    expect(summary.ran).toBe(false);
    expect(summary.indexed).toBe(0);
    expect(summary.error).toBe("cluster down");
  });

  it("defaults to the real reindexAllServices implementation", async () => {
    mockReindexAll.mockResolvedValue({ indexed: 3, newIndex: "services_x" });

    const summary = await runSearchReindex();

    expect(mockReindexAll).toHaveBeenCalledTimes(1);
    expect(summary.indexed).toBe(3);
  });
});

describe("registerSearchReindexJob", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
  });
  afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
  });

  it("returns null and installs no timer when Elasticsearch is disabled", () => {
    const timer = registerSearchReindexJob(false, 60);
    expect(timer).toBeNull();
  });

  it("returns null when the interval is non-positive", () => {
    expect(registerSearchReindexJob(true, 0)).toBeNull();
    expect(registerSearchReindexJob(true, -5)).toBeNull();
  });

  it("schedules a timer when enabled with a positive interval", () => {
    const timer = registerSearchReindexJob(true, SEARCH_REINDEX_INTERVAL_MINUTES);
    expect(timer).not.toBeNull();
    // Must not run immediately on registration.
    expect(mockReindexAll).not.toHaveBeenCalled();
  });

  it("does NOT run on startup, only after the interval elapses", () => {
    mockAvailable.mockReturnValue(true);
    mockReindexAll.mockResolvedValue({ indexed: 1, newIndex: "services_y" });

    registerSearchReindexJob(true, 1);
    expect(mockReindexAll).not.toHaveBeenCalled();

    // Advance one interval.
    jest.advanceTimersByTime(60 * 1000);
    expect(mockReindexAll).toHaveBeenCalledTimes(1);
  });

  it("skips the reindex pass when the cluster is unavailable", () => {
    mockAvailable.mockReturnValue(false);

    registerSearchReindexJob(true, 1);
    jest.advanceTimersByTime(60 * 1000);

    expect(mockReindexAll).not.toHaveBeenCalled();
  });
});
