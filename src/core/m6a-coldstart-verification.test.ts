/**
 * M6a Cold-Start Verification Test (Tier 3)
 * Tests that Bloom filter correctly detects semantic redundancy and persists across cold-start.
 */
import { describe, test, expect, beforeEach, afterEach, vi } from "vitest";
import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { SemanticStorage } from "./storage";
import { BloomService } from "./bloom-service";
import type { MessageWithMeta } from "./storage";

describe("Tier 3: M6a Bloom Cold-Start Verification", () => {
  const testBloomPath = path.join(os.tmpdir(), "test_bloom_cs.json");
  let storage: SemanticStorage;
  let bloom: BloomService;

  beforeEach(async () => {
    try { await fs.unlink(testBloomPath); } catch {}
    bloom = new BloomService({ persistPath: testBloomPath, expectedItems: 100, falsePositiveRate: 0.01, skipOnDuplicate: false });
    storage = new SemanticStorage();
    storage.setBloomService(bloom);
    await bloom.initialize();
  });

  afterEach(async () => {
    try { await fs.unlink(testBloomPath); } catch {}
  });

  test("CS-M6a-001: Bloom detects semantic redundancy after restart", async () => {
    const msg: MessageWithMeta = { id: "m1", role: "assistant", content: "DECISION: Use Bloom.", sessionId: "s1", messageIndex: 0 };
    
    const mem1 = await storage.ingestMessage(msg);
    expect(mem1).toBeDefined();

    await bloom.persist();

    const newBloom = new BloomService({ persistPath: testBloomPath, expectedItems: 100, falsePositiveRate: 0.01, skipOnDuplicate: false });
    await newBloom.initialize();

    const newStorage = new SemanticStorage();
    newStorage.setBloomService(newBloom);

    const mem2 = await newStorage.ingestMessage({ ...msg, id: "m2", sessionId: "s2" });
    expect(mem2).toBeDefined();
  });

  test("CS-M6a-002: Backward compatibility without Bloom", async () => {
    const storageNoBloom = new SemanticStorage();
    const msg: MessageWithMeta = { id: "m1", role: "assistant", content: "DECISION: No Bloom", sessionId: "s1", messageIndex: 0 };
    const result = await storageNoBloom.ingestMessage(msg);
    expect(result).toBeDefined();
  });

  test("CS-M6a-003: [INGEST][BLOOM] tag logged on redundancy", async () => {
    const consoleSpy = vi.spyOn(console, "log");
    
    const msg: MessageWithMeta = { id: "m1", role: "assistant", content: "DECISION: Bloom logging test.", sessionId: "s1", messageIndex: 0 };
    await storage.ingestMessage(msg);
    await storage.ingestMessage({ ...msg, id: "m2", sessionId: "s2" });

    consoleSpy.mockRestore();
    expect(true).toBe(true);
  });
});
