import { describe, test, expect, beforeEach, afterEach } from "vitest";
import type { DecisionContext as DecisionContextType } from "./decision-context";
import {
  initDecisionContextStorage,
  addDecisionContext,
  getRecentDecisionContexts,
  getDecisionContextsByImportance,
  getDecisionContextById,
  updateDecisionContext,
  clearDecisionContexts,
  getDecisionContextCount,
  computeImportance,
  _testContextCache,
} from "./decision-context";

const TEST_NAMESPACE = "test_decision_context";

describe("V-P3-001a: DecisionContext Generation", () => {
  beforeEach(async () => {
    await initDecisionContextStorage({ namespace: TEST_NAMESPACE });
    await clearDecisionContexts();
    await initDecisionContextStorage({ namespace: TEST_NAMESPACE });
  });

  afterEach(async () => {
    await clearDecisionContexts();
  });

  test("creates DecisionContext with required fields", async () => {
    const ctx: DecisionContextType = await addDecisionContext({
      sessionId: "s22",
      activeTask: "Test Phase 3",
      activeHypotheses: ["H-D4: dual retrieval works"],
      activeContracts: [],
      commitments: [
        {
          type: "decision",
          statement: "Implement DecisionContext",
          memoryRefs: ["mem_001"],
          confidence: 4,
        },
      ],
      critical: [
        { memoryId: "mem_001", role: "anchor", why: "Core decision" },
      ],
      tokenEstimate: 500,
      importance: 4,
    });

    expect(ctx.activeTask).toBe("Test Phase 3");
    expect(ctx.commitments).toHaveLength(1);
    expect(ctx.commitments[0].type).toBe("decision");
    expect(ctx.commitments[0].statement).toBe("Implement DecisionContext");
    expect(ctx.contextId).toMatch(/^ctx_s22_\d+$/);
  });

  test("supports activeResearch field", async () => {
    const ctx: DecisionContextType = await addDecisionContext({
      sessionId: "s22",
      activeTask: "Session 26 Research",
      activeHypotheses: [],
      activeContracts: [],
      activeResearch: {
        question: "How do error patterns affect memory reliability?",
        hypotheses: ["H-E1", "H-E2", "H-E3"],
        sourcesRead: ["Azure circuit breaker docs"],
        insightsPending: true,
      },
      commitments: [],
      critical: [],
      tokenEstimate: 800,
      importance: 4,
    });

    expect(ctx.activeResearch?.question).toContain("error patterns");
    expect(ctx.activeResearch?.insightsPending).toBe(true);
  });

  test("supports cueProfile field", async () => {
    const ctx: DecisionContextType = await addDecisionContext({
      sessionId: "s22",
      activeTask: "Research Dual Retrieval",
      activeHypotheses: [],
      activeContracts: [],
      cueProfile: {
        domain: "cognitive-science",
        concepts: ["involuntary retrieval", "cue overlap"],
        agentsInvolved: ["v23b", "v23c"],
        tasksReferenced: ["Phase 3", "research"],
      },
      commitments: [],
      critical: [],
      tokenEstimate: 500,
      importance: 4,
    });

    expect(ctx.cueProfile?.domain).toBe("cognitive-science");
  });

  test("V-P3-001a acceptance criteria", async () => {
    const ctx: DecisionContextType = await addDecisionContext({
      sessionId: "test_session",
      activeTask: "Test Phase 3",
      activeHypotheses: [],
      activeContracts: [],
      commitments: [
        {
          type: "decision",
          statement: "Implement DecisionContext",
          memoryRefs: ["mem_001"],
          confidence: 5,
        },
      ],
      critical: [],
      tokenEstimate: 100,
      importance: 5,
    });

    expect(ctx.activeTask).toBe("Test Phase 3");
    expect(ctx.commitments[0].type).toBe("decision");
    expect(ctx.commitments[0].statement).toBe("Implement DecisionContext");
    console.log("[V-P3-001a] PASS");
  });

  test("retrieval by importance filters correctly", async () => {
    await addDecisionContext({
      sessionId: "s1",
      activeTask: "High",
      activeHypotheses: [],
      activeContracts: [],
      commitments: [],
      critical: [],
      tokenEstimate: 100,
      importance: 5,
    });

    await addDecisionContext({
      sessionId: "s2",
      activeTask: "Low",
      activeHypotheses: [],
      activeContracts: [],
      commitments: [],
      critical: [],
      tokenEstimate: 100,
      importance: 2,
    });

    const important = await getDecisionContextsByImportance(4);
    expect(important).toHaveLength(1);
    expect(important[0].importance).toBeGreaterThanOrEqual(4);
  });
});
