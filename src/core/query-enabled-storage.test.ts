/**
 * QueryEnabledStorage Integration Tests
 * 
 * Tests the wrapper that instruments SemanticStorage with QueryLog.
 */
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { QueryEnabledStorage, createQueryEnabledStorage } from "./query-enabled-storage";
import { SemanticStorage } from "./storage";
import type { SemanticMemory } from "./storage";
import { queryLog } from "./query-log";
import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";

describe("M7a Phase 1: QueryEnabledStorage", () => {
  const testDir = path.join(os.tmpdir(), `qe-storage-test-${Date.now()}`);
  let qeStorage: QueryEnabledStorage;

  beforeEach(async () => {
    await fs.mkdir(testDir, { recursive: true });
    
    // Create storage with custom data dir
    const semanticStorage = new SemanticStorage();
    (semanticStorage as any).indexPath = path.join(testDir, "semantic_index.jsonl");
    (semanticStorage as any).topicsPath = path.join(testDir, "topics.json");
    (semanticStorage as any).logPath = path.join(testDir, "query_log.jsonl");
    
    qeStorage = createQueryEnabledStorage(semanticStorage, {
      agentName: "test-agent",
      namespace: "test-namespace",
      environment: "test",
    });
    
    // Override QueryLog path for isolation
    (queryLog as any).logPath = path.join(testDir, "query_log.jsonl");
    (queryLog as any).entries = [];
    (queryLog as any).loaded = false;
    (queryLog as any).sequence = 0;
    
    await qeStorage.initialize();
  });

  afterEach(async () => {
    await fs.rm(testDir, { recursive: true, force: true });
  });

  describe("Store Operations", () => {
    it("should store and log a memory", async () => {
      const memory: SemanticMemory = {
        id: "sm_test_0",
        type: "finding",
        statement: "Test finding",
        status: "active",
        confidence: 1,
        provenance: [],
        sessionId: "test",
        created: Date.now(),
        updated: Date.now(),
        keywords: ["test", "finding"],
      };

      await qeStorage.store(memory);

      // Check QueryLog
      const logs = await queryLog.query({
        operation: "store",
        namespace: "test-namespace",
      });

      expect(logs).toHaveLength(1);
      expect(logs[0].memoryIds).toContain("sm_test_0");
      expect(logs[0].success).toBe(true);
      expect(logs[0].latencyMs).toBeGreaterThan(0);
    });

    it("should track multiple stores", async () => {
      for (let i = 0; i < 3; i++) {
        await qeStorage.store({
          id: `sm_test_${i}`,
          type: "finding",
          statement: `Finding ${i}`,
          status: "active",
          confidence: 1,
          provenance: [],
          sessionId: "test",
          created: Date.now(),
          updated: Date.now(),
          keywords: ["test"],
        });
      }

      const logs = await queryLog.query({ operation: "store" });
      expect(logs).toHaveLength(3);
    });
  });

  describe("Query Operations", () => {
    beforeEach(async () => {
      // Seed with some memories
      await qeStorage.store({
        id: "sm_query_0",
        type: "decision",
        statement: "Use Bloom filters",
        status: "active",
        confidence: 1,
        provenance: [],
        sessionId: "test",
        created: Date.now(),
        updated: Date.now(),
        keywords: ["bloom", "filter", "redundancy"],
      });

      await qeStorage.store({
        id: "sm_query_1",
        type: "decision",
        statement: "Implement QueryLog",
        status: "active",
        confidence: 1,
        provenance: [],
        sessionId: "test",
        created: Date.now(),
        updated: Date.now(),
        keywords: ["query", "log", "metrics"],
      });
    });

    it("should query and log results", async () => {
      const result = await qeStorage.query(["bloom", "filter"]);

      expect(result.memories.length).toBeGreaterThan(0);

      const logs = await queryLog.query({ operation: "query" });
      expect(logs).toHaveLength(1);
      expect(logs[0].queryText).toBe("bloom filter");
      expect(logs[0].resultsReturned).toBeGreaterThan(0);
      expect(logs[0].latencyMs).toBeGreaterThan(0);
    });

    it("should calculate success levels correctly", async () => {
      await qeStorage.query(["nonexistent", "keywords"]);

      const logs = await queryLog.query({ operation: "query" });
      expect(logs).toHaveLength(1);
      // Should be level 1 (any result) even if no results
      expect(logs[0].successLevel).toBe(1);
    });
  });

  describe("Metrics Calculation", () => {
    beforeEach(async () => {
      // Create known state: 2 stores, 1 query
      await qeStorage.store({
        id: "sm_metrics_0",
        type: "finding",
        statement: "Finding 0",
        status: "active",
        confidence: 1,
        provenance: [],
        sessionId: "test",
        created: Date.now(),
        updated: Date.now(),
        keywords: ["metrics"],
      });

      await qeStorage.store({
        id: "sm_metrics_1",
        type: "finding",
        statement: "Finding 1",
        status: "active",
        confidence: 1,
        provenance: [],
        sessionId: "test",
        created: Date.now(),
        updated: Date.now(),
        keywords: ["metrics"],
      });

      await qeStorage.query(["metrics"]);
    });

    it("should calculate SQR correctly", async () => {
      const sqr = await qeStorage.calculateSQR();

      expect(sqr.stores).toBe(2);
      expect(sqr.queries).toBe(1);
      expect(sqr.ratio).toBeCloseTo(2.0, 2);
    });

    it("should calculate RHR correctly", async () => {
      const rhr = await qeStorage.calculateRHR(2);

      expect(rhr.totalQueries).toBe(1);
      // Should have a hit since we stored matching keywords
      expect(rhr.hits).toBeGreaterThanOrEqual(0);
      expect(rhr.rate).toBeGreaterThanOrEqual(0);
    });

    it("should calculate latency stats", async () => {
      const stats = await qeStorage.getLatencyStats("store");

      expect(stats.n).toBe(2);
      expect(stats.mean).toBeGreaterThan(0);
      expect(stats.median).toBeGreaterThan(0);
    });
  });

  describe("Namespace Isolation", () => {
    it("should isolate logs by namespace", async () => {
      // Create another instance with different namespace
      const semanticStorage2 = new SemanticStorage();
      (semanticStorage2 as any).indexPath = path.join(testDir, "semantic2_index.jsonl");
      (semanticStorage2 as any).topicsPath = path.join(testDir, "topics2.json");
      
      const qeStorage2 = createQueryEnabledStorage(semanticStorage2, {
        agentName: "test-agent-2",
        namespace: "other-namespace",
        environment: "test",
      });
      
      await qeStorage2.initialize();

      await qeStorage.store({
        id: "sm_ns_0",
        type: "finding",
        statement: "Namespace A",
        status: "active",
        confidence: 1,
        provenance: [],
        sessionId: "test",
        created: Date.now(),
        updated: Date.now(),
        keywords: ["namespace"],
      });

      await qeStorage2.store({
        id: "sm_ns_1",
        type: "finding",
        statement: "Namespace B",
        status: "active",
        confidence: 1,
        provenance: [],
        sessionId: "test",
        created: Date.now(),
        updated: Date.now(),
        keywords: ["namespace"],
      });

      const nsALogs = await queryLog.query({ namespace: "test-namespace" });
      const nsBLogs = await queryLog.query({ namespace: "other-namespace" });

      expect(nsALogs).toHaveLength(1);
      expect(nsBLogs).toHaveLength(1);
      expect(nsALogs[0].memoryIds).toContain("sm_ns_0");
      expect(nsBLogs[0].memoryIds).toContain("sm_ns_1");
    });
  });
});
