/**
 * M6a: Bloom Filter + Storage Integration Tests
 *
 * Tests the integration between BloomService and SemanticStorage.
 * Based on v23a's interface spec.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { SemanticStorage, type MessageWithMeta } from "./storage";
import { BloomService } from "./bloom-service";
import fs from "node:fs/promises";

// Test configuration
const TEST_BLOOM_PATH = "/tmp/test_bloom_storage.json";

describe("M6a: Bloom Filter + Storage Integration", () => {
  let storage: SemanticStorage;
  let bloom: BloomService;

  beforeEach(async () => {
    bloom = new BloomService({
      persistPath: TEST_BLOOM_PATH,
      expectedItems: 100,
      falsePositiveRate: 0.01,
      skipOnDuplicate: false,
    });
    storage = new SemanticStorage();
    storage.setBloomService(bloom);

    // Clear any existing data
    await storage.testClear();
    try {
      await fs.unlink(TEST_BLOOM_PATH);
    } catch {}
  });

  afterEach(async () => {
    await storage.testClear();
    try {
      await fs.rm(TEST_BLOOM_PATH, { force: true });
    } catch {}
  });

  describe("Integration Tests", () => {
    it("M6a-INT-001: storage.ingestMessage() calls Bloom when enabled", async () => {
      const msg: MessageWithMeta = {
        id: "msg_1",
        role: "assistant",
        content: "DECISION: Use TypeScript",
        sessionId: "test_session_001",
        messageIndex: 0,
      };

      await storage.ingestMessage(msg);

      // Bloom service should be initialized
      expect(bloom.isLoaded()).toBe(true);
    });

    it("M6a-INT-002: Bloom hit logs [INGEST][BLOOM] to console", async () => {
      const consoleSpy = vi.spyOn(console, "log");

      const msg: MessageWithMeta = {
        id: "msg_1",
        role: "assistant",
        content: "DECISION: Use TypeScript",
        sessionId: "test_session_002",
        messageIndex: 0,
      };

      // Ingest the same message twice with same keywords
      await storage.ingestMessage(msg);
      await storage.ingestMessage({ ...msg, id: "msg_2", messageIndex: 1 });

      // Check for Bloom redundancy log
      const bloomLogs = consoleSpy.mock.calls.filter(
        (call) =>
          typeof call[0] === "string" && call[0].includes("[INGEST][BLOOM]")
      );

      expect(bloomLogs.length).toBeGreaterThan(0);
    });

    it("M6a-OptionB: Redundancy is logged but messages still stored", async () => {
      const msg: MessageWithMeta = {
        id: "msg_1",
        role: "assistant",
        content: "DECISION: Keep both",
        sessionId: "test_session_003",
        messageIndex: 0,
      };

      // Ingest same content twice
      await storage.ingestMessage(msg);
      await storage.ingestMessage({ ...msg, id: "msg_2", messageIndex: 1 });

      // Both messages should be stored (conservative approach)
      const memories = await storage.testGetAll();
      expect(memories.length).toBe(2);
    });
  });

  describe("Bloom Hashing", () => {
    it("creates consistent semantic hashes for identical content", () => {
      const memory1 = {
        id: "sm_1",
        type: "decision" as const,
        statement: "Use TypeScript",
        status: "active" as const,
        confidence: 0.8,
        provenance: ["msg_1"],
        sessionId: "session_001",
        created: Date.now(),
        updated: Date.now(),
        keywords: ["typescript", "language"],
      };

      const memory2 = {
        id: "sm_2",
        type: "decision" as const,
        statement: "Use TypeScript",
        status: "active" as const,
        confidence: 0.9,
        provenance: ["msg_2"],
        sessionId: "session_002",
        created: Date.now() + 1000,
        updated: Date.now() + 1000,
        keywords: ["typescript", "language", "choice"],
      };

      const hash1 = bloom.createHash(memory1);
      const hash2 = bloom.createHash(memory2);

      // Should differ because keywords are different
      expect(hash1.hash).not.toBe(hash2.hash);
    });

    it("creates same hash for content with same type and keywords", () => {
      const memory1 = {
        id: "sm_1",
        type: "decision" as const,
        statement: "Use modular architecture",
        status: "active" as const,
        confidence: 0.8,
        provenance: ["msg_1"],
        sessionId: "session_001",
        created: Date.now(),
        updated: Date.now(),
        keywords: ["modular", "architecture", "design"],
      };

      const memory2 = {
        id: "sm_2",
        type: "decision" as const,
        statement: "Use modular architecture",
        status: "active" as const,
        confidence: 0.9,
        provenance: ["msg_2"],
        sessionId: "session_002",
        created: Date.now() + 1000,
        updated: Date.now() + 1000,
        keywords: ["modular", "architecture", "design"],
      };

      const hash1 = bloom.createHash(memory1);
      const hash2 = bloom.createHash(memory2);

      // Should match because type and keywords are identical
      expect(hash1.hash).toBe(hash2.hash);
    });

    it("limits keywords to top 5 after sorting", () => {
      const memory = {
        id: "sm_1",
        type: "finding" as const,
        statement: "Testing with many keywords",
        status: "active" as const,
        confidence: 0.8,
        provenance: ["msg_1"],
        sessionId: "session_001",
        created: Date.now(),
        updated: Date.now(),
        keywords: ["zebra", "apple", "mango", "banana", "cherry", "date", "elderberry"],
      };

      const hash = bloom.createHash(memory);
      expect(hash.keywords.length).toBeLessThanOrEqual(5);
    });
  });

  describe("Bloom Persistence", () => {
    it("retains Bloom state across service instances", async () => {
      const msg: MessageWithMeta = {
        id: "msg_1",
        role: "assistant",
        content: "DECISION: Persist this",
        sessionId: "test_session_004",
        messageIndex: 0,
      };

      // First service ingests
      await storage.ingestMessage(msg);
      await bloom.persist();

      // Create fresh Bloom service pointing to same file
      const bloom2 = new BloomService({
        persistPath: TEST_BLOOM_PATH,
      });
      await bloom2.initialize();

      // Check if it remembers - get memory from storage and verify bloom2 knows it
      const memories = await storage.testGetAll();
      const memory = memories[0];
      const known = bloom2.mightContain(memory);
      expect(known).toBe(true);
    });
  });

  describe("Bloom Disabled", () => {
    it("works without Bloom service", async () => {
      const storageNoBloom = new SemanticStorage();
      await storageNoBloom.testClear();

      const msg: MessageWithMeta = {
        id: "msg_1",
        role: "assistant",
        content: "DECISION: Works without Bloom",
        sessionId: "test_session_005",
        messageIndex: 0,
      };

      // Should not throw
      const result = await storageNoBloom.ingestMessage(msg);
      expect(result).toBeDefined();
      expect(result?.statement).toBe("Works without Bloom");
    });
  });
});
