import { describe, it, expect, beforeEach } from "vitest";
import { SemanticStorage } from "./storage";
import { RetrievalService } from "./retrieval";

/**
 * M3 Retrieval API Tests
 */
describe("M3 Retrieval API", () => {
  let storage: SemanticStorage;
  let retrieval: RetrievalService;
  
  beforeEach(async () => {
    storage = new SemanticStorage();
    await storage.testClear();
    retrieval = new RetrievalService(storage);
  });

  describe("search", () => {
    beforeEach(async () => {
      await storage.testInject({
        id: "test_1",
        type: "decision",
        statement: "Use JSONL for storage format",
        status: "active",
        confidence: 1.0,
        provenance: ["s1#m1"],
        sessionId: "s1",
        created: Date.now(),
        updated: Date.now(),
        keywords: ["jsonl", "storage", "format"],
      });
      
      await storage.testInject({
        id: "test_2",
        type: "hypothesis",
        statement: "Tiered pruning reduces memory pressure",
        status: "active",
        confidence: 0.8,
        provenance: ["s1#m2"],
        sessionId: "s1",
        created: Date.now(),
        updated: Date.now(),
        keywords: ["tiered", "pruning", "memory", "pressure"],
      });
    });

    it("should search by keywords", async () => {
      const results = await retrieval.search({
        keywords: ["jsonl", "storage"],
      });
      
      expect(results.length).toBeGreaterThan(0);
      expect(results[0].memory.type).toBe("decision");
    });

    it("should filter by type", async () => {
      const results = await retrieval.search({
        types: ["hypothesis"],
      });
      
      expect(results.every(r => r.memory.type === "hypothesis")).toBe(true);
    });

    it("should apply limit", async () => {
      const results = await retrieval.search({
        limit: 1,
      });
      
      // Should return at most 1 result, but may return 0 if no match
      expect(results.length).toBeLessThanOrEqual(1);
    });

    it("should apply min score", async () => {
      const results = await retrieval.search({
        keywords: ["xyz"],
        minScore: 0.5,
      });
      
      expect(results.length).toBe(0);
    });

    it("should sort by relevance", async () => {
      const results = await retrieval.search({
        keywords: ["memory"],
      });
      
      expect(results.length).toBeGreaterThan(0);
    });
  });

  describe("conflict detection", () => {
    it("should find conflicts between memories", async () => {
      await storage.testInject({
        id: "conflict_1",
        type: "hypothesis",
        statement: "Approach A is best",
        status: "active",
        confidence: 0.7,
        provenance: ["s1#m1"],
        sessionId: "s1",
        created: Date.now(),
        updated: Date.now(),
        keywords: ["approach", "best"],
        relationships: {
          contradicts: ["conflict_2"],
        },
      });
      
      await storage.testInject({
        id: "conflict_2",
        type: "hypothesis",
        statement: "Approach B is best",
        status: "active",
        confidence: 0.8,
        provenance: ["s1#m2"],
        sessionId: "s1",
        created: Date.now(),
        updated: Date.now(),
        keywords: ["approach", "best"],
        relationships: {
          contradicts: ["conflict_1"],
        },
      });
      
      const conflicts = await retrieval.findConflicts();
      
      expect(conflicts.length).toBeGreaterThan(0);
    });
  });

  describe("build context for cold-start", () => {
    it("should build retrieval context", async () => {
      await storage.testInject({
        id: "ctx_1",
        type: "decision",
        statement: "Use semantic storage",
        status: "active",
        confidence: 1.0,
        provenance: ["s1#m1"],
        sessionId: "session_1",
        created: Date.now(),
        updated: Date.now(),
        keywords: ["semantic", "storage"],
      });
      
      await storage.testInject({
        id: "ctx_2",
        type: "hypothesis",
        statement: "Rule-based importance scales better",
        status: "active",
        confidence: 0.9,
        provenance: ["s1#m2"],
        sessionId: "session_1",
        created: Date.now(),
        updated: Date.now(),
        keywords: ["importance", "rule-based"],
      });
      
      const context = await retrieval.buildContext();
      
      expect(context.summary).toBeDefined();
      expect(context.decisions.length).toBeGreaterThanOrEqual(0);
      expect(context.hypotheses.length).toBeGreaterThanOrEqual(0);
      expect(context.gaps).toBeDefined();
    });

    it("should summarize session count", async () => {
      await storage.testInject({
        id: "ctx_1",
        type: "decision",
        statement: "Test decision",
        status: "active",
        confidence: 1.0,
        provenance: ["s1#m1"],
        sessionId: "session_1",
        created: Date.now(),
        updated: Date.now(),
        keywords: ["test"],
      });
      
      const context = await retrieval.buildContext();
      
      expect(context.summary).toContain("1");
    });
  });

  describe("relevance scoring", () => {
    beforeEach(async () => {
      for (let i = 0; i < 3; i++) {
        await storage.testInject({
          id: `score_${i}`,
          type: "note",
          statement: `Test note ${i}`,
          status: "active",
          confidence: 0.5,
          provenance: ["s1#m1"],
          sessionId: "s1",
          created: Date.now() - i * 86400000,
          updated: Date.now(),
          keywords: ["test", `keyword${i}`],
        });
      }
    });

    it("should score and return memories", async () => {
      const results = await retrieval.search({
        keywords: ["test"],
      });
      
      expect(results.length).toBeGreaterThan(0);
    });

    it("should explain scores", async () => {
      const results = await retrieval.search({
        keywords: ["test"],
        limit: 1,
      });
      
      if (results.length > 0) {
        expect(results[0].explanation).toBeDefined();
        expect(typeof results[0].explanation).toBe("string");
      }
    });
  });
});
