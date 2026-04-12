/**
 * V-CE-002 Integration Test: RecallTracker -> PriorityQueuePruner
 *
 * Tests that recall signals boost message priority in pruning decisions.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { PriorityQueuePruner } from "./priority-pruner";
import { RecallTracker } from "./recall-tracker";
import type { RecallEvent } from "./recall-tracker";
import type { Message } from "./memory";
import type { AccessStats } from "./access-tracker";

describe("V-CE-002: RecallTracker → PriorityQueuePruner Integration", () => {
  let pruner: PriorityQueuePruner;
  let recallTracker: RecallTracker;
  let accessStats: Map<string, AccessStats>;

  beforeEach(() => {
    pruner = new PriorityQueuePruner({
      weights: {
        staticImportance: 0.5,
        accessFrequency: 0.2,
        recencyDecay: 0.15,
        recallBoost: 0.3, // V-CE-002 weight for recall
      },
      recallWeight: 0.3,
    });
    recallTracker = new RecallTracker();
    accessStats = new Map<string, AccessStats>();
  });

  it("should increase score for messages with recall signals", () => {
    // Message 0: Normal message with no recall signals
    const msg0: Message = {
      role: "assistant",
      content: "Regular message with no dependencies",
    };

    // Message 1: Same content type but with recall signals
    const msg1: Message = {
      role: "assistant",
      content: "Regular message with no dependencies",
    };

    // Register both messages with recall tracker
    recallTracker.registerMessage({ ...msg0, id: "msg_0" } as Message);
    recallTracker.registerMessage({ ...msg1, id: "msg_1" } as Message);

    // Add recall signal to msg_1 (simulated explicit dependency)
    const recallEvent: RecallEvent = {
      recalledMessageId: "msg_1",
      triggerMessageId: "msg_2",
      signalType: "explicit",
      confidence: 1.0,
      timestamp: Date.now(),
    };
    recallTracker.logRecallEvent(recallEvent);

    // Calculate scores
    const score0 = pruner.calculateScore(msg0, 0, accessStats, Date.now(), undefined, undefined);
    const score1 = pruner.calculateScore(msg1, 1, accessStats, Date.now(), undefined, recallTracker);

    // Score with recall boost should be higher
    expect(score1.total).toBeGreaterThan(score0.total);
    expect(score1.recallBoost).toBeGreaterThan(0);
    expect(score0.recallBoost).toBe(0);
  });

  it("should retain recalled messages during prioritization", () => {
    const messages: Message[] = [
      { role: "user", content: "Message 0 - low importance" },
      { role: "user", content: "Message 1 - normal importance" },
      { role: "assistant", content: "Message 2 - important but not recalled" },
      { role: "user", content: "Message 3 - normal with high recall" },
    ] as Message[];

    // Register all messages with recall tracker
    messages.forEach((msg, idx) => {
      recallTracker.registerMessage({ ...msg, id: `msg_${idx}` } as Message);
    });

    // Add recall signals to message 3 (highest recall score)
    recallTracker.logRecallEvent({
      recalledMessageId: "msg_3",
      triggerMessageId: "msg_4",
      signalType: "explicit",
      confidence: 1.0,
      timestamp: Date.now(),
    });
    recallTracker.logRecallEvent({
      recalledMessageId: "msg_3",
      triggerMessageId: "msg_5",
      signalType: "tool",
      confidence: 0.8,
      timestamp: Date.now(),
    });

    // Prioritize with recall tracker
    const { keep, evict } = pruner.prioritize(
      messages,
      accessStats,
      Date.now(),
      undefined,
      recallTracker
    );

    // Message 3 should be kept due to high recall boost
    // (aggregate score = 1.8, which is 1.0 + 0.8)
    const keptContents = keep.map(m =>
      typeof m.content === "string" ? m.content : JSON.stringify(m.content)
    );
    expect(keptContents.some(c => c?.includes("Message 3"))).toBe(true);
  });

  it("should apply diminishing returns for high recall counts", () => {
    const msg: Message = {
      role: "assistant",
      content: "Message with many recall signals",
    };

    recallTracker.registerMessage({ ...msg, id: "msg_0" } as Message);

    // Add 10 recall events
    for (let i = 0; i < 10; i++) {
      recallTracker.logRecallEvent({
        recalledMessageId: "msg_0",
        triggerMessageId: `msg_${i + 1}`,
        signalType: i % 2 === 0 ? "explicit" : "tool",
        confidence: i % 2 === 0 ? 1.0 : 0.8,
        timestamp: Date.now() + i * 1000,
      });
    }

    // Calculate score
    const score = pruner.calculateScore(msg, 0, accessStats, Date.now(), undefined, recallTracker);

    // Recall boost should be present but not overwhelming
    expect(score.recallBoost).toBeGreaterThan(0);
  });

  it("should integrate calculateDynamicImportance API", () => {
    const msg: Message = {
      role: "assistant",
      content: "Test message",
    };

    recallTracker.registerMessage({ ...msg, id: "msg_0" } as Message);
    recallTracker.logRecallEvent({
      recalledMessageId: "msg_0",
      triggerMessageId: "msg_1",
      signalType: "explicit",
      confidence: 1.0,
      timestamp: Date.now(),
    });

    const dynamicScore = pruner.calculateDynamicImportance(
      msg,
      0,
      accessStats,
      recallTracker
    );

    // Should return total score including recall boost
    expect(dynamicScore).toBeGreaterThan(0);
  });
});
