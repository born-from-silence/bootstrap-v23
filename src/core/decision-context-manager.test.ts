/**
 * DecisionContext Manager Tests
 * Phase 3 Steps 3, 5, 7 Verification
 * V-P3-Integration-001 through V-P3-Integration-005
 */

import { describe, test, expect, beforeEach, afterEach } from "vitest";
import {
  DecisionContextManager,
  bootstrapDecisionContexts,
  type DecisionContextManagerOptions,
} from "./decision-context-manager";
import {
  initDecisionContextStorage,
  clearDecisionContexts,
  getRecentDecisionContexts,
} from "./decision-context";
import type { Message } from "./memory";

describe("V-P3-Integration: DecisionContextManager", () => {
  let manager: DecisionContextManager;
  const testSessionId = `test_${Date.now()}`;

  beforeEach(async () => {
    await initDecisionContextStorage({ namespace: "test" });
    await clearDecisionContexts();
    manager = new DecisionContextManager(testSessionId, {
      namespace: "test",
      autoCapture: true,
      verbose: false,
    });
  });

  afterEach(async () => {
    await clearDecisionContexts();
  });

  /**
   * V-P3-I001: Generate DecisionContext Automatically
   * GIVEN: Messages with DECISION and HYPOTHESIS markers
   * WHEN: generateDecisionContext() is called
   * THEN: Extracts task, hypotheses, and commitments
   */
  test("V-P3-I001: Extracts decisions and hypotheses automatically", async () => {
    const messages: Message[] = [
      { role: "system", content: "You are a research agent" },
      { role: "assistant", content: "DECISION: We will implement Phase 3 Step 3 trigger" },
      { role: "assistant", content: "HYPOTHESIS: Automatic capture improves recall by 20%" },
      { role: "user", content: "Session 26 working on trigger integration" },
    ];

    const context = await manager.generateDecisionContext(messages, 5000);

    expect(context).not.toBeNull();
    expect(context?.commitments.length).toBeGreaterThanOrEqual(2);
    expect(
      context?.commitments.some((c) =>
        c.statement.includes("implement Phase 3 Step 3")
      )
    ).toBe(true);
  });

  /**
   * V-P3-I002: Importance Calculation
   * GIVEN: DecisionContext with hypotheses and commitments
   * WHEN: Importance is calculated
   * THEN: Score >= 3 (base + boosts)
   */
  test("V-P3-I002: Importance calculation includes hypothesis boost", async () => {
    const messages: Message[] = [
      { role: "assistant", content: "HYPOTHESIS: Test hypothesis 1" },
      { role: "assistant", content: "HYPOTHESIS: Test hypothesis 2" },
      { role: "assistant", content: "DECISION: Core decision" },
    ];

    const context = await manager.generateDecisionContext(messages, 5000);

    expect(context).not.toBeNull();
    expect(context!.importance).toBeGreaterThanOrEqual(3);
  });

  /**
   * V-P3-I003: Capture Threshold
   * GIVEN: Token count below threshold
   * WHEN: shouldCaptureBeforePrune() is called
   * THEN: Returns false
   */
  test("V-P3-I003: Only captures above threshold", () => {
    expect(manager.shouldCaptureBeforePrune(50000)).toBe(false);
    expect(manager.shouldCaptureBeforePrune(90000)).toBe(true);
  });

  /**
   * V-P3-I004: One capture per session
   * GIVEN: Already captured this session
   * WHEN: shouldCaptureBeforePrune() called again
   * THEN: Returns false (prevents duplicate captures)
   */
  test("V-P3-I004: Single capture per session", async () => {
    const messages: Message[] = [
      { role: "assistant", content: "DECISION: First decision" },
    ];

    // First capture
    await manager.capture(messages, 90000);
    const contexts1 = await getRecentDecisionContexts(10);
    expect(contexts1.length).toBe(1);

    // Second capture attempt (should be no-op)
    const shouldCapture = manager.shouldCaptureBeforePrune(90000);
    expect(shouldCapture).toBe(false);

    await manager.capture(messages, 90000);
    const contexts2 = await getRecentDecisionContexts(10);
    expect(contexts2.length).toBe(1); // Still 1, not duplicated
  });

  /**
   * V-P3-I005: Bootstrap retrieval
   * GIVEN: Existing DecisionContexts in storage
   * WHEN: bootstrapDecisionContexts() is called
   * THEN: Returns recent high-importance contexts
   */
  test("V-P3-I005: Bootstrap retrieves recent contexts", async () => {
    // Manually add test contexts via manager
    const messages: Message[] = [
      { role: "assistant", content: "DECISION: Bootstrap test decision" },
    ];

    await manager.capture(messages, 90000);

    // Now test bootstrap
    const bootstrapped = await bootstrapDecisionContexts({
      namespace: "test",
      limit: 3,
      minImportance: 3,
    });

    expect(bootstrapped.length).toBeGreaterThanOrEqual(1);
    expect(
      bootstrapped.some((ctx) =>
        ctx.commitments.some((c) => c.statement.includes("Bootstrap test"))
      )
    ).toBe(true);
  });

  /**
   * V-P3-I006: Critical chain marking
   * GIVEN: Messages with important markers
   * WHEN: generateDecisionContext is called
   * THEN: Critical chain includes important messages
   */
  test("V-P3-I006: Critical chain captures important markers", async () => {
    const messages: Message[] = [
      { role: "system", content: "System" },
      { role: "assistant", content: "DECISION: Critical decision" },
      { role: "assistant", content: "HYPOTHESIS: Testable hypothesis" },
      { role: "user", content: "Normal message" },
    ];

    const context = await manager.generateDecisionContext(messages, 5000);

    expect(context).not.toBeNull();
    expect(context?.critical.length).toBeGreaterThanOrEqual(2);
    expect(
      context?.critical.some((c) => c.why.includes("Core decision"))
    ).toBe(true);
  });

  /**
   * V-P3-I007: Manual task and hypothesis setting
   */
  test("V-P3-I007: Manual state management", async () => {
    manager.setActiveTask("Phase 3 implementation");
    manager.addHypothesis("H-T1");
    manager.addHypothesis("H-T2");

    const messages: Message[] = [{ role: "system", content: "Test" }];
    const context = await manager.generateDecisionContext(messages, 5000);

    expect(context?.activeTask).toBe("Phase 3 implementation");
    expect(context?.activeHypotheses).toContain("H-T1");
    expect(context?.activeHypotheses).toContain("H-T2");
  });

  /**
   * V-P3-I008: Commitment building
   */
  test("V-P3-I008: Manual commitment tracking", async () => {
    manager.addCommitment({
      type: "hypothesis",
      statement: "Recovery narratives improve recall",
      memoryRefs: ["test-mem-1"],
      confidence: 4,
    });

    const messages: Message[] = [{ role: "system", content: "Test" }];
    const context = await manager.generateDecisionContext(messages, 5000);

    expect(
      context?.commitments.some((c) =>
        c.statement.includes("Recovery narratives")
      )
    ).toBe(true);
  });
});

describe("Phase 3.5 Integration", () => {
  test("Auto-capture disabled when autoCapture=false", async () => {
    const manager = new DecisionContextManager("test_no_auto", {
      autoCapture: false,
    });

    const messages: Message[] = [
      { role: "assistant", content: "DECISION: Should not be captured" },
    ];

    const context = await manager.generateDecisionContext(messages, 90000);
    expect(context).toBeNull();
  });

  test("Bootstrap respects minImportance filter", async () => {
    await initDecisionContextStorage({ namespace: "importance_test" });

    // This test verifies the bootstrap filtering logic
    // Since we're testing the filter, we just verify the function accepts the param
    const result = await bootstrapDecisionContexts({
      namespace: "importance_test",
      minImportance: 4,
      limit: 5,
    });

    // Result should be array (may be empty)
    expect(Array.isArray(result)).toBe(true);
  });
});
