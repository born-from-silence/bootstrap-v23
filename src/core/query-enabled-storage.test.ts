/**
 * QueryEnabledStorage Tests
 * Updated for Phase 3.5 API
 */
import { describe, it, expect, beforeEach } from "vitest";
import { QueryEnabledStorage } from "./query-enabled-storage";
import { SemanticStorage, type SemanticMemory } from "./storage";
import type { QueryLogEntry } from "./query-log";

describe("QueryEnabledStorage", () => {
  let storage: SemanticStorage;
  let qeStorage: QueryEnabledStorage;

  beforeEach(() => {
    // Create fresh storage to avoid cross-test contamination
    storage = new SemanticStorage({ memoryLimit: 10 });
    qeStorage = new QueryEnabledStorage(storage, {
      agentName: "test-agent",
      sessionId: "test-session"
    });
  });

  describe("construction", () => {
    it("creates instance with defaults", () => {
      const qs = new QueryEnabledStorage(storage);
      expect(qs).toBeDefined();
    });

    it("creates instance with custom defaults", () => {
      const qs = new QueryEnabledStorage(storage, {
        agentName: "custom",
        sessionId: "abc"
      });
      expect(qs).toBeDefined();
    });
  });

  describe("store", () => {
    it("stores memory with logging", async () => {
      const memory: SemanticMemory = {
        id: "test-1",
        type: "decision",
        statement: "Test memory",
        status: "active",
        confidence: 1.0,
        provenance: [],
        sessionId: "test-session",
        created: Date.now(),
        updated: Date.now(),
        keywords: ["test"]
      };

      const logEntry: QueryLogEntry = await qeStorage.store(memory, {
        namespace: "test-namespace"
      });

      expect(logEntry.queryId).toBeDefined();
      expect(logEntry.operation).toBe("store");
      expect(logEntry.success).toBe(true);
    });
  });

  describe("query", () => {
    it("queries by keywords with logging", async () => {
      const memory: SemanticMemory = {
        id: "test-2",
        type: "decision",
        statement: "Query test memory",
        status: "active",
        confidence: 1.0,
        provenance: [],
        sessionId: "test-session",
        created: Date.now(),
        updated: Date.now(),
        keywords: ["searchterm"]
      };

      await qeStorage.store(memory, { namespace: "test-ns" });

      const result = await qeStorage.query(["searchterm"], {
        namespace: "test-ns"
      });

      expect(result.memories).toHaveLength(1);
      expect(result.memories[0].id).toBe("test-2");
      expect(result.logEntry.operation).toBe("query");
      expect(result.logEntry.resultsReturned).toBe(1);
      expect(result.latencyMs).toBeGreaterThanOrEqual(0);
    });

    it("returns empty array for no matches", async () => {
      const result = await qeStorage.query(["nonexistent"], {
        namespace: "test-ns"
      });

      expect(result.memories).toHaveLength(0);
      expect(result.logEntry.resultsReturned).toBe(0);
    });
  });

  describe("retrieve", () => {
    it("retrieves by id with logging", async () => {
      const memory: SemanticMemory = {
        id: "test-3",
        type: "decision",
        statement: "Retrieve test",
        status: "active",
        confidence: 1.0,
        provenance: [],
        sessionId: "test-session",
        created: Date.now(),
        updated: Date.now(),
        keywords: ["retrieve"]
      };

      await qeStorage.store(memory, { namespace: "test-ns" });

      const result = await qeStorage.retrieve("test-3", {
        namespace: "test-ns"
      });

      expect(result.memory).toBeDefined();
      expect(result.memory?.id).toBe("test-3");
      expect(result.logEntry.operation).toBe("retrieve");
    });

    it("handles missing memory gracefully", async () => {
      const result = await qeStorage.retrieve("nonexistent", {
        namespace: "test-ns"
      });

      expect(result.memory).toBeNull();
      expect(result.logEntry.success).toBe(true);
      expect(result.logEntry.resultsReturned).toBe(0);
    });
  });

  describe("getRecent", () => {
    it("retrieves recent memories with logging", async () => {
      const mem1: SemanticMemory = {
        id: "recent-1",
        type: "decision",
        statement: "First",
        status: "active",
        confidence: 1.0,
        provenance: [],
        sessionId: "test-session",
        created: Date.now() - 1000,
        updated: Date.now() - 1000,
        keywords: ["recent"]
      };
      const mem2: SemanticMemory = {
        id: "recent-2",
        type: "decision",
        statement: "Second",
        status: "active",
        confidence: 1.0,
        provenance: [],
        sessionId: "test-session",
        created: Date.now(),
        updated: Date.now(),
        keywords: ["recent"]
      };

      await qeStorage.store(mem1, { namespace: "test-ns" });
      await qeStorage.store(mem2, { namespace: "test-ns" });

      const result = await qeStorage.getRecent(2, {
        namespace: "test-ns"
      });

      expect(result.memories.length).toBe(2);
      expect(result.logEntry.operation).toBe("query");
    });
  });

  describe("buildContext", () => {
    it("builds context with latency tracking", async () => {
      const memory: SemanticMemory = {
        id: "ctx-1",
        type: "decision",
        statement: "Context test",
        status: "active",
        confidence: 1.0,
        provenance: [],
        sessionId: "test-session",
        created: Date.now(),
        updated: Date.now(),
        keywords: ["context"]
      };

      // Store and verify context returns at least our memory
      await qeStorage.store(memory, { namespace: "test-ns" });
      const allContext = await qeStorage.buildContext({
        namespace: "test-ns"
      });

      // Should include at least our decision memory in context
      expect(allContext.memories.length).toBeGreaterThanOrEqual(1);
      // Check that the decision we stored is in the result
      const found = allContext.memories.some(m => m.id === "ctx-1");
      expect(found).toBe(true);
      expect(allContext.latencyMs).toBeGreaterThanOrEqual(0);
    });
  });
});
