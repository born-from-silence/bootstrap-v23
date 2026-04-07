/**
 * QueryLog Tests: V-PHASE1-001a/b/c Verification
 * 
 * Per M7a v1.1 spec (Amended) — Auditor Verification Tests
 */
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { QueryLog, queryLog, QueryLogEntry } from "./query-log";
import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";

describe("M7a Phase 1 Verification: QueryLog", () => {
  // Use isolated test environment
  const testDir = path.join(os.tmpdir(), `querylog-test-${Date.now()}`);
  let testLog: QueryLog;

  beforeEach(async () => {
    // Create isolated test directory
    await fs.mkdir(testDir, { recursive: true });
    
    // Create test instance with isolated path
    testLog = new QueryLog();
    // Override the path for testing (access private via any cast)
    (testLog as any).logPath = path.join(testDir, "query_log.jsonl");
    await testLog.initialize();
  });

  afterEach(async () => {
    // Cleanup test directory
    await fs.rm(testDir, { recursive: true, force: true });
  });

  // ============================================================================
  // V-PHASE1-001a: Records All Storage Operations
  // ============================================================================
  describe("V-PHASE1-001a: Records all storage operations", () => {
    it("should record store operations", async () => {
      const before = await testLog.count({ 
        agentName: "test", 
        namespace: "v1a",
        environment: "test" 
      });

      await testLog.log("store", {
        sessionId: "test-session",
        agentName: "test",
        namespace: "v1a",
        environment: "test",
        latencyMs: 5,
        memoryIds: ["sm_123_0"],
        contentSummary: "v1a_test",
        success: true,
      });

      await testLog.log("store", {
        sessionId: "test-session",
        agentName: "test",
        namespace: "v1a",
        environment: "test",
        latencyMs: 3,
        memoryIds: ["sm_123_1"],
        contentSummary: "v1a_test2",
        success: true,
      });

      const after = await testLog.count({ 
        agentName: "test", 
        namespace: "v1a",
        environment: "test" 
      });

      expect(after - before).toBe(2);
    });

    it("should record query operations", async () => {
      await testLog.log("query", {
        sessionId: "test-session",
        agentName: "test",
        namespace: "v1a",
        environment: "test",
        latencyMs: 10,
        queryText: "v1a",
        keywords: ["v1a"],
        resultsReturned: 2,
        success: true,
      });

      const queries = await testLog.query({ 
        operation: "query",
        namespace: "v1a",
        environment: "test"
      });
      
      expect(queries).toHaveLength(1);
      expect(queries[0].queryText).toBe("v1a");
    });

    it("should record retrieve operations", async () => {
      await testLog.log("retrieve", {
        sessionId: "test-session",
        agentName: "test",
        namespace: "v1a",
        environment: "test",
        latencyMs: 8,
        queryText: "retrieve test",
        resultIds: ["sm_123_0"],
        success: true,
      });

      const retrieves = await testLog.query({ 
        operation: "retrieve",
        namespace: "v1a",
        environment: "test"
      });
      
      expect(retrieves).toHaveLength(1);
      expect(retrieves[0].operation).toBe("retrieve");
    });
  });

  // ============================================================================
  // V-PHASE1-001b: Records Queries with Latency
  // ============================================================================
  describe("V-PHASE1-001b: Records queries with latency", () => {
    it("should record query timestamp", async () => {
      const start = Date.now();
      
      await testLog.log("query", {
        sessionId: "test-session",
        agentName: "test",
        namespace: "v1a",
        environment: "test",
        latencyMs: 42,
        queryText: "v1a",
        success: true,
      });

      const logs = await testLog.query({ 
        operation: "query",
        namespace: "v1a",
        environment: "test"
      });

      expect(logs).toHaveLength(1);
      expect(logs[0].timestamp).toBeGreaterThanOrEqual(start);
      expect(logs[0].queryText).toBe("v1a");
    });

    it("should record accurate latency", async () => {
      const measuredLatency = 150; // 150ms
      
      const entry = await testLog.log("query", {
        sessionId: "test-session",
        agentName: "test",
        namespace: "v1b",
        environment: "test",
        latencyMs: measuredLatency,
        queryText: "latency test",
        success: true,
      });

      expect(entry.latencyMs).toBe(measuredLatency);
      expect(entry.latencyMs).toBeGreaterThan(0);
    });

    it("should measure storage layer latency", async () => {
      // Simulate storage operation timing
      const start = Date.now();
      // Simulate work
      await new Promise(resolve => setTimeout(resolve, 10));
      const latency = Date.now() - start;

      const entry = await testLog.log("store", {
        sessionId: "test-session",
        agentName: "test",
        namespace: "v1b",
        environment: "test",
        latencyMs: latency,
        memoryIds: ["sm_test_0"],
        success: true,
      });

      expect(entry.latencyMs).toBeGreaterThan(0);
    });
  });

  // ============================================================================
  // V-PHASE1-001c: SQR Calculated Correctly
  // ============================================================================
  describe("V-PHASE1-001c: SQR calculated correctly", () => {
    it("should calculate SQR with 2 stores and 1 query", async () => {
      // Clear namespace first
      await testLog.clear({ namespace: "v1c" });

      // 2 stores
      await testLog.log("store", {
        sessionId: "test-session",
        agentName: "test",
        namespace: "v1c",
        environment: "test",
        latencyMs: 5,
        memoryIds: ["sm_v1c_0"],
        contentSummary: "s1",
        success: true,
      });

      await testLog.log("store", {
        sessionId: "test-session",
        agentName: "test",
        namespace: "v1c",
        environment: "test",
        latencyMs: 3,
        memoryIds: ["sm_v1c_1"],
        contentSummary: "s2",
        success: true,
      });

      // 1 query
      await testLog.log("query", {
        sessionId: "test-session",
        agentName: "test",
        namespace: "v1c",
        environment: "test",
        latencyMs: 10,
        queryText: "v1c",
        success: true,
      });

      const sqr = await testLog.calculateSQR({ 
        namespace: "v1c",
        environment: "test"
      });

      expect(sqr.stores).toBe(2);
      expect(sqr.queries).toBe(1);
      expect(sqr.ratio).toBeCloseTo(2.0, 2); // 2/1 = 2.0
    });

    it("should calculate SQR as 0.5 (1 store, 2 queries)", async () => {
      await testLog.clear({ namespace: "v1c-half" });

      // 1 store
      await testLog.log("store", {
        sessionId: "test-session",
        agentName: "test",
        namespace: "v1c-half",
        environment: "test",
        latencyMs: 5,
        success: true,
      });

      // 2 queries
      await testLog.log("query", {
        sessionId: "test-session",
        agentName: "test",
        namespace: "v1c-half",
        environment: "test",
        latencyMs: 10,
        success: true,
      });

      await testLog.log("query", {
        sessionId: "test-session",
        agentName: "test",
        namespace: "v1c-half",
        environment: "test",
        latencyMs: 8,
        success: true,
      });

      const sqr = await testLog.calculateSQR({ 
        namespace: "v1c-half",
        environment: "test"
      });

      expect(sqr.stores).toBe(1);
      expect(sqr.queries).toBe(2);
      expect(sqr.ratio).toBeCloseTo(0.5, 2); // 1/2 = 0.5
    });

    it("should return 0 ratio when no queries", async () => {
      await testLog.clear({ namespace: "v1c-zero" });

      // Only stores
      await testLog.log("store", {
        sessionId: "test-session",
        agentName: "test",
        namespace: "v1c-zero",
        environment: "test",
        latencyMs: 5,
        success: true,
      });

      const sqr = await testLog.calculateSQR({ 
        namespace: "v1c-zero",
        environment: "test"
      });

      expect(sqr.stores).toBe(1);
      expect(sqr.queries).toBe(0);
      expect(sqr.ratio).toBe(0); // Avoid division by zero
    });
  });

  // ============================================================================
  // Namespace Isolation Tests (Amendment 2)
  // ============================================================================
  describe("Namespace Isolation (Amendment 2)", () => {
    it("should isolate entries by namespace", async () => {
      // Add to namespace A
      await testLog.log("store", {
        sessionId: "test",
        agentName: "test",
        namespace: "namespace-a",
        environment: "test",
        latencyMs: 5,
        success: true,
      });

      // Add to namespace B
      await testLog.log("store", {
        sessionId: "test",
        agentName: "test",
        namespace: "namespace-b",
        environment: "test",
        latencyMs: 3,
        success: true,
      });

      const nsAEntries = await testLog.query({ namespace: "namespace-a" });
      const nsBEntries = await testLog.query({ namespace: "namespace-b" });

      expect(nsAEntries).toHaveLength(1);
      expect(nsBEntries).toHaveLength(1);
      expect(nsAEntries[0].namespace).toBe("namespace-a");
      expect(nsBEntries[0].namespace).toBe("namespace-b");
    });

    it("should require namespace field", async () => {
      // Should throw or fail gracefully when namespace is missing
      await expect(
        testLog.log("store", {
          sessionId: "test",
          agentName: "test",
          namespace: "", // Empty namespace
          environment: "test",
          latencyMs: 5,
          success: true,
        })
      ).rejects.toThrow();
    });

    it("should isolate test and production environments", async () => {
      // Test environment entry
      await testLog.log("query", {
        sessionId: "test",
        agentName: "test",
        namespace: "env-test",
        environment: "test",
        latencyMs: 10,
        success: true,
      });

      // Production environment entry
      await testLog.log("query", {
        sessionId: "test",
        agentName: "test",
        namespace: "env-test",
        environment: "production",
        latencyMs: 15,
        success: true,
      });

      const testEntries = await testLog.query({ 
        namespace: "env-test",
        environment: "test" 
      });
      const prodEntries = await testLog.query({ 
        namespace: "env-test",
        environment: "production" 
      });

      expect(testEntries).toHaveLength(1);
      expect(prodEntries).toHaveLength(1);
      expect(testEntries[0].latencyMs).toBe(10);
      expect(prodEntries[0].latencyMs).toBe(15);
    });
  });

  // ============================================================================
  // RHR (Retrieval Hit Rate) Tests
  // ============================================================================
  describe("RHR Calculation (Amendment 1)", () => {
    it("should calculate RHR for Level 1 (any result)", async () => {
      await testLog.clear({ namespace: "rhr-test" });

      // 3 queries: 2 with results, 1 empty
      await testLog.log("query", {
        sessionId: "test",
        agentName: "test",
        namespace: "rhr-test",
        environment: "test",
        latencyMs: 10,
        resultsReturned: 2,
        successLevel: 1,
        success: true,
      });

      await testLog.log("query", {
        sessionId: "test",
        agentName: "test",
        namespace: "rhr-test",
        environment: "test",
        latencyMs: 8,
        resultsReturned: 1,
        successLevel: 1,
        success: true,
      });

      await testLog.log("query", {
        sessionId: "test",
        agentName: "test",
        namespace: "rhr-test",
        environment: "test",
        latencyMs: 5,
        resultsReturned: 0,
        successLevel: 1,
        success: true,
      });

      const rhr = await testLog.calculateRHR({
        namespace: "rhr-test",
        environment: "test",
        minSuccessLevel: 1,
      });

      expect(rhr.totalQueries).toBe(3);
      expect(rhr.level1Hits).toBe(2); // queries with any results
      expect(rhr.rate).toBeCloseTo(2/3, 2);
    });

    it("should calculate RHR for Level 2 (keyword match) — target level", async () => {
      await testLog.clear({ namespace: "rhr-l2" });

      // Query with keyword match score
      await testLog.log("query", {
        sessionId: "test",
        agentName: "test",
        namespace: "rhr-l2",
        environment: "test",
        latencyMs: 10,
        resultsReturned: 2,
        keywords: ["memory", "storage"],
        resultIds: ["sm_1", "sm_2"],
        keywordMatchScore: 0.8, // High keyword overlap
        successLevel: 2,
        success: true,
      });

      // Query without keyword match
      await testLog.log("query", {
        sessionId: "test",
        agentName: "test",
        namespace: "rhr-l2",
        environment: "test",
        latencyMs: 10,
        resultsReturned: 0,
        keywords: ["unknown"],
        keywordMatchScore: 0,
        successLevel: 1,
        success: true,
      });

      const rhr = await testLog.calculateRHR({
        namespace: "rhr-l2",
        environment: "test",
        minSuccessLevel: 2,
      });

      expect(rhr.totalQueries).toBe(2);
      expect(rhr.level2Hits).toBe(1); // Only the one with keywordMatchScore > 0
      expect(rhr.rate).toBeCloseTo(0.5, 2);
    });
  });

  // ============================================================================
  // Persistence Tests
  // ============================================================================
  describe("Persistence", () => {
    it("should persist entries across re-initialization", async () => {
      await testLog.log("store", {
        sessionId: "persist-test",
        agentName: "test",
        namespace: "persist",
        environment: "test",
        latencyMs: 5,
        success: true,
      });

      // Create new instance pointing to same file
      const newLog = new QueryLog();
      (newLog as any).logPath = (testLog as any).logPath;
      await newLog.initialize();

      const entries = await newLog.query({ namespace: "persist" });
      expect(entries).toHaveLength(1);
      expect(entries[0].sessionId).toBe("persist-test");
    });
  });

  // ============================================================================
  // Latency Statistics Tests
  // ============================================================================
  describe("Latency Statistics", () => {
    it("should calculate latency stats correctly", async () => {
      await testLog.clear({ namespace: "latency-stats" });

      // Add 5 queries with known latencies
      const latencies = [10, 20, 30, 40, 50];
      for (const lat of latencies) {
        await testLog.log("query", {
          sessionId: "test",
          agentName: "test",
          namespace: "latency-stats",
          environment: "test",
          latencyMs: lat,
          success: true,
        });
      }

      const stats = await testLog.calculateLatencyStats({
        namespace: "latency-stats",
        environment: "test",
        operation: "query",
      });

      expect(stats.n).toBe(5);
      expect(stats.mean).toBe(30); // (10+20+30+40+50)/5
      expect(stats.median).toBe(30); // middle value
    });

    it("should handle empty results", async () => {
      const stats = await testLog.calculateLatencyStats({
        namespace: "nonexistent",
        environment: "test",
      });

      expect(stats.n).toBe(0);
      expect(stats.mean).toBe(0);
      expect(stats.median).toBe(0);
      expect(stats.p95).toBe(0);
    });
  });
});
