/**
 * V-CE-013: Cognitive Load Integration Tests
 * Verifies M7.3 pruner enhancements
 */
import { describe, it, expect, beforeEach, vi } from "vitest";
import {
  PriorityQueuePruner,
  DEFAULT_PRUNER_CONFIG,
  DEFAULT_COGNITIVE_CONFIG,
  type CognitiveLoadState,
  type PrunerCheck,
} from "./priority-pruner";
import type { Message } from "./memory";
import type { AccessStats } from "./access-tracker";

const createTestMessage = (role: Message["role"], content: string): Message => ({
  role,
  content,
});

const createAccessStats = (count: number): AccessStats => ({
  accessCount: count,
  lastAccessedAt: Date.now(),
});

describe("V-CE-013: Cognitive Load Integration", () => {
  let pruner: PriorityQueuePruner;
  let now: number;

  beforeEach(() => {
    now = Date.now();
    pruner = new PriorityQueuePruner();
  });

  describe("T1: Token tracking and trend analysis", () => {
    it("should create initial cognitive state with correct utilization", () => {
      const state = pruner.updateCognitiveLoad(35_000, now);

      expect(state.currentTokens).toBe(35_000);
      expect(state.threshold).toBe(70_000);
      expect(state.utilization).toBe(0.5);
      expect(state.lastUpdated).toBe(now);
    });

    it("should detect increasing trend when tokens grow", () => {
      // Simulate increasing tokens
      pruner.updateCognitiveLoad(30_000, now - 2000);
      pruner.updateCognitiveLoad(35_000, now - 1000);
      pruner.updateCognitiveLoad(40_000, now);

      const state = pruner.getCognitiveState();
      expect(state?.trend).toBe("increasing");
    });

    it("should detect decreasing trend when tokens shrink", () => {
      pruner.updateCognitiveLoad(60_000, now - 2000);
      pruner.updateCognitiveLoad(50_000, now - 1000);
      pruner.updateCognitiveLoad(40_000, now);

      const state = pruner.getCognitiveState();
      expect(state?.trend).toBe("decreasing");
    });

    it("should return stable trend with minimal change", () => {
      pruner.updateCognitiveLoad(35_000, now - 2000);
      pruner.updateCognitiveLoad(35_100, now - 1000);
      pruner.updateCognitiveLoad(35_200, now);

      const state = pruner.getCognitiveState();
      expect(state?.trend).toBe("stable");
    });

    it("should predict time to threshold when increasing", () => {
      // Growing at 10k tokens per 1000ms
      pruner.updateCognitiveLoad(30_000, now);
      pruner.updateCognitiveLoad(40_000, now + 1000);
      pruner.updateCognitiveLoad(50_000, now + 2000);

      const state = pruner.updateCognitiveLoad(55_000, now + 2500);
      // At 70k threshold, needs 15k more at rate of 10k/sec = ~1500ms
      expect(state.predictedMsUntilThreshold).toBeGreaterThan(0);
      expect(state.predictedMsUntilThreshold).toBeLessThan(Infinity);
    });

    it("should return positive prediction for small increases", () => {
      pruner.updateCognitiveLoad(50_000, now);
      pruner.updateCognitiveLoad(50_100, now + 1000);
      pruner.updateCognitiveLoad(50_200, now + 2000);

      const state = pruner.updateCognitiveLoad(50_300, now + 3000);
      // Small increases still have some predicted time
      expect(state.predictedMsUntilThreshold).toBeGreaterThan(0);
    });

    it("should return 0 when at or above threshold", () => {
      // At threshold exactly
      pruner.updateCognitiveLoad(60_000, now);
      pruner.updateCognitiveLoad(65_000, now + 1000);
      const stateAt = pruner.updateCognitiveLoad(70_000, now + 2000);
      expect(stateAt.predictedMsUntilThreshold).toBe(0);

      // Above threshold
      const stateAbove = pruner.updateCognitiveLoad(75_000, now + 3000);
      expect(stateAbove.predictedMsUntilThreshold).toBe(0);
    });

    it("should return Infinity when not increasing", () => {
      // Stable trend
      pruner.updateCognitiveLoad(50_000, now);
      pruner.updateCognitiveLoad(50_000, now + 1000);
      pruner.updateCognitiveLoad(50_000, now + 2000);

      const state = pruner.updateCognitiveLoad(50_000, now + 3000);
      expect(state.predictedMsUntilThreshold).toBe(Infinity);
    });

    it("should return Infinity for prediction when decreasing", () => {
      pruner.updateCognitiveLoad(60_000, now);
      pruner.updateCognitiveLoad(55_000, now + 1000);
      pruner.updateCognitiveLoad(50_000, now + 2000);

      const state = pruner.updateCognitiveLoad(45_000, now + 3000);
      expect(state.predictedMsUntilThreshold).toBe(Infinity);
    });
  });

  describe("T2: Proactive checkpoint recommendation", () => {
    it("should return shouldCheckpoint=true at 80% utilization", () => {
      pruner.updateCognitiveLoad(56_000, now); // 80% of 70k

      const check = pruner.shouldCheckpoint(now);
      expect(check.shouldCheckpoint).toBe(true);
      expect(check.urgency).toBe("proactive");
      expect(check.utilization).toBe(0.8);
    });

    it("should return shouldCheckpoint=false below 80%", () => {
      pruner.updateCognitiveLoad(55_000, now); // ~78.6% of 70k

      const check = pruner.shouldCheckpoint(now);
      expect(check.shouldCheckpoint).toBe(false);
      expect(check.urgency).toBe("none");
    });

    it("should return elevated urgency at 90%", () => {
      pruner.updateCognitiveLoad(63_000, now); // 90% of 70k

      const check = pruner.shouldCheckpoint(now);
      expect(check.shouldCheckpoint).toBe(true);
      expect(check.urgency).toBe("elevated");
    });

    it("should return emergency urgency at 95%", () => {
      pruner.updateCognitiveLoad(66_500, now); // 95% of 70k

      const check = pruner.shouldCheckpoint(now);
      expect(check.shouldCheckpoint).toBe(true);
      expect(check.urgency).toBe("emergency");
    });

    it("should include predicted time in rationale", () => {
      // Set up increasing trend
      pruner.updateCognitiveLoad(30_000, now);
      pruner.updateCognitiveLoad(40_000, now + 1000);
      pruner.updateCognitiveLoad(50_000, now + 2000);
      pruner.updateCognitiveLoad(56_000, now + 2600); // 80%

      const check = pruner.shouldCheckpoint(now + 2600);
      expect(check.rationale).toContain("PROACTIVE");
      expect(check.predictedMsUntilThreshold).toBeGreaterThan(0);
    });

    it("should return disabled response when cognitive is disabled", () => {
      const disabledPruner = new PriorityQueuePruner({
        cognitive: { enabled: false, tokenThreshold: 70_000, proactiveCheckpointAt: 0.8, elevatedPruningAt: 0.9, emergencyModeAt: 0.95 },
      });
      disabledPruner.updateCognitiveLoad(65_000, now);

      const check = disabledPruner.shouldCheckpoint(now);
      expect(check.shouldCheckpoint).toBe(false);
      expect(check.urgency).toBe("none");
      expect(check.rationale).toContain("disabled");
    });

    it("should handle missing cognitive state gracefully", () => {
      const check = pruner.shouldCheckpoint(now);
      expect(check.shouldCheckpoint).toBe(false);
      expect(check.rationale).toContain("No cognitive state");
    });
  });

  describe("T3: Emergency mode and aggressive pruning", () => {
    it("should return emergency mode from checkPruningNeeded at 95%", () => {
      pruner.updateCognitiveLoad(66_500, now);

      const result = pruner.checkPruningNeeded(66_500);
      expect(result.emergency).toBe(true);
      expect(result.utilization).toBe(0.95);
      expect(result.cognitiveRecommendation).not.toBeNull();
      expect(result.cognitiveRecommendation?.urgency).toBe("emergency");
    });

    it("should trigger pruning check at elevated utilization", () => {
      pruner.updateCognitiveLoad(63_000, now);

      const result = pruner.checkPruningNeeded(63_000);
      expect(result.shouldPrune).toBe(true);
      expect(result.cognitiveRecommendation?.urgency).toBe("elevated");
    });

    it("should keep fewer messages in emergency mode", () => {
      const messages: Message[] = [];
      for (let i = 0; i < 100; i++) {
        messages.push(createTestMessage("user", `Message ${i}`));
      }
      const accessStats = new Map<string, AccessStats>();

      // Normal mode
      pruner.updateCognitiveLoad(35_000, now);
      const normalResult = pruner.prioritize(messages, accessStats, now);

      // Emergency mode
      pruner.updateCognitiveLoad(66_500, now);
      const emergencyResult = pruner.prioritize(messages, accessStats, now);

      // Emergency mode should keep 50% vs 80% = ~37 fewer messages
      expect(normalResult.emergencyMode).toBe(false);
      expect(emergencyResult.emergencyMode).toBe(true);
      expect(emergencyResult.keep.length).toBeLessThan(normalResult.keep.length);
    });

    it("should raise never-prune threshold in emergency mode", () => {
      const messages: Message[] = [
        createTestMessage("system", "System config"),       // importance 5
        createTestMessage("tool", "Tool result"),          // importance 4
        createTestMessage("assistant", "HYPOTHESIS: test"), // importance 4
        createTestMessage("user", "Regular message"),      // importance 2
      ];
      const accessStats = new Map<string, AccessStats>();

      // Emergency mode - only importance 5 should be never-prune
      pruner.updateCognitiveLoad(66_500, now);
      const result = pruner.prioritize(messages, accessStats, now);

      // System config (5) kept, importance 4+2 messages in prunable pool
      // With 50% keep rate, only system config guaranteed safe
      expect(result.keep.some((m) => m.role === "system")).toBe(true);
    });
  });

  describe("T4: Cognitive state configurability", () => {
    it("should use custom token threshold", () => {
      const customPruner = new PriorityQueuePruner({
        cognitive: { ...DEFAULT_COGNITIVE_CONFIG, tokenThreshold: 50_000 },
      });
      customPruner.updateCognitiveLoad(40_000, now); // 80% of 50k

      const check = customPruner.shouldCheckpoint(now);
      expect(check.shouldCheckpoint).toBe(true);
      expect(check.utilization).toBe(0.8);
    });

    it("should use custom proactive threshold", () => {
      const customPruner = new PriorityQueuePruner({
        cognitive: { ...DEFAULT_COGNITIVE_CONFIG, proactiveCheckpointAt: 0.75 },
      });
      customPruner.updateCognitiveLoad(52_500, now); // 75% of 70k

      const check = customPruner.shouldCheckpoint(now);
      expect(check.shouldCheckpoint).toBe(true);
      expect(check.urgency).toBe("proactive");
    });

    it("should use custom emergency threshold", () => {
      const customPruner = new PriorityQueuePruner({
        cognitive: { ...DEFAULT_COGNITIVE_CONFIG, emergencyModeAt: 0.9 },
      });
      customPruner.updateCognitiveLoad(63_000, now); // 90% of 70k

      const check = customPruner.shouldCheckpoint(now);
      expect(check.urgency).toBe("emergency");
    });

    it("should export default config constants", () => {
      expect(DEFAULT_PRUNER_CONFIG.cognitive.tokenThreshold).toBe(70_000);
      expect(DEFAULT_PRUNER_CONFIG.cognitive.proactiveCheckpointAt).toBe(0.8);
      expect(DEFAULT_PRUNER_CONFIG.cognitive.elevatedPruningAt).toBe(0.9);
      expect(DEFAULT_PRUNER_CONFIG.cognitive.emergencyModeAt).toBe(0.95);
    });
  });

  describe("T5: Backward compatibility", () => {
    it("should support legacy shouldPrune API", () => {
      pruner.updateCognitiveLoad(95_000, now);

      const result = pruner.shouldPrune(95_000);
      expect(result.shouldPrune).toBe(true);
      expect(result.emergency).toBe(true);
    });

    it("should maintain existing prioritization logic", () => {
      const messages: Message[] = [
        createTestMessage("system", "Important system"),
        createTestMessage("user", "User message"),
        createTestMessage("assistant", "DECISION: something"),
      ];
      const accessStats = new Map<string, AccessStats>([
        ["msg_0", createAccessStats(10)],
        ["msg_1", createAccessStats(0)],
        ["msg_2", createAccessStats(5)],
      ]);

      const result = pruner.prioritize(messages, accessStats, now);
      // System message should always be kept
      expect(result.keep.some((m) => m.role === "system")).toBe(true);
    });
  });

  describe("T6: Utilization metrics", () => {
    it("should calculate utilization correctly at various levels", () => {
      const testCases = [
        { tokens: 0, expected: 0 },
        { tokens: 35_000, expected: 0.5 },
        { tokens: 70_000, expected: 1.0 },
        { tokens: 105_000, expected: 1.5 },
      ];

      for (const { tokens, expected } of testCases) {
        const state = pruner.updateCognitiveLoad(tokens, now);
        expect(state.utilization).toBeCloseTo(expected, 1);
      }
    });

    it("should track utilization history", () => {
      pruner.updateCognitiveLoad(30_000, now);
      pruner.updateCognitiveLoad(40_000, now + 1000);
      pruner.updateCognitiveLoad(50_000, now + 2000);

      const state = pruner.getCognitiveState();
      expect(state?.utilization).toBeCloseTo(50_000 / 70_000, 2);
    });
  });
});
