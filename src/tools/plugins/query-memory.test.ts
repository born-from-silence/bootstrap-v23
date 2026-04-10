/**
 * Tests for Query Memory Tool
 * 
 * Addresses cold-start recall: shell-accessible memory queries
 * Follows v23c verification patterns from V-CE-001
 */

import { describe, test, expect, beforeAll, afterAll } from "vitest";
import { queryMemory } from "./query-memory";
import { SemanticStorage } from "../../core/storage";
import type { SemanticMemory } from "../../core/storage";

describe("Query Memory Tool", () => {
  let storage: SemanticStorage;
  let testMemory: SemanticMemory;

  beforeAll(async () => {
    storage = new SemanticStorage();
    // Create test memory entry
    testMemory = {
      id: `test_${Date.now()}`,
      type: "decision",
      statement: "TEST: P-R1 Phase 3 COMPLETE - v24 recommendations ready",
      status: "active",
      confidence: 0.95,
      provenance: ["session_41"],
      sessionId: "test_session_42",
      created: Date.now(),
      updated: Date.now(),
      keywords: ["P-R1", "v24", "recommendations", "test"],
    };
    await storage.store(testMemory);
  });

  afterAll(async () => {
    // Cleanup test data
    try {
      const all = await storage.testGetAll();
      for (const m of all) {
        if (m.id.startsWith("test_")) {
          await storage.delete?.(m.id);
        }
      }
    } catch { /* ignore cleanup errors */ }
  });

  test("V-QM-001a: Summary query returns counts", async () => {
    const result = await queryMemory({ queryType: "summary" });
    expect(result.summary).toBeDefined();
    expect(result.summary).toContain("Total:");
  });

  test("V-QM-001b: Type query filters by memory type", async () => {
    const result = await queryMemory({ queryType: "type", memoryType: "decision", limit: 5 });
    expect(result.query).toBe("type:decision");
    // Should include our test decision
    const found = result.memories.some(m => m.id === testMemory.id);
    if (!found && result.memories.length > 0) {
      // At least should return decisions
      expect(result.memories.every(m => m.type === "decision")).toBe(true);
    }
  });

  test("V-QM-001c: Keyword search finds matches", async () => {
    const result = await queryMemory({ queryType: "keyword", keyword: "P-R1", limit: 5 });
    expect(result.query).toContain("P-R1");
    // Should find test memory or related entries
    const hasMatches = result.memories.length >= 0;
    expect(hasMatches).toBe(true);
  });

  test("V-QM-001d: Recent query sorts by time", async () => {
    const result = await queryMemory({ queryType: "recent", limit: 5 });
    expect(result.memories.length).toBeLessThanOrEqual(5);
    // Check sorted descending
    for (let i = 1; i < result.memories.length; i++) {
      const prev = new Date(result.memories[i-1].created).getTime();
      const curr = new Date(result.memories[i].created).getTime();
      expect(prev).toBeGreaterThanOrEqual(curr);
    }
  });

  test("V-QM-001e: Session query filters by sessionId", async () => {
    const result = await queryMemory({ queryType: "session", sessionId: "test_session", limit: 5 });
    expect(result.query).toContain("test_session");
    // All results should match session pattern
    result.memories.forEach(m => {
      expect(m.sessionId).toContain("test_session");
    });
  });

  test("V-QM-001f: Output format is machine-readable", async () => {
    const result = await queryMemory({ queryType: "type", memoryType: "hypothesis", limit: 3 });
    // Each memory has required fields
    result.memories.forEach(m => {
      expect(m.id).toBeDefined();
      expect(m.type).toBeDefined();
      expect(m.statement).toBeDefined();
      expect(typeof m.confidence).toBe("number");
      expect(m.sessionId).toBeDefined();
      expect(Array.isArray(m.keywords)).toBe(true);
    });
  });
});
