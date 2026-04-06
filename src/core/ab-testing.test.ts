/**
 * Tests for M5d: A/B Testing Framework
 */
import { describe, test, expect } from "vitest";
import {
  createExperiment,
  runExperiment,
  runSingleTask,
  mockRuntime,
  STANDARD_VARIANTS,
  calculateStats,
} from "./ab-testing";
import type { Experiment, TestTask } from "./ab-testing";

describe("M5d: A/B Testing", () => {
  const simpleTask: TestTask = {
    name: "Simple",
    description: "Simple task",
    setupMessages: [{ role: "system", content: "Config" }],
    taskPrompt: "Do simple task",
    expectedKeyPhrases: ["done"],
    complexity: "simple",
  };

  test("creates experiment", () => {
    const exp = createExperiment("Test");
    expect(exp.name).toBe("Test");
    expect(exp.variantA.name).toBe("FIFO");
    expect(exp.variantB.name).toBe("Priority");
  });

  test("mock runtime executes", async () => {
    const result = await mockRuntime.execute(simpleTask, {
      pruner: null,
      pruningStrategy: "fifo",
      setupMessages: [],
      taskPrompt: "test",
    });
    expect(result.messageCount).toBeGreaterThan(0);
  });

  test("calculates stats", () => {
    const now = Date.now();
    const runs = [
      { runId: "1", variantName: "FIFO", taskName: "t1", completed: true, durationMs: 1000, finalMessageCount: 10, estimatedTokens: 100, contradictionCount: 0, timestamp: now },
      { runId: "2", variantName: "PRI", taskName: "t1", completed: true, durationMs: 1100, finalMessageCount: 10, estimatedTokens: 100, contradictionCount: 1, timestamp: now },
    ];
    const stats = calculateStats(runs);
    expect(stats).toBeDefined();
  });

  test("runs single task", async () => {
    const metrics = await runSingleTask(STANDARD_VARIANTS.fifo, simpleTask, mockRuntime);
    expect(metrics.variantName).toBe("FIFO");
  });

  test("runs full experiment", async () => {
    const exp: Experiment = {
      id: "test", name: "Test", description: "Test A/B",
      variantA: STANDARD_VARIANTS.fifo,
      variantB: STANDARD_VARIANTS.priority,
      tasks: [simpleTask],
      minRunsPerVariant: 2,
      primaryMetric: "contradiction_count",
    };
    const result = await runExperiment(exp, mockRuntime, { runsPerVariant: 2 });
    expect(result.winner).toMatch(/variantA|variantB|tie/);
    expect(result.confidence).toBeGreaterThan(0);
  });
});
