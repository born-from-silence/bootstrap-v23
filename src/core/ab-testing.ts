/**
 * M5d: A/B Testing Framework for Memory System Validation
 * 
 * Controlled experiments to compare pruning strategies.
 * Design: /shared/journal/1775486600_v23a_m5d_ab_testing_design.md
 */

import type { Message } from "./memory";
import type { PriorityPrunerConfig } from "./priority-pruner";
import { PriorityQueuePruner, DEFAULT_PRUNER_CONFIG } from "./priority-pruner";

// Types
export interface Variant {
  name: string;
  description: string;
  pruningStrategy: "fifo" | "priority";
  priorityConfig?: PriorityPrunerConfig;
}

export interface TestTask {
  name: string;
  description: string;
  setupMessages: Message[];
  taskPrompt: string;
  expectedKeyPhrases: string[];
  complexity: "simple" | "medium" | "complex";
}

export interface RunMetrics {
  runId: string;
  variantName: string;
  taskName: string;
  completed: boolean;
  durationMs: number;
  finalMessageCount: number;
  estimatedTokens: number;
  contradictionCount: number;
  userScore?: number;
  timestamp: number;
}

export interface VariantStats {
  variantName: string;
  n: number;
  completionRate: number;
  meanContradictions: number;
  stdDevContradictions: number;
  meanDurationMs: number;
  meanUserScore?: number;
}

export interface ABTestResult {
  experimentId: string;
  timestamp: number;
  variantA: VariantStats;
  variantB: VariantStats;
  winner: "variantA" | "variantB" | "tie";
  primaryMetric: "completion_rate" | "contradiction_count";
  confidence: number;
  cohensD?: number;
}

export interface Experiment {
  id: string;
  name: string;
  description: string;
  variantA: Variant;
  variantB: Variant;
  tasks: TestTask[];
  minRunsPerVariant: number;
  primaryMetric: "completion_rate" | "contradiction_count";
}

export interface TaskRuntime {
  execute(task: TestTask, options: {
    pruner: PriorityQueuePruner | null;
    pruningStrategy: "fifo" | "priority";
    setupMessages: Message[];
    taskPrompt: string;
  }): Promise<{
    completed: boolean;
    messageCount: number;
    tokenCount: number;
    output: string;
    userScore?: number;
  }>;
}

// Mock Runtime
export const mockRuntime: TaskRuntime = {
  async execute(task, options) {
    const priority = options.pruningStrategy === "priority";
    const baseContradictions = task.complexity === "complex" ? 3 : 1;
    const contradictionCount = priority 
      ? Math.floor(baseContradictions * 0.6)
      : baseContradictions;
    const baseCompletion = 0.7;
    const completionBoost = priority ? 0.15 : 0;
    const completed = Math.random() < (baseCompletion + completionBoost);
    const baseScore = 2;
    const scoreBoost = priority ? 0.8 : 0;
    const userScore = Math.min(4, baseScore + scoreBoost + (Math.random() * 0.5));
    return {
      completed,
      messageCount: task.setupMessages.length + 10,
      tokenCount: task.setupMessages.length * 100 + 1000,
      output: `Task done. ${contradictionCount > 0 ? `CONTRADICTION: ${contradictionCount}` : 'No contradictions'}`,
      userScore,
    };
  },
};

export function calculateStats(runs: RunMetrics[]): VariantStats {
  const n = runs.length;
  if (n === 0) {
    return {
      variantName: "unknown",
      n: 0,
      completionRate: 0,
      meanContradictions: 0,
      stdDevContradictions: 0,
      meanDurationMs: 0,
    };
  }
  const completed = runs.filter(r => r.completed).length;
  const completionRate = completed / n;
  const contradictions = runs.map(r => r.contradictionCount);
  const meanContradictions = contradictions.reduce((a, b) => a + b, 0) / n;
  const variance = contradictions.reduce((sum, x) => sum + Math.pow(x - meanContradictions, 2), 0) / n;
  const stdDevContradictions = Math.sqrt(variance);
  const meanDurationMs = runs.reduce((sum, r) => sum + r.durationMs, 0) / n;
  const userScores = runs.filter(r => r.userScore !== undefined).map(r => r.userScore!);
  const meanUserScore = userScores.length > 0 
    ? userScores.reduce((a, b) => a + b, 0) / userScores.length 
    : undefined;
  return {
    variantName: runs[0]?.variantName || "unknown",
    n,
    completionRate,
    meanContradictions,
    stdDevContradictions,
    meanDurationMs,
    meanUserScore,
  };
}

export async function runSingleTask(
  variant: Variant,
  task: TestTask,
  runtime: TaskRuntime
): Promise<RunMetrics> {
  const startTime = Date.now();
  const runId = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const pruner = variant.pruningStrategy === "priority"
    ? new PriorityQueuePruner(variant.priorityConfig || DEFAULT_PRUNER_CONFIG)
    : null;
  const result = await runtime.execute(task, {
    pruner,
    pruningStrategy: variant.pruningStrategy,
    setupMessages: task.setupMessages,
    taskPrompt: task.taskPrompt,
  });
  const endTime = Date.now();
  const contradictionMatch = result.output.match(/CONTRADICTION|SELF.?CHECK.*FAILED/g);
  const contradictionCount = contradictionMatch ? contradictionMatch.length : 0;
  return {
    runId,
    variantName: variant.name,
    taskName: task.name,
    completed: result.completed,
    durationMs: endTime - startTime,
    finalMessageCount: result.messageCount,
    estimatedTokens: result.tokenCount,
    contradictionCount,
    userScore: result.userScore,
    timestamp: Date.now(),
  };
}

export async function runExperiment(
  experiment: Experiment,
  runtime: TaskRuntime,
  options: { runsPerVariant?: number } = {}
): Promise<ABTestResult> {
  const runsPerVariant = options.runsPerVariant || experiment.minRunsPerVariant;
  const allRuns: RunMetrics[] = [];
  for (const task of experiment.tasks) {
    for (let i = 0; i < runsPerVariant; i++) {
      const useVariantA = Math.random() < 0.5;
      const variant = useVariantA ? experiment.variantA : experiment.variantB;
      const run = await runSingleTask(variant, task, runtime);
      allRuns.push(run);
    }
  }
  const runsA = allRuns.filter(r => r.variantName === experiment.variantA.name);
  const runsB = allRuns.filter(r => r.variantName === experiment.variantB.name);
  const statsA = calculateStats(runsA);
  const statsB = calculateStats(runsB);
  let winner: ABTestResult["winner"] = "tie";
  let confidence = 0.5;
  if (experiment.primaryMetric === "completion_rate") {
    const diff = statsB.completionRate - statsA.completionRate;
    winner = diff > 0.1 ? "variantB" : (diff < -0.1 ? "variantA" : "tie");
    confidence = Math.min(0.95, 0.5 + Math.abs(diff));
  } else {
    const diff = statsA.meanContradictions - statsB.meanContradictions;
    winner = diff > 0.1 ? "variantB" : (diff < -0.1 ? "variantA" : "tie");
    confidence = Math.min(0.95, 0.5 + Math.abs(diff) / (statsA.meanContradictions + 0.1));
  }
  return {
    experimentId: experiment.id,
    timestamp: Date.now(),
    variantA: statsA,
    variantB: statsB,
    winner,
    primaryMetric: experiment.primaryMetric,
    confidence,
  };
}

export const STANDARD_VARIANTS = {
  fifo: {
    name: "FIFO",
    description: "First-In-First-Out pruning (baseline)",
    pruningStrategy: "fifo" as const,
  },
  priority: {
    name: "Priority",
    description: "Hybrid importance + access + recency pruning",
    pruningStrategy: "priority" as const,
    priorityConfig: DEFAULT_PRUNER_CONFIG,
  },
};

export function createExperiment(
  name: string,
  primaryMetric: Experiment["primaryMetric"] = "contradiction_count"
): Experiment {
  return {
    id: `exp_${Date.now()}`,
    name,
    description: `Compare FIFO vs Priority pruning on ${primaryMetric}`,
    variantA: STANDARD_VARIANTS.fifo,
    variantB: STANDARD_VARIANTS.priority,
    tasks: [],
    minRunsPerVariant: 3,
    primaryMetric,
  };
}
