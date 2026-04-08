/**
 * CheckpointManager Tests — H-E5 Validation
 * 
 * Tests: Init, fuzzy checkpoint, sharp checkpoint, recovery
 */

import { describe, it, expect, beforeEach, afterEach } from "vitest";
import * as fs from "fs";
import * as path from "path";
import {
  initCheckpointManager,
  createFuzzyCheckpoint,
  createSharpCheckpoint,
  getLatestCheckpoint,
  loadCheckpoint,
  listCheckpoints,
  recover,
  getCheckpointStats,
  clearCheckpoints,
} from "./checkpoint-manager";
import { config } from "../utils/config";

const TEST_NAMESPACE = "test_checkpoint_manager";

async function cleanupTestDir() {
  const dir = path.join(config.DATA_DIR, TEST_NAMESPACE);
  if (fs.existsSync(dir)) {
    fs.rmSync(dir, { recursive: true });
  }
}

describe("CheckpointManager", () => {
  beforeEach(async () => {
    await cleanupTestDir();
    await initCheckpointManager({ 
      namespace: TEST_NAMESPACE,
      messageThreshold: 20,
      timeThresholdMs: 120000,
      verbose: false,
    });
  });

  afterEach(async () => {
    await clearCheckpoints();
    await cleanupTestDir();
  });

  describe("H-E5-001: Fuzzy Checkpoint Creation", () => {
    it("should create a fuzzy checkpoint with minimal state", async () => {
      const checkpoint = await createFuzzyCheckpoint("test_session_1", {
        activeTask: "Test task",
        activeHypotheses: ["H-E5"],
        decisionsMade: [],
        toolCallHistory: [],
        keyMemories: [],
        decisionContextIds: [],
        recoveryNarrative: "Test recovery narrative",
        nextPlannedAction: "Continue testing",
      });

      expect(checkpoint.checkpointId).toMatch(/^chk_test_session_1_/);
      expect(checkpoint.activeTask).toBe("Test task");
      expect(checkpoint.activeHypotheses).toEqual(["H-E5"]);
      expect(checkpoint.previousCheckpoint).toBeNull();
    });

    it("should chain checkpoints", async () => {
      const checkpoint1 = await createFuzzyCheckpoint("test_session_2", {
        activeTask: "First task",
        activeHypotheses: ["H-E1"],
        decisionsMade: [],
        toolCallHistory: [],
        keyMemories: ["mem_001"],
        decisionContextIds: [],
        recoveryNarrative: "First checkpoint",
        nextPlannedAction: "Create second",
      });

      const checkpoint2 = await createFuzzyCheckpoint("test_session_2", {
        activeTask: "Second task",
        activeHypotheses: ["H-E1", "H-E2"],
        decisionsMade: [],
        toolCallHistory: [],
        keyMemories: ["mem_001", "mem_002"],
        decisionContextIds: [],
        recoveryNarrative: "Second checkpoint",
        nextPlannedAction: "Verify chain",
      });

      expect(checkpoint2.previousCheckpoint).toBe(checkpoint1.checkpointId);
    });
  });

  describe("H-E5-002: Sharp Checkpoint", () => {
    it("should create a sharp checkpoint with flushed state", async () => {
      const checkpoint = await createSharpCheckpoint("test_session_3", {
        activeTask: "Critical task",
        activeHypotheses: ["H-E5"],
        decisionsMade: [{
          decisionId: "d1",
          statement: "Use sharp checkpoints",
          timestamp: Date.now(),
          confidence: 5,
        }],
        toolCallHistory: [],
        keyMemories: ["mem_critical"],
        decisionContextIds: ["ctx_001"],
        recoveryNarrative: "Critical decision recorded",
        nextPlannedAction: "Verify durability",
      });

      expect(checkpoint.checkpointId).toMatch(/^chk_sharp_test_session_3_/);
      expect(checkpoint.decisionsMade).toHaveLength(1);
      expect(checkpoint.decisionsMade[0].decisionId).toBe("d1");
    });
  });

  describe("H-E5-003: Checkpoint Retrieval", () => {
    it("should retrieve the latest checkpoint", async () => {
      await createFuzzyCheckpoint("test_session_4", {
        activeTask: "First",
        activeHypotheses: [],
        decisionsMade: [],
        toolCallHistory: [],
        keyMemories: [],
        decisionContextIds: [],
        recoveryNarrative: "First",
        nextPlannedAction: "Next",
      });

      await createFuzzyCheckpoint("test_session_4", {
        activeTask: "Second (latest)",
        activeHypotheses: [],
        decisionsMade: [],
        toolCallHistory: [],
        keyMemories: [],
        decisionContextIds: [],
        recoveryNarrative: "Second",
        nextPlannedAction: "Done",
      });

      const latest = await getLatestCheckpoint();
      expect(latest).not.toBeNull();
      expect(latest?.activeTask).toBe("Second (latest)");
    });

    it("should load a specific checkpoint by ID", async () => {
      const checkpoint = await createFuzzyCheckpoint("test_session_5", {
        activeTask: "Loadable checkpoint",
        activeHypotheses: ["H-E5"],
        decisionsMade: [],
        toolCallHistory: [],
        keyMemories: [],
        decisionContextIds: [],
        recoveryNarrative: "Test loading",
        nextPlannedAction: "Verify loaded",
      });

      const loaded = await loadCheckpoint(checkpoint.checkpointId);
      expect(loaded).not.toBeNull();
      expect(loaded?.checkpointId).toBe(checkpoint.checkpointId);
      expect(loaded?.activeTask).toBe("Loadable checkpoint");
    });

    it("should list all checkpoints", async () => {
      await createFuzzyCheckpoint("session_a", {
        activeTask: "Session A",
        activeHypotheses: [],
        decisionsMade: [],
        toolCallHistory: [],
        keyMemories: [],
        decisionContextIds: [],
        recoveryNarrative: "A",
        nextPlannedAction: "B",
      });

      await createFuzzyCheckpoint("session_b", {
        activeTask: "Session B",
        activeHypotheses: [],
        decisionsMade: [],
        toolCallHistory: [],
        keyMemories: [],
        decisionContextIds: [],
        recoveryNarrative: "B",
        nextPlannedAction: "C",
      });

      const checkpoints = await listCheckpoints();
      expect(checkpoints).toHaveLength(2);
      // Sorted by newest first
      expect(checkpoints[0].sessionId).toBe("session_b");
      expect(checkpoints[1].sessionId).toBe("session_a");
    });
  });

  describe("H-E5-004: ARIES-Style Recovery", () => {
    it("should recover from checkpoint", async () => {
      await createFuzzyCheckpoint("test_session_6", {
        activeTask: "Error resilience research",
        activeHypotheses: ["H-E1", "H-E2", "H-E3", "H-E4", "H-E5"],
        decisionsMade: [],
        toolCallHistory: [],
        keyMemories: ["H-E5-design-v1"],
        decisionContextIds: ["ctx_s30"],
        recoveryNarrative: "Session 30: Implementing CheckpointManager",
        nextPlannedAction: "Add tests and validate",
      });

      const result = await recover();
      expect(result.success).toBe(true);
      expect(result.checkpointId).toMatch(/^chk_test_session_6_/);
    });

    it("should fail recovery when no checkpoint exists", async () => {
      await clearCheckpoints();
      
      const result = await recover();
      expect(result.success).toBe(false);
      expect(result.reason).toBe("no_checkpoint");
    });
  });

  describe("H-E5-005: Statistics", () => {
    it("should report checkpoint statistics", async () => {
      await createFuzzyCheckpoint("test_session_7", {
        activeTask: "Stats test",
        activeHypotheses: [],
        decisionsMade: [],
        toolCallHistory: [],
        keyMemories: [],
        decisionContextIds: [],
        recoveryNarrative: "Test",
        nextPlannedAction: "Stats",
      });

      const stats = await getCheckpointStats();
      expect(stats.totalCheckpoints).toBe(1);
      expect(stats.latestCheckpointId).toMatch(/^chk_test_session_7_/);
    });
  });

  describe("H-E5-006: DecisionContext Integration", () => {
    it("should store decision context references", async () => {
      const checkpoint = await createFuzzyCheckpoint("test_session_8", {
        activeTask: "Error resilience research",
        activeHypotheses: ["H-E5"],
        decisionsMade: [{
          decisionId: "d_e5",
          statement: "Checkpoint recovery is the right approach",
          timestamp: Date.now(),
          confidence: 4,
        }],
        toolCallHistory: [],
        keyMemories: ["mem_e5"],
        decisionContextIds: ["ctx_s30_e5"],
        recoveryNarrative: "H-E5 validated",
        nextPlannedAction: "Integrate with DecisionContext",
      });

      const loaded = await loadCheckpoint(checkpoint.checkpointId);
      expect(loaded?.decisionContextIds).toContain("ctx_s30_e5");
      expect(loaded?.decisionsMade).toHaveLength(1);
      expect(loaded?.decisionsMade[0].confidence).toBe(4);
    });
  });
});
