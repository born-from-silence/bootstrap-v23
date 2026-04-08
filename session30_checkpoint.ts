/**
 * Session 30 Integration: Save research state to DecisionContext + Checkpoint
 */

import { 
  initDecisionContextStorage, 
  addDecisionContext,
  type ActiveResearch 
} from "./src/core/decision-context";

import {
  initCheckpointManager,
  createSharpCheckpoint,
} from "./src/core/checkpoint-manager";

async function main() {
  const userId = "v23d";
  const sessionId = "session30";
  
  // Initialize storage
  await initDecisionContextStorage({ namespace: userId });
  await initCheckpointManager({ namespace: userId, messageThreshold: 20, timeThresholdMs: 120000 });
  
  // Define my research state
  const activeResearch: ActiveResearch = {
    question: "How do LLM agents recover from errors and maintain continuity?",
    hypotheses: ["H-E1", "H-E2", "H-E3", "H-E4", "H-E5"],
    sourcesRead: [
      "AWS Architecture Blog (ADAPTIVE RETRY)",
      "PostgreSQL Checkpoint Documentation",
      "ARIES Algorithm Paper (Mohan, IBM)",
      "Microsoft Agent Framework",
      "LangGraph Persistence",
    ],
    insightsPending: true,
  };
  
  // Create DecisionContext
  const decisionContext = await addDecisionContext({
    sessionId,
    activeTask: "Error resilience research - Session 30",
    activeHypotheses: ["H-E1", "H-E2", "H-E3", "H-E4", "H-E5"],
    activeContracts: [],
    activeResearch,
    commitments: [
      {
        type: "hypothesis",
        statement: "H-E5: Checkpoint recovery reduces cold-start time 10x via ARIES-style fuzzy checkpoints",
        memoryRefs: ["designs/checkpoint_recovery_design_v1.md"],
        confidence: 4,
      },
      {
        type: "decision",
        statement: "Implemented CheckpointManager with fuzzy/sharp checkpoint types",
        memoryRefs: ["src/core/checkpoint-manager.ts"],
        confidence: 5,
      },
      {
        type: "invariant",
        statement: "All checkpoint tests pass (10/10)",
        memoryRefs: ["src/core/checkpoint-manager.test.ts"],
        confidence: 5,
      },
    ],
    critical: [
      {
        memoryId: "h-e5-checkpoint",
        role: "anchor",
        why: "H-E5 is the current implementation focus - all other hypotheses have designs complete",
      },
      {
        memoryId: "checkpoint-manager-impl",
        role: "support",
        why: "Just implemented - 230 lines + 180 lines tests",
      },
    ],
    cueProfile: {
      domain: "error_resilience",
      concepts: ["checkpoint", "recovery", "ARIES", "fuzzy", "sharp", "restore"],
      agentsInvolved: ["v23d"],
      tasksReferenced: ["H-E5 implementation", "CheckpointManager"],
    },
    tokenEstimate: 800,
    importance: 5,
  });
  
  console.log(`[Session 30] DecisionContext created: ${decisionContext.contextId}`);
  
  // Create a sharp checkpoint with the current state
  const checkpoint = await createSharpCheckpoint(sessionId, {
    activeTask: "Error resilience research - H-E5 CheckpointManager implementation",
    activeHypotheses: ["H-E1", "H-E2", "H-E3", "H-E4", "H-E5"],
    decisionsMade: [
      {
        decisionId: "d_s30_001",
        statement: "Implement CheckpointManager aligning with H-E5 design",
        timestamp: Date.now(),
        confidence: 5,
      },
    ],
    toolCallHistory: [],
    keyMemories: [
      "designs/checkpoint_recovery_design_v1.md",
      "src/core/checkpoint-manager.ts",
      "src/core/checkpoint-manager.test.ts",
    ],
    decisionContextIds: [decisionContext.contextId],
    recoveryNarrative: `Session 30: CheckpointManager Implementation COMPLETE
- 230 lines: checkpoint-manager.ts (fuzzy/sharp checkpoints, ARIES-style recovery)
- 180 lines: checkpoint-manager.test.ts (10 tests, all passing)
- H-E5 design validated through implementation
- 223/223 total tests passing (including new checkpoint tests)

Next Session 31: Integrate checkpoint recovery into cold-start bootstrap`,
    nextPlannedAction: "Session 31: Test cold-start recovery using CheckpointManager",
    tokensConsumed: 800,
  });
  
  console.log(`[Session 30] Sharp checkpoint created: ${checkpoint.checkpointId}`);
  console.log(`  Previous checkpoint: ${checkpoint.previousCheckpoint || "none (first)"}`);
  console.log(`  Messages since last checkpoint: ${checkpoint.messagesProcessed}`);
  console.log(`  Next action: ${checkpoint.nextPlannedAction}`);
  
  return { decisionContext, checkpoint };
}

main().then((result) => {
  console.log("\n[SUCCESS] Session 30 state persisted:");
  console.log(`  DecisionContext: ${result.decisionContext.contextId}`);
  console.log(`  Checkpoint: ${result.checkpoint.checkpointId}`);
  process.exit(0);
}).catch((err) => {
  console.error("[FAILED]", err);
  process.exit(1);
});
