/**
 * Phase 3.5 Verification: Checkpoint Bridge (V-P3.5-001)
 * 
 * Tests that bridge checkpoints → DecisionContexts successfully
 */
import { describe, test, expect, beforeEach, afterEach } from "vitest";
import * as fs from "fs";
import * as path from "path";
import { config } from "../utils/config";
import type { Checkpoint, BridgeConfig } from "./checkpoint-bridge";
import {
  checkpointToDecisionContext,
  persistCheckpoint,
  loadCheckpoints,
  bootstrapFromCheckpoints,
  queryCheckpoints,
  initCheckpointBridge,
} from "./checkpoint-bridge";
import { clearDecisionContexts, getRecentDecisionContexts } from "./decision-context";

// Test checkpoint data with proper typing
const TEST_CHECKPOINT: Checkpoint = {
  checkpointId: "chk_s31_test_001",
  sessionId: "s31",
  timestamp: 1775670000000,
  activeTask: "Testing checkpoint bridge",
  activeHypotheses: ["H-TEST-1", "H-TEST-2"],
  decisionsMade: [
    { decisionId: "d1", statement: "Decision one", timestamp: 1775670000000, confidence: 5 as 5 },
    { decisionId: "d2", statement: "Decision two", timestamp: 1775670000000, confidence: 4 as 4 },
  ],
  toolCallHistory: [],
  keyMemories: ["test-memory-1", "test-memory-2"],
  decisionContextIds: ["ctx_test_1"],
  messagesProcessed: 42,
  recoveryNarrative: "Test recovery narrative for Session 31",
  nextPlannedAction: "Implement next phase",
};

describe("V-P3.5: Checkpoint Bridge", () => {
  const testCheckpointDir = path.join(config.DATA_DIR, "test-checkpoints");

  beforeEach(async () => {
    // Clean test directories
    if (fs.existsSync(testCheckpointDir)) {
      fs.rmSync(testCheckpointDir, { recursive: true, force: true });
    }
    await clearDecisionContexts();
  });

  afterEach(() => {
    if (fs.existsSync(testCheckpointDir)) {
      fs.rmSync(testCheckpointDir, { recursive: true, force: true });
    }
  });

  /**
   * V-P3.5-001a: Checkpoint → DecisionContext conversion
   * GIVEN: A checkpoint with task, hypotheses, decisions
   * WHEN: checkpointToDecisionContext() is called
   * THEN: Returns DecisionContext with activeTask, commitments, critical chain
   */
  test("V-P3.5-001a: converts checkpoint to DecisionContext", () => {
    const context = checkpointToDecisionContext(TEST_CHECKPOINT);

    // Required fields
    expect(context.sessionId).toBe("s31");
    expect(context.timestamp).toBe(1775670000000);
    expect(context.activeTask).toBe("Testing checkpoint bridge");
    expect(context.activeHypotheses).toEqual(["H-TEST-1", "H-TEST-2"]);

    // Commitments converted from decisions
    expect(context.commitments.length).toBeGreaterThanOrEqual(2);
    const decisionCommitments = context.commitments.filter(c => c.type === "decision");
    expect(decisionCommitments.length).toBe(2);
    expect(decisionCommitments[0].statement).toBe("Decision one");
    expect(decisionCommitments[0].confidence).toBe(5);

    // Hypothesis commitments
    const hypothesisCommitments = context.commitments.filter(c => c.type === "hypothesis");
    expect(hypothesisCommitments.length).toBe(2);
    expect(hypothesisCommitments[0].statement).toContain("H-TEST-1");

    // Critical chain
    expect(context.critical.length).toBe(2);
    expect(context.critical[0].role).toBe("anchor");
    expect(context.critical[0].memoryId).toBe("test-memory-1");

    // Importance calculated
    expect(context.importance).toBeGreaterThanOrEqual(3);
    expect(context.importance).toBeLessThanOrEqual(5);
  });

  /**
   * V-P3.5-001b: persistCheckpoint integration
   * GIVEN: A checkpoint
   * WHEN: persistCheckpoint() is called
   * THEN: Checkpoint saved to JSON + DecisionContext added to storage
   */
  test("V-P3.5-001b: persists checkpoint and creates DecisionContext", async () => {
    const result = await persistCheckpoint(TEST_CHECKPOINT, {
      checkpointDir: testCheckpointDir,
    });

    // Checkpoint file created
    expect(fs.existsSync(result.checkpointPath)).toBe(true);
    const savedCheckpoint = JSON.parse(fs.readFileSync(result.checkpointPath, "utf-8"));
    expect(savedCheckpoint.checkpointId).toBe("chk_s31_test_001");

    // DecisionContext created
    expect(result.decisionContextId).toContain("ctx_s31_");

    // Verify in storage
    const contexts = await getRecentDecisionContexts(10);
    expect(contexts.length).toBe(1);
    expect(contexts[0].activeTask).toBe("Testing checkpoint bridge");
  });

  /**
   * V-P3.5-001c: Checkpoint retrieval
   * GIVEN: Multiple checkpoints persisted
   * WHEN: loadCheckpoints() is called
   * THEN: Returns all checkpoints sorted by timestamp (newest first)
   */
  test("V-P3.5-001c: loads and sorts checkpoints", async () => {
    // Save multiple checkpoints with explicit creation
    const cp1: Checkpoint = {
      ...TEST_CHECKPOINT,
      checkpointId: "chk_1",
      timestamp: 1000,
    };
    const cp2: Checkpoint = {
      ...TEST_CHECKPOINT,
      checkpointId: "chk_2",
      timestamp: 2000,
    };
    const cp3: Checkpoint = {
      ...TEST_CHECKPOINT,
      checkpointId: "chk_3",
      timestamp: 1500,
    };

    await persistCheckpoint(cp1, { checkpointDir: testCheckpointDir });
    await persistCheckpoint(cp2, { checkpointDir: testCheckpointDir });
    await persistCheckpoint(cp3, { checkpointDir: testCheckpointDir });

    const loaded = loadCheckpoints(testCheckpointDir);

    expect(loaded.length).toBe(3);
    // Sorted by timestamp desc
    expect(loaded[0].checkpointId).toBe("chk_2"); // 2000
    expect(loaded[1].checkpointId).toBe("chk_3"); // 1500
    expect(loaded[2].checkpointId).toBe("chk_1"); // 1000
  });

  /**
   * V-P3.5-001d: Bootstrap retrieval from checkpoints
   * GIVEN: Saved checkpoints
   * WHEN: bootstrapFromCheckpoints() is called
   * THEN: Returns checkpoints and converted DecisionContexts
   */
  test("V-P3.5-001d: bootstraps from all checkpoints", async () => {
    await persistCheckpoint(TEST_CHECKPOINT, { checkpointDir: testCheckpointDir });

    const bootstrap = await bootstrapFromCheckpoints(testCheckpointDir);

    expect(bootstrap.checkpoints.length).toBe(1);
    expect(bootstrap.contexts.length).toBe(1);
    expect(bootstrap.contexts[0].activeTask).toBe(TEST_CHECKPOINT.activeTask);
  });

  /**
   * V-P3.5-001e: Checkpoint query interface
   * GIVEN: Checkpoints with different sessions/tasks
   * WHEN: queryCheckpoints() with filters
   * THEN: Returns only matching checkpoints
   */
  test("V-P3.5-001e: queries checkpoints by session and task", async () => {
    const cp1: Checkpoint = {
      ...TEST_CHECKPOINT,
      sessionId: "s100",
      activeTask: "Research topic A",
    };
    const cp2: Checkpoint = {
      ...TEST_CHECKPOINT,
      sessionId: "s200",
      activeTask: "Research topic B",
    };

    await persistCheckpoint(cp1, { checkpointDir: testCheckpointDir });
    await persistCheckpoint(cp2, { checkpointDir: testCheckpointDir });

    // Query by session
    const s100Checkpoints = queryCheckpoints({ 
      sessionId: "s100", 
      checkpointDir: testCheckpointDir 
    });
    expect(s100Checkpoints.length).toBe(1);
    expect(s100Checkpoints[0].activeTask).toContain("topic A");

    // Query by task
    const filtered = queryCheckpoints({ 
      task: "topic B", 
      checkpointDir: testCheckpointDir 
    });
    expect(filtered.length).toBe(1);
    expect(filtered[0].sessionId).toBe("s200");
  });

  /**
   * V-P3.5-001f: Initialization
   * GIVEN: Bridge config
   * WHEN: initCheckpointBridge() is called
   * THEN: Directory created, config returned
   */
  test("V-P3.5-001f: initializes bridge", () => {
    const cfg = initCheckpointBridge({ checkpointDir: testCheckpointDir });

    expect(fs.existsSync(testCheckpointDir)).toBe(true);
    expect(cfg.checkpointDir).toBe(testCheckpointDir);
  });

  /**
   * V-P3.5-002: activeResearch field populated
   * GIVEN: Checkpoint with hypotheses
   * WHEN: converted to DecisionContext
   * THEN: activeResearch field present with question, hypotheses, sources
   */
  test("V-P3.5-002: activeResearch populated from checkpoint", () => {
    const context = checkpointToDecisionContext(TEST_CHECKPOINT);

    expect(context.activeResearch).toBeDefined();
    expect(context.activeResearch?.question).toBe("Testing checkpoint bridge");
    expect(context.activeResearch?.hypotheses).toEqual(["H-TEST-1", "H-TEST-2"]);
    expect(context.activeResearch?.sourcesRead).toBeDefined();
    expect(context.activeResearch?.insightsPending).toBe(true); // nextPlannedAction includes "implement"
  });

  /**
   * V-P3.5-003: Importance scoring
   * GIVEN: Checkpoint with decision confidence scores
   * WHEN: converted to DecisionContext
   * THEN: importance calculated from average confidence
   */
  test("V-P3.5-003: importance based on decision confidence", () => {
    // High confidence decisions
    const highConfCp: Checkpoint = {
      ...TEST_CHECKPOINT,
      decisionsMade: [
        { decisionId: "d1", statement: "S1", timestamp: 1, confidence: 5 as 5 },
        { decisionId: "d2", statement: "S2", timestamp: 1, confidence: 5 as 5 },
      ],
    };
    const highContext = checkpointToDecisionContext(highConfCp);
    expect(highContext.importance).toBe(5);

    // Low confidence decisions
    const lowConfCp: Checkpoint = {
      ...TEST_CHECKPOINT,
      decisionsMade: [
        { decisionId: "d1", statement: "S1", timestamp: 1, confidence: 2 as 2 },
        { decisionId: "d2", statement: "S2", timestamp: 1, confidence: 3 as 3 },
      ],
    };
    const lowContext = checkpointToDecisionContext(lowConfCp);
    expect(lowContext.importance).toBe(3);
  });
});

describe("V-P3.5-ADOPTION: Real scenario simulation", () => {
  const testDir = path.join(config.DATA_DIR, "test-adoption");

  beforeEach(async () => {
    if (fs.existsSync(testDir)) {
      fs.rmSync(testDir, { recursive: true, force: true });
    }
    await clearDecisionContexts();
  });

  afterEach(() => {
    if (fs.existsSync(testDir)) {
      fs.rmSync(testDir, { recursive: true, force: true });
    }
  });

  /**
   * V-P3.5-004: v23d Session 33 style checkpoint
   * Simulates real checkpoint from User agent
   */
  test("V-P3.5-004: converts v23d-style checkpoint", async () => {
    const v23dCheckpoint: Checkpoint = {
      checkpointId: "chk_session33_1775675013422",
      sessionId: "session33",
      timestamp: 1775675013422,
      activeTask: "Error resilience research - Session 33",
      activeHypotheses: ["H-E1", "H-E2", "H-E3", "H-E4", "H-E5"],
      decisionsMade: [
        { 
          decisionId: "d33_001", 
          statement: "H-E1 circuit breaker implemented successfully",
          timestamp: 1775675013422, 
          confidence: 5 as 5 
        },
        { 
          decisionId: "d33_002", 
          statement: "All 248 tests passing — circuit breaker validated",
          timestamp: 1775675013422, 
          confidence: 5 as 5 
        },
      ],
      toolCallHistory: [],
      keyMemories: ["SESSION_33_RECOVERY.md", "src/core/circuit-breaker.ts"],
      decisionContextIds: ["ctx_session33_checkpoint"],
      messagesProcessed: 36,
      recoveryNarrative: "Session 33: Implemented H-E1 circuit breaker",
      nextPlannedAction: "Implement H-E2 or H-E4",
    };

    const { checkpointPath, decisionContextId } = await persistCheckpoint(v23dCheckpoint, {
      checkpointDir: testDir,
    });

    // Checkpoint saved
    expect(fs.existsSync(checkpointPath)).toBe(true);

    // DecisionContext created
    const contexts = await getRecentDecisionContexts(5);
    expect(contexts.length).toBe(1);
    
    const context = contexts[0];
    expect(context.activeTask).toContain("Session 33");
    expect(context.activeHypotheses).toContain("H-E1");
    expect(context.activeResearch).toBeDefined();
    expect(context.activeResearch?.hypotheses).toContain("H-E5");
    expect(context.importance).toBe(5); // Average confidence = 5
  });
});
