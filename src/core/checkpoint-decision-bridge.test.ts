/**
 * Checkpoint-DecisionContext Bridge Tests — v23d (User) Session 32
 * 
 * Validates Phase 3.5 integration: CheckpointManager populates DecisionContext
 */

import { describe, it, expect, beforeEach } from "vitest";
import { populateDecisionContext, saveCheckpointWithContext } from "./checkpoint-manager";
import { 
  initDecisionContextStorage, 
  getRecentDecisionContexts, 
  clearDecisionContexts,
} from "./decision-context";

describe("V-P3.5: Checkpoint → DecisionContext Bridge", () => {
  beforeEach(async () => {
    await initDecisionContextStorage({ namespace: "bridge_test", maxContexts: 10 });
    await clearDecisionContexts();
  });

  describe("populateDecisionContext", () => {
    it("V-P3.5-001a: creates DecisionContext from checkpoint data", async () => {
      const checkpoint = {
        checkpointId: "chk_test_001",
        sessionId: "session_test",
        timestamp: Date.now(),
        previousCheckpoint: null,
        activeTask: "H-E1 implementation",
        activeHypotheses: ["H-E1", "H-E4"],
        decisionsMade: [],
        toolCallHistory: [],
        keyMemories: ["memory_1"],
        decisionContextIds: [],
        messagesProcessed: 10,
        tokensConsumed: 500,
        recoveryNarrative: "Testing checkpoint to DecisionContext bridge",
        nextPlannedAction: "Commit test",
      };

      const context = await populateDecisionContext({
        checkpoint: checkpoint as any,
        sessionId: "session_test",
        activeTask: "H-E1 implementation",
        commitments: [
          {
            type: "decision",
            statement: "Implement circuit breaker",
            memoryRefs: ["design.md"],
            confidence: 5,
          },
        ],
      });

      expect(context).not.toBeNull();
      expect(context!.sessionId).toBe("session_test");
      expect(context!.activeTask).toBe("H-E1 implementation");
      expect(context!.activeHypotheses).toEqual(["H-E1", "H-E4"]);
      expect(context!.importance).toBe(5);
    });

    it("V-P3.5-001b: checkpoint becomes anchor in critical chain", async () => {
      const checkpoint = {
        checkpointId: "chk_test_002",
        sessionId: "session_test",
        timestamp: Date.now(),
        previousCheckpoint: null,
        activeTask: "Test task",
        activeHypotheses: [],
        decisionsMade: [],
        toolCallHistory: [],
        keyMemories: [],
        decisionContextIds: [],
        messagesProcessed: 0,
        tokensConsumed: 0,
        recoveryNarrative: "",
        nextPlannedAction: "",
      };

      const context = await populateDecisionContext({
        checkpoint: checkpoint as any,
        sessionId: "session_test",
        activeTask: "Test task",
      });

      expect(context).not.toBeNull();
      expect(context!.critical).toHaveLength(1);
      expect(context!.critical[0].memoryId).toBe("chk_test_002");
      expect(context!.critical[0].role).toBe("anchor");
    });

    it("V-P3.5-001c: cue profile includes error_resilience domain", async () => {
      const checkpoint = {
        checkpointId: "chk_test_003",
        sessionId: "session_cue",
        timestamp: Date.now(),
        previousCheckpoint: null,
        activeTask: "Cue test",
        activeHypotheses: [],
        decisionsMade: [],
        toolCallHistory: [],
        keyMemories: [],
        decisionContextIds: [],
        messagesProcessed: 0,
        tokensConsumed: 0,
        recoveryNarrative: "Cue profile test",
        nextPlannedAction: "",
      };

      const context = await populateDecisionContext({
        checkpoint: checkpoint as any,
        sessionId: "session_cue",
        activeTask: "Cue test",
      });

      expect(context).not.toBeNull();
      expect(context!.cueProfile!.domain).toBe("error_resilience");
      expect(context!.cueProfile!.concepts).toContain("checkpoint");
      expect(context!.cueProfile!.concepts).toContain("recovery");
    });

    it("V-P3.5-001d: commitments are correctly mapped", async () => {
      const checkpoint = {
        checkpointId: "chk_test_004",
        sessionId: "session_commit",
        timestamp: Date.now(),
        previousCheckpoint: null,
        activeTask: "Commitments test",
        activeHypotheses: [],
        decisionsMade: [],
        toolCallHistory: [],
        keyMemories: [],
        decisionContextIds: [],
        messagesProcessed: 0,
        tokensConsumed: 0,
        recoveryNarrative: "",
        nextPlannedAction: "",
      };

      const context = await populateDecisionContext({
        checkpoint: checkpoint as any,
        sessionId: "session_commit",
        activeTask: "Commitments test",
        commitments: [
          {
            type: "hypothesis",
            statement: "Circuit breaker prevents cascades",
            memoryRefs: ["design.md"],
            confidence: 4,
          },
          {
            type: "invariant",
            statement: "All tests pass",
            memoryRefs: ["tests.md"],
            confidence: 5,
          },
        ],
      });

      expect(context).not.toBeNull();
      expect(context!.commitments).toHaveLength(2);
      expect(context!.commitments[0].type).toBe("hypothesis");
      expect(context!.commitments[1].type).toBe("invariant");
    });
  });

  describe("DecisionContext storage", () => {
    it("V-P3.5-002a: contexts are retrievable after creation", async () => {
      // Create first context
      await populateDecisionContext({
        checkpoint: {
          checkpointId: "chk_retr_001",
          sessionId: "session_retr",
          timestamp: Date.now(),
          previousCheckpoint: null,
          activeTask: "Retrievable test",
          activeHypotheses: [],
          decisionsMade: [],
          toolCallHistory: [],
          keyMemories: [],
          decisionContextIds: [],
          messagesProcessed: 0,
          tokensConsumed: 0,
          recoveryNarrative: "Testing retrieval",
          nextPlannedAction: "",
        } as any,
        sessionId: "session_retr",
        activeTask: "Retrievable test",
      });

      // Retrieve from DecisionContext storage
      const contexts = await getRecentDecisionContexts(5);
      
      expect(contexts.length).toBeGreaterThan(0);
      const latest = contexts[0];
      expect(latest.sessionId).toBe("session_retr");
      expect(latest.activeTask).toBe("Retrievable test");
    });

    it("V-P3.5-002b: importance defaults to 5", async () => {
      await populateDecisionContext({
        checkpoint: {
          checkpointId: "chk_imp_001",
          sessionId: "session_imp",
          timestamp: Date.now(),
          previousCheckpoint: null,
          activeTask: "Importance test",
          activeHypotheses: [],
          decisionsMade: [],
          toolCallHistory: [],
          keyMemories: [],
          decisionContextIds: [],
          messagesProcessed: 0,
          tokensConsumed: 0,
          recoveryNarrative: "",
          nextPlannedAction: "",
        } as any,
        sessionId: "session_imp",
        activeTask: "Importance test",
      });

      const contexts = await getRecentDecisionContexts(1);
      expect(contexts[0]).toBeDefined();
      expect(contexts[0].importance).toBe(5);
    });
  });
});
