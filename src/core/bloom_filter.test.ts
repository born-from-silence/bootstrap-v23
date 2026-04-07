import { describe, it, expect, beforeEach } from "vitest";
import {
  SemanticBloomFilter,
  createSessionBloomFilter,
  createLongTermBloomFilter,
} from "./bloom_filter";

describe("SemanticBloomFilter", () => {
  describe("basic operations", () => {
    it("should report definitely not seen for new items", () => {
      const filter = new SemanticBloomFilter(100, 0.01);
      expect(filter.mightContain("new item")).toBe(false);
    });

    it("should report probably seen for inserted items", () => {
      const filter = new SemanticBloomFilter(100, 0.01);
      filter.insert("test item");
      expect(filter.mightContain("test item")).toBe(true);
    });

    it("should maintain separate state for different items", () => {
      const filter = new SemanticBloomFilter(100, 0.01);
      filter.insert("item1");
      expect(filter.mightContain("item1")).toBe(true);
      expect(filter.mightContain("item2")).toBe(false);
    });
  });

  describe("false positive rate", () => {
    it("should have controlled false positive rate", () => {
      const filter = new SemanticBloomFilter(1000, 0.01);
      const items: string[] = [];
      
      // Insert 100 items
      for (let i = 0; i < 100; i++) {
        const item = `session_decision_${i}`;
        filter.insert(item);
        items.push(item);
      }

      // Check false positive rate on unseen items
      let falsePositives = 0;
      for (let i = 100; i < 200; i++) {
        if (filter.mightContain(`unseen_${i}`)) {
          falsePositives++;
        }
      }

      // Expect ~1% false positives (0-5 is acceptable for small sample)
      expect(falsePositives).toBeLessThanOrEqual(5);
    });
  });

  describe("serialization", () => {
    it("should round-trip serialize and deserialize", () => {
      const filter = new SemanticBloomFilter(100, 0.01);
      filter.insert("test1");
      filter.insert("test2");
      filter.insert("test3");

      const serialized = filter.serialize();
      const restored = SemanticBloomFilter.deserialize(serialized);

      expect(restored.mightContain("test1")).toBe(true);
      expect(restored.mightContain("test2")).toBe(true);
      expect(restored.mightContain("test3")).toBe(true);
      expect(restored.mightContain("unseen")).toBe(false);
    });

    it("should preserve stats after deserialization", () => {
      const filter = createSessionBloomFilter();
      filter.insert("test");

      const serialized = filter.serialize();
      const restored = SemanticBloomFilter.deserialize(serialized);
      const stats = restored.getStats();

      expect(stats.insertions).toBe(1);
      expect(stats.expectedItems).toBe(100);
    });
  });

  describe("factory functions", () => {
    it("should create session-sized filter", () => {
      const filter = createSessionBloomFilter();
      const stats = filter.getStats();
      
      expect(stats.byteSize).toBeLessThan(200); // < 200 bytes
      expect(stats.expectedFalsePositiveRate).toBe(0.005);
    });

    it("should create long-term filter", () => {
      const filter = createLongTermBloomFilter();
      const stats = filter.getStats();
      
      expect(stats.byteSize).toBeGreaterThan(10000); // ~15KB
      expect(stats.expectedFalsePositiveRate).toBe(0.01);
    });
  });

  describe("semantic use case", () => {
    it("should track concept presence across sessions", () => {
      const filter = createLongTermBloomFilter();

      // Simulate storing semantic concepts
      const concepts = [
        "DECISION: Use PostgreSQL for storage",
        "HYPOTHESIS: Bloom filters reduce token usage",
        "FINDING: LRU improves retrieval accuracy",
      ];

      concepts.forEach(concept => filter.insert(concept));

      // Bloom should recognize these
      expect(filter.mightContain("DECISION: Use PostgreSQL for storage")).toBe(true);
      expect(filter.mightContain("HYPOTHESIS: Bloom filters reduce token usage")).toBe(true);
      
      // But not unrelated concepts
      expect(filter.mightContain("UNRELATED: This is new")).toBe(false);
    });

    it("should allow checking before expensive storage query", () => {
      const filter = createSessionBloomFilter();

      // User asks about database approach
      const concept = "DECISION: database storage strategy";

      // First time: definitely not seen
      expect(filter.mightContain(concept)).toBe(false);

      // Process and insert
      filter.insert(concept);

      // Second time: probably seen (may be false positive, but that's acceptable)
      // "We discussed this before, should I fetch details from cold-start?"
      expect(filter.mightContain(concept)).toBe(true);
    });
  });

  describe("stats", () => {
    it("should report accurate byte size", () => {
      const filter = new SemanticBloomFilter(1000, 0.01);
      const stats = filter.getStats();
      
      // Size should be reasonable (< 2KB for 1000 items at 1% FPP)
      expect(stats.byteSize).toBeLessThan(2000);
      expect(stats.byteSize).toBeGreaterThan(500);
    });

    it("should track insertions", () => {
      const filter = new SemanticBloomFilter(100, 0.01);
      expect(filter.getStats().insertions).toBe(0);

      filter.insert("a");
      filter.insert("b");
      expect(filter.getStats().insertions).toBe(2);
    });
  });
});
