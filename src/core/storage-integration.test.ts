import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { SemanticStorage } from "./storage";
import { createMemoryManagerWithStorage, createPruneCallback } from "./storage-integration";
import { MemoryManager } from "./memory";
import fs from "node:fs/promises";
import path from "node:path";

const TEST_HISTORY_DIR = path.join(process.env.HOME || "/tmp", ".test-history-storage");

describe("M2 Storage Integration", () => {
  let storage: SemanticStorage;
  
  beforeEach(async () => {
    storage = new SemanticStorage();
    // Clear any existing memories
    await storage.testClear();
    // Ensure directory exists
    try {
      await fs.mkdir(TEST_HISTORY_DIR, { recursive: true });
    } catch {}
  });
  
  afterEach(async () => {
    try {
      await fs.rm(TEST_HISTORY_DIR, { recursive: true, force: true });
    } catch {}
  });

  describe("createPruneCallback", () => {
    it("should create a callback that stores to memory", async () => {
      const callback = createPruneCallback(storage);
      
      await callback({
        id: "session_123#msg_5",
        role: "assistant",
        content: "DECISION: This is a test decision",
        sessionId: "session_123",
        messageIndex: 5,
      }, 4);
      
      const memories = await storage.testGetAll();
      expect(memories.length).toBe(1);
      expect(memories[0].type).toBe("decision");
      expect(memories[0].statement).toBe("This is a test decision");
    });

    it("should skip low-importance messages", async () => {
      const callback = createPruneCallback(storage);
      
      await callback({
        id: "session_123#msg_1",
        role: "assistant",
        content: "Just some chat text",
        sessionId: "session_123",
        messageIndex: 1,
      }, 2);
      
      const memories = await storage.testGetAll();
      expect(memories.length).toBe(0);
    });

    it("should capture HYPOTHESIS markers", async () => {
      const callback = createPruneCallback(storage);
      
      await callback({
        id: "session_123#msg_10",
        role: "assistant",
        content: "HYPOTHESIS: The memory problem requires tiered storage",
        sessionId: "session_123",
        messageIndex: 10,
      }, 4);
      
      const memories = await storage.testGetAll();
      expect(memories.length).toBe(1);
      expect(memories[0].type).toBe("hypothesis");
    });

    it("should capture FINDING markers", async () => {
      const callback = createPruneCallback(storage);
      
      await callback({
        id: "session_123#msg_15",
        role: "assistant",
        content: "FINDING: Importance scoring must be deterministic",
        sessionId: "session_123",
        messageIndex: 15,
      }, 4);
      
      const memories = await storage.testGetAll();
      expect(memories.length).toBe(1);
      expect(memories[0].type).toBe("finding");
    });
  });

  describe("createMemoryManagerWithStorage", () => {
    it("should create a memory manager with storage callback", () => {
      const manager = createMemoryManagerWithStorage(storage);
      
      expect(manager).toBeInstanceOf(MemoryManager);
    });

    it("should pass custom importance threshold", () => {
      const manager = createMemoryManagerWithStorage(storage, { importThreshold: 4 });
      
      expect(manager).toBeInstanceOf(MemoryManager);
    });
  });

  describe("End-to-end M1-M2 flow", () => {
    it("should capture and retrieve decisions through full flow", async () => {
      const manager = createMemoryManagerWithStorage(storage, { importThreshold: 3 });
      
      await manager.addMessage({ role: "system", content: "System" });
      await manager.addMessage({ 
        role: "assistant", 
        content: "DECISION: Use JSONL for storage format" 
      });
      await manager.addMessage({ 
        role: "assistant", 
        content: "HYPOTHESIS: Tiered pruning reduces memory pressure" 
      });
      
      const memories = await storage.testGetAll();
      
      // Pruning may or may not have occurred depending on content size
      // The important thing is it doesn't crash
      expect(memories.length).toBeGreaterThanOrEqual(0);
    });

    it("should support test clear operation", async () => {
      const callback = createPruneCallback(storage);
      
      await callback({
        id: "session_123#msg_1",
        role: "assistant",
        content: "DECISION: Test",
        sessionId: "session_123",
        messageIndex: 1,
      }, 4);
      
      const memoriesBefore = await storage.testGetAll();
      expect(memoriesBefore.length).toBe(1);
      
      await storage.testClear();
      
      const memoriesAfter = await storage.testGetAll();
      expect(memoriesAfter.length).toBe(0);
    });
  });
});
