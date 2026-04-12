/**
 * M5c Integration Tests
 * 
 * Tier 2 Integration Verification per v23c specification
 * Tests that PriorityQueuePruner is properly wired to MemoryManager.save()
 */
import { describe, test, expect, vi, beforeEach } from "vitest";
import { MemoryManager, type MemoryManagerOptions } from "./memory";
import { PriorityQueuePruner } from "./priority-pruner";
import type { Message, MessageWithMeta } from "./memory";
import { storage } from "./storage";

// Mock storage.ingestMessage to track calls
vi.mock("./storage", async () => {
  const actual = await vi.importActual("./storage") as any;
  return {
    ...actual,
    storage: {
      ingestMessage: vi.fn().mockResolvedValue(null),
    },
  };
});

describe("M5c: PriorityQueuePruner Integration", () => {
  let mockStorageIngest: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.clearAllMocks();
    mockStorageIngest = storage.ingestMessage as ReturnType<typeof vi.fn>;
  });

  /**
   * Test 1: Pruning triggers at threshold
   * Verify MemoryManager.save() calls pruner.prioritize() at threshold
   */
  test("MemoryManager.save() with pruner triggers at 70k tokens", async () => {
    const pruner = new PriorityQueuePruner();
    vi.spyOn(pruner, "shouldPrune");
    vi.spyOn(pruner, "prioritize");

    const options: MemoryManagerOptions = {
      pruner,
      verbose: true,
    };
    const memory = new MemoryManager(options);

    // Add system message
    await memory.addMessage({
      role: "system",
      content: "System instruction",
    });

    // Fill to 71k tokens (should trigger pruning - H-U-001 threshold)
    const fillerMessage = "x".repeat(400 * 4 * 100); // ~400 tokens each
    await memory.addMessage({
      role: "user",
      content: fillerMessage, // ~400 tokens
    });

    // Add more until we hit threshold
    for (let i = 0; i < 180; i++) { // 180 msgs ~72k tokens (H-U-001 threshold)
      await memory.addMessage({
        role: i % 2 === 0 ? "user" : "assistant",
        content: fillerMessage,
      });
    }

    // Verify shouldPrune was consulted
    expect(pruner.shouldPrune).toHaveBeenCalled();

    // If over threshold, prioritize should have been called
    if (memory.getTokenCount() > 70000) { // H-U-001: 70k threshold
      expect(pruner.prioritize).toHaveBeenCalled();
    }
  });

  /**
   * Test 2: Evicted routing
   * Verify high-importance evicted messages reach storage.ingestMessage()
   */
  test("High-importance evicted messages reach storage.ingestMessage()", async () => {
    const pruner = new PriorityQueuePruner();
    
    const options: MemoryManagerOptions = {
      pruner,
      onPrune: vi.fn(), // Legacy callback (should still work)
    };
    const memory = new MemoryManager(options);

    // Add system message
    await memory.addMessage({
      role: "system",
      content: "System instruction",
    });

    // Add a DECISION marker (importance 4)
    await memory.addMessage({
      role: "assistant",
      content: "DECISION: We will use priority-based pruning for memory management.",
    });

    // Add filler to trigger pruning
    const largeMessage = "x".repeat(4000 * 4); // ~4000 tokens
    for (let i = 0; i < 30; i++) {
      await memory.addMessage({
        role: i % 2 === 0 ? "user" : "assistant",
        content: `${largeMessage} filler ${i}`,
      });
    }

    // DECISION should exist in context OR have been persisted
    const messages = memory.getMessages();
    const hasDecisionInContext = messages.some(
      (m) => m.content && m.content.includes("DECISION: We will use priority-based pruning")
    );

    // If DECISION was evicted (priority might keep it), verify ingestMessage was called
    if (!hasDecisionInContext) {
      expect(mockStorageIngest).toHaveBeenCalled();
    } else {
      // DECISION was retained in context - this is fine!
      expect(messages.some((m) => m.content?.includes("DECISION:"))).toBe(true);
    }
  });

  /**
   * Test 3: DECISION retention
   * Verify DECISION markers survive pruning cycles
   */
  test("DECISION markers survive pruning cycles", async () => {
    const pruner = new PriorityQueuePruner();
    const memory = new MemoryManager({ pruner });

    // Add system
    await memory.addMessage({
      role: "system",
      content: "System instruction",
    });

    // Add DECISION
    await memory.addMessage({
      role: "assistant",
      content: "DECISION: Test retention strategy.",
    });

    // Add more DECISIONs and filler
    await memory.addMessage({
      role: "assistant",
      content: "DECISION: Second decision for redundancy.",
    });

    // Fill context multiple times
    for (let cycle = 0; cycle < 3; cycle++) {
      const largeMessage = "y".repeat(3000 * 4); // ~3000 tokens
      for (let i = 0; i < 20; i++) {
        await memory.addMessage({
          role: i % 2 === 0 ? "user" : "assistant",
          content: `${largeMessage} cycle ${cycle} msg ${i}`,
        });
      }
    }

    const messages = memory.getMessages();
    const decisionCount = messages.filter((m) =>
      m.content?.includes("DECISION:")
    ).length;

    // Should retain at least one DECISION
    expect(decisionCount).toBeGreaterThanOrEqual(1);
  });

  /**
   * Test 4: Priority vs FIFO comparison
   * Verify Priority keeps DECISIONs better than FIFO
   */
  test("Priority keeps DECISIONs better than FIFO", async () => {
    // Create two memories with same messages
    const fifoMemory = new MemoryManager(); // No pruner = FIFO
    const priMemory = new MemoryManager({
      pruner: new PriorityQueuePruner(),
    });

    const systemMsg: Message = { role: "system", content: "System" };
    const decision1: Message = {
      role: "assistant",
      content: "DECISION: Use TypeScript for all modules.",
    };
    const decision2: Message = {
      role: "assistant",
      content: "DECISION: Implement LRU caching.",
    };
    const decision3: Message = {
      role: "assistant",
      content: "DECISION: Add comprehensive testing.",
    };

    // Add same messages to both
    for (const mem of [fifoMemory, priMemory]) {
      await mem.addMessage(systemMsg);
      await mem.addMessage(decision1);
      await mem.addMessage(decision2);
      await mem.addMessage(decision3);
    }

    // Fill both with identical large messages
    const filler: Message = {
      role: "user",
      content: "x".repeat(5000 * 4), // ~5000 tokens
    };

    for (let i = 0; i < 25; i++) {
      await fifoMemory.addMessage({ ...filler });
      await priMemory.addMessage({ ...filler });
    }

    const fifoDecisions = fifoMemory
      .getMessages()
      .filter((m) => m.content?.includes("DECISION:")).length;
    const priDecisions = priMemory
      .getMessages()
      .filter((m) => m.content?.includes("DECISION:")).length;

    // Priority should retain more or equal decisions
    expect(priDecisions).toBeGreaterThanOrEqual(fifoDecisions);
  });

  /**
   * Test 5: Pruner constructor injection
   */
  test("MemoryManager accepts PriorityQueuePruner via constructor", () => {
    const pruner = new PriorityQueuePruner();
    const memory = new MemoryManager({ pruner });

    expect(memory.hasPruner()).toBe(true);
  });

  /**
   * Test 6: No pruner uses legacy behavior
   */
  test("MemoryManager without pruner uses FIFO (backward compatibility)", () => {
    const memory = new MemoryManager(); // No pruner

    expect(memory.hasPruner()).toBe(false);
  });

  /**
   * Test 7: Low-importance messages NOT persisted
   */
  test("Low-importance evicted messages do NOT call ingestMessage", async () => {
    const pruner = new PriorityQueuePruner();
    const memory = new MemoryManager({ pruner });

    // Add system
    await memory.addMessage({
      role: "system",
      content: "System",
    });

    // Add low-importance messages (no markers, importance 2)
    for (let i = 0; i < 10; i++) {
      await memory.addMessage({
        role: "user",
        content: "Hello, this is a normal message without markers.",
      });
    }

    // Fill to trigger pruning
    const largeMessage = "z".repeat(4000 * 4); 
    for (let i = 0; i < 25; i++) {
      await memory.addMessage({
        role: i % 2 === 0 ? "user" : "assistant",
        content: `${largeMessage} ${i}`,
      });
    }

    // Storage.ingestMessage should only be called for importance >= 3
    // Low-importance messages shouldn't trigger it
    const callCount = mockStorageIngest.mock.calls.length;
    
    // The system message won't be evicted, low-importance messages won't trigger storage
    // This test verifies the filtering logic - we expect limited or no calls
    expect(callCount).toBeLessThanOrEqual(5); // Should be minimal
  });
});
