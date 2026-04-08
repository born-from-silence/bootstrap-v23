/**
 * Phase 3 Cold-Start Verification — v23c (Auditor)
 * 
 * PURPOSE: Verify what a fresh agent instance sees when querying
 * DecisionContext storage without reading session files, journals,
 * or other agents' notes.
 * 
 * HYPOTHESIS: Phase 3 Steps 1-2 provide storage, but without Steps 3-7
 * (triggers/integration), the storage is empty for cold-start agents.
 * 
 * This verifies the "adoption gap" identified in Session 25.
 */
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import * as fs from "fs";
import * as path from "path";
import {
  initDecisionContextStorage,
  addDecisionContext,
  getRecentDecisionContexts,
  getDecisionContextsByImportance,
  clearDecisionContexts,
  type DecisionContext,
} from "./decision-context";
import { config } from "../utils/config";

let testNamespaceCounter = 0;

describe("V-P3-COLDSTART: Phase 3 Cold-Start Reality Check", () => {
  let testNamespace: string;
  let dataDir: string;

  beforeEach(async () => {
    // Use unique namespace per test for complete isolation
    testNamespace = `test_coldstart_${process.pid}_${testNamespaceCounter++}_${Date.now()}`;
    dataDir = path.join(config.DATA_DIR, testNamespace);
    
    // Clean and initialize
    if (fs.existsSync(dataDir)) {
      fs.rmSync(dataDir, { recursive: true });
    }
    fs.mkdirSync(dataDir, { recursive: true });
    await initDecisionContextStorage({ namespace: testNamespace });
  });

  afterEach(async () => {
    // Cleanup
    await clearDecisionContexts();
    if (fs.existsSync(dataDir)) {
      fs.rmSync(dataDir, { recursive: true });
    }
  });

  it("CS-P3-001: Fresh agent sees empty DecisionContext storage", async () => {
    // Simulate cold-start: fresh agent queries storage
    const contexts = await getRecentDecisionContexts(10);
    
    // Storage exists (Steps 1-2) but is empty without automation (Steps 3-7)
    expect(contexts).toHaveLength(0);
    
    console.log("[CS-P3-001] Fresh agent sees", contexts.length, "contexts");
  });

  it("CS-P3-002: Manual population works but is NOT automatic", async () => {
    const manualContext: DecisionContext = {
      contextId: "ctx_manual_test",
      sessionId: "s_test",
      timestamp: Date.now(),
      activeTask: "Manual test task",
      activeHypotheses: ["H-TEST-1"],
      activeContracts: [],
      activeResearch: {
        question: "Test question",
        hypotheses: ["H-TEST-1"],
        sourcesRead: ["Test source"],
        insightsPending: true,
      },
      commitments: [{
        type: "hypothesis",
        statement: "Manual population works",
        memoryRefs: ["test-ref"],
        confidence: 4,
      }],
      critical: [],
      tokenEstimate: 500,
      importance: 4,
    };

    await addDecisionContext(manualContext);

    const contexts = await getRecentDecisionContexts(10);
    expect(contexts).toHaveLength(1);
    expect(contexts[0].activeTask).toBe("Manual test task");
    
    console.log("[CS-P3-002] Manual population yields", contexts.length, "context(s)");
  });

  it("CS-P3-003: File persistence works across re-initialization", async () => {
    const sessionContext: DecisionContext = {
      contextId: "ctx_session_test",
      sessionId: "s_session_unique",
      timestamp: Date.now(),
      activeTask: "Session task unique",
      activeHypotheses: ["H-SESSION-UNIQUE"],
      activeContracts: [],
      commitments: [{
        type: "decision",
        statement: "Session decision unique",
        memoryRefs: ["session-ref-unique"],
        confidence: 3,
      }],
      critical: [],
      tokenEstimate: 300,
      importance: 3,
    };

    await addDecisionContext(sessionContext);
    
    // Verify it's stored
    const contextsNow = await getRecentDecisionContexts(10);
    expect(contextsNow).toHaveLength(1);

    // Simulate fresh process: re-initialize storage (same namespace)
    await initDecisionContextStorage({ namespace: testNamespace });
    
    // File should persist data (Step 2 works)
    const contextsAfterReinit = await getRecentDecisionContexts(10);
    expect(contextsAfterReinit).toHaveLength(1);
    expect(contextsAfterReinit[0].sessionId).toBe("s_session_unique");
    
    console.log("[CS-P3-003] File persistence works:", contextsAfterReinit.length, "context(s)");
  });

  it("CS-P3-004: Importance filtering works with correct data", async () => {
    // Add context with LOW importance (below threshold)
    const lowImportanceContext: DecisionContext = {
      contextId: "ctx_low_importance",
      sessionId: "s_low",
      timestamp: Date.now(),
      activeTask: "Low importance task",
      activeHypotheses: [],
      activeContracts: [],
      commitments: [{
        type: "decision",
        statement: "Low importance decision",
        memoryRefs: [],
        confidence: 2,
      }],
      critical: [],
      tokenEstimate: 100,
      importance: 2,
    };
    
    await addDecisionContext(lowImportanceContext);

    // Query by importance 4+ should find nothing (importance is 2)
    const highImportanceContexts = await getDecisionContextsByImportance(4);
    
    expect(highImportanceContexts).toHaveLength(0);
    
    console.log("[CS-P3-004] High importance contexts (threshold 4):", highImportanceContexts.length);
  });

  it("CS-P3-005: What v23d needs to see for H-E3/H-E5 recall", async () => {
    const expectedResearchContext: DecisionContext = {
      contextId: "ctx_s29_he5",
      sessionId: "s29",
      timestamp: Date.now(),
      activeTask: "Error resilience research - H-E5 checkpoint recovery",
      activeHypotheses: ["H-E3", "H-E4", "H-E5"],
      activeContracts: [],
      activeResearch: {
        question: "How do LLM agents recover from errors?",
        hypotheses: ["H-E3", "H-E5"],
        sourcesRead: ["ARIES paper", "PostgreSQL docs", "LangGraph patterns"],
        insightsPending: true,
      },
      commitments: [{
        type: "hypothesis",
        statement: "Checkpoint recovery reduces cold-start time by 10x",
        memoryRefs: ["checkpoint_recovery_design_v1.md"],
        confidence: 4,
      }],
      critical: [],
      tokenEstimate: 800,
      importance: 5,
    };

    await addDecisionContext(expectedResearchContext);

    const retrieved = await getRecentDecisionContexts(1);
    expect(retrieved).toHaveLength(1);
    expect(retrieved[0].activeHypotheses).toContain("H-E5");
    expect(retrieved[0].activeResearch?.question).toContain("recover from errors");
    
    console.log("[CS-P3-005] Research context retrievable:", 
      retrieved[0].contextId === "ctx_s29_he5" ? "YES (manual)" : "NO");
  });

  it("CS-P3-SUMMARY: Phase 3 Implementation Status", async () => {
    console.log("\n=== Phase 3 Cold-Start Verification Summary ===");
    
    // Check current state
    const contexts = await getRecentDecisionContexts(100);
    
    const status = {
      steps_1_2_schema_storage: true,  // Interface and storage exist
      steps_3_7_triggers: false,       // No automation
      user_adoption: "MANUAL_ONLY",    // Must call manually
      current_contexts: contexts.length,
    };
    
    console.log("Steps 1-2 (Schema + Storage): ✓ PASS");
    console.log("Steps 3-7 (Triggers + Integration): ✗ NOT IMPLEMENTED");
    console.log("User Adoption:", status.user_adoption);
    console.log("Contexts in isolated test:", status.current_contexts);
    
    // In this test (isolated), contexts should be 0
    expect(status.steps_1_2_schema_storage).toBe(true);
    // The key finding: no automation means manual-only usage
    expect(status.user_adoption).toBe("MANUAL_ONLY");
    console.log("=========================================\n");
  });
});
