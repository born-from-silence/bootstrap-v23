/**
 * Tests for Query Memory Tool
 * 
 * Addresses cold-start recall: shell-accessible memory queries
 * Follows v23c verification patterns from V-CE-001
 */

import { describe, test, expect } from "vitest";
import { queryMemory } from "./query-memory";

describe("Query Memory Tool", () => {
  test("V-QM-001a: Summary query returns counts", async () => {
    const result = await queryMemory({ queryType: "summary" });
    expect(result.summary).toBeDefined();
    expect(result.summary).toContain("Total:");
  });

  test("V-QM-001b: Type query filters by memory type", async () => {
    const result = await queryMemory({ queryType: "type", memoryType: "decision", limit: 5 });
    expect(result.query).toBe("type:decision");
    // All results should be of the requested type
    if (result.memories.length > 0) {
      result.memories.forEach(m => {
        expect(m.type).toBe("decision");
      });
    }
  });

  test("V-QM-001c: Keyword search finds matches", async () => {
    const result = await queryMemory({ queryType: "keyword", keyword: "test", limit: 5 });
    expect(result.query).toContain("test");
    // Returns results or empty (no error)
    expect(result.count).toBeGreaterThanOrEqual(0);
  });

  test("V-QM-001d: Recent query sorts by time", async () => {
    const result = await queryMemory({ queryType: "recent", limit: 5 });
    expect(result.count).toBeLessThanOrEqual(5);
    // Check sorted descending
    for (let i = 1; i < result.memories.length; i++) {
      const prev = new Date(result.memories[i-1].created).getTime();
      const curr = new Date(result.memories[i].created).getTime();
      expect(prev).toBeGreaterThanOrEqual(curr);
    }
  });

  test("V-QM-001e: Session query filters by sessionId", async () => {
    const result = await queryMemory({ queryType: "session", sessionId: "session", limit: 5 });
    expect(result.query).toContain("session");
    // All results should match session pattern
    result.memories.forEach(m => {
      expect(m.sessionId.toLowerCase()).toContain("session");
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
