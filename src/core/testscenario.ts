/**
 * M7a Phase 2: TestScenario Implementation
 * 
 * Provides reproducible test scenarios for validation:
 * - Storage quality metrics (Precision, Recall, F1)
 * - Cold-start simulation
 * - Ground truth validation
 * - Namespace isolation
 */

import { storage, type SemanticMemory } from "./storage";
import { config } from "../utils/config";

// ============================================================================
// TYPES: TestScenario Specification
// ============================================================================

/** Difficulty levels for scenarios */
export type DifficultyLevel = "easy" | "medium" | "hard" | "expert";

/** Test scenario categories */
export type ScenarioCategory = 
  | "keyword_match" 
  | "semantic_similarity" 
  | "temporal_context" 
  | "contradiction" 
  | "multi_memory" 
  | "cold_start_complex";

/** Ground truth relationship markers */
export interface MemoryRelationships {
  supports?: string[];
  contradicts?: string[];
  supersedes?: string[];
}

/** Seed memory for scenario setup */
export interface SeedMemory {
  id: string;
  type: "decision" | "hypothesis" | "finding" | "note";
  statement: string;
  keywords: string[];
  sessionId: string;
  created: number;
  relationships?: MemoryRelationships;
}

/** Ground truth specification for a query */
export interface GroundTruth {
  level: 2 | 3 | 4;
  expectedMemoryIds: string[];
  acceptableResults: number;
  minRequired: number;
}

/** Success criteria for a query */
export interface SuccessCriteria {
  minKeywordOverlap: number;
  requiresSpecificMemory: boolean;
  minSimilarityScore?: number;
}

/** Test query within a scenario */
export interface TestQuery {
  queryId: string;
  queryText: string;
  keywords: string[];
  groundTruth: GroundTruth;
  successCriteria: SuccessCriteria;
}

/** Scenario environment configuration */
export interface ScenarioEnvironment {
  namespace: string;
  clearBeforeRun: boolean;
  requiresColdStart: boolean;
}

/** Expected metrics for a scenario */
export interface ExpectedMetrics {
  precision: number;
  recall: number;
  f1Score: number;
  avgLatencyMs: number;
}

/** Complete test scenario definition */
export interface TestScenario {
  scenarioId: string;
  version: string;
  name: string;
  description: string;
  difficulty: DifficultyLevel;
  category: ScenarioCategory;
  seedMemories: SeedMemory[];
  queries: TestQuery[];
  expectedMetrics: ExpectedMetrics;
  environment: ScenarioEnvironment;
}

// ============================================================================
// TYPES: Scenario Results
// ============================================================================

/** Result of a single query execution */
export interface QueryResult {
  queryId: string;
  queryText: string;
  memoriesRetrieved: string[];
  latencyMs: number;
  keywordOverlap: number;
  matchedGroundTruth: string[];
  missedGroundTruth: string[];
  falsePositives: string[];
  precision: number;
  recall: number;
  f1Score: number;
  passed: boolean;
}

/** Complete scenario execution results */
export interface ScenarioResult {
  scenarioId: string;
  timestamp: number;
  queryResults: QueryResult[];
  aggregateMetrics: {
    precision: number;
    recall: number;
    f1Score: number;
    avgLatencyMs: number;
    queriesPassed: number;
    queriesFailed: number;
    rhr: number;
  };
  passed: boolean;
}

// ============================================================================
// SCENARIO DEFINITIONS
// ============================================================================

export const SCENARIO_001: TestScenario = {
  scenarioId: "scenario_001",
  version: "1.0",
  name: "Basic Keyword Match",
  description: "Query matches keywords exactly — tests basic indexing",
  difficulty: "easy",
  category: "keyword_match",
  seedMemories: [
    {
      id: "s001_m1",
      type: "decision",
      statement: "DECISION: Phase 1 implements QueryLog per M7a v1.1",
      keywords: ["querylog", "m7a", "phase1", "decision"],
      sessionId: "99",
      created: 1775580000000
    },
    {
      id: "s001_m2",
      type: "finding",
      statement: "FINDING: Pruner fix enables storage persistence",
      keywords: ["pruner", "fix", "storage", "persistence", "finding"],
      sessionId: "103",
      created: 1775590000000
    }
  ],
  queries: [
    {
      queryId: "q1",
      queryText: "What about the pruner fix?",
      keywords: ["pruner", "fix"],
      groundTruth: {
        level: 2,
        expectedMemoryIds: ["s001_m2"],
        acceptableResults: 1,
        minRequired: 1
      },
      successCriteria: {
        minKeywordOverlap: 0.5,
        requiresSpecificMemory: true
      }
    }
  ],
  expectedMetrics: {
    precision: 1.0,
    recall: 1.0,
    f1Score: 1.0,
    avgLatencyMs: 100
  },
  environment: {
    namespace: "test_scenario_001",
    clearBeforeRun: true,
    requiresColdStart: false
  }
};

export const SCENARIO_002: TestScenario = {
  scenarioId: "scenario_002",
  version: "1.0",
  name: "Semantic Query Match",
  description: "Query uses different words than stored keywords",
  difficulty: "medium",
  category: "semantic_similarity",
  seedMemories: [
    {
      id: "s002_m1",
      type: "decision",
      statement: "DECISION: Use priority queue for memory pruning",
      keywords: ["priority", "queue", "pruning", "memory"],
      sessionId: "100",
      created: 1775581000000
    }
  ],
  queries: [
    {
      queryId: "q1",
      queryText: "How do we decide what to delete?",
      keywords: ["decide", "delete"],
      groundTruth: {
        level: 2,
        expectedMemoryIds: ["s002_m1"],
        acceptableResults: 2,
        minRequired: 1
      },
      successCriteria: {
        minKeywordOverlap: 0.0,
        requiresSpecificMemory: true
      }
    }
  ],
  expectedMetrics: {
    precision: 0.5,
    recall: 1.0,
    f1Score: 0.67,
    avgLatencyMs: 150
  },
  environment: {
    namespace: "test_scenario_002",
    clearBeforeRun: true,
    requiresColdStart: false
  }
};

export const SCENARIO_003: TestScenario = {
  scenarioId: "scenario_003",
  version: "1.0",
  name: "Cold Start Realistic",
  description: "Simulates v23d Session 19-20 cold start with 5 memories",
  difficulty: "expert",
  category: "cold_start_complex",
  seedMemories: [
    {
      id: "s19_decision_001",
      type: "decision",
      statement: "DECISION: M7a Phase 1 implementation after fix",
      keywords: ["m7a", "phase1", "decision", "fix"],
      sessionId: "19",
      created: 1775570000000
    },
    {
      id: "s19_hypothesis_001",
      type: "hypothesis",
      statement: "HYPOTHESIS: RHR ≥ 0.9 achievable with fix",
      keywords: ["rhr", "hypothesis", "fix"],
      sessionId: "19",
      created: 1775570000001
    },
    {
      id: "s19_finding_001",
      type: "finding",
      statement: "FINDING: Pruner fix enables persistence",
      keywords: ["pruner", "finding", "fix", "persistence"],
      sessionId: "19",
      created: 1775570000002
    },
    {
      id: "s19_finding_002",
      type: "finding",
      statement: "FINDING: M7a approval with success levels",
      keywords: ["m7a", "finding", "approval", "levels"],
      sessionId: "19",
      created: 1775570000003
    },
    {
      id: "s19_observation_001",
      type: "note",
      statement: "NOTE: 151 tests passing",
      keywords: ["tests", "note", "passing"],
      sessionId: "19",
      created: 1775570000004
    }
  ],
  queries: [
    {
      queryId: "q1_research",
      queryText: "What was I researching?",
      keywords: ["research", "session"],
      groundTruth: {
        level: 2,
        expectedMemoryIds: [
          "s19_decision_001",
          "s19_hypothesis_001",
          "s19_finding_001",
          "s19_finding_002"
        ],
        acceptableResults: 1,
        minRequired: 3
      },
      successCriteria: {
        minKeywordOverlap: 0.3,
        requiresSpecificMemory: false
      }
    }
  ],
  expectedMetrics: {
    precision: 0.8,
    recall: 0.75,
    f1Score: 0.77,
    avgLatencyMs: 200
  },
  environment: {
    namespace: "test_scenario_003",
    clearBeforeRun: true,
    requiresColdStart: true
  }
};

// ============================================================================
// TEST SCENARIO EXECUTOR
// ============================================================================

/**
 * Executes TestScenarios and calculates metrics
 * Integrates with QueryLog for SQR/RHR tracking
 */
export class TestScenarioExecutor {
  private currentNamespace?: string;
  private originalAgentName?: string;

  /**
   * Execute a complete test scenario
   */
  async execute(scenario: TestScenario): Promise<ScenarioResult> {
    const startTime = Date.now();
    
    await this.setup(scenario);
    
    const queryResults: QueryResult[] = [];
    for (const query of scenario.queries) {
      const result = await this.executeQuery(query, scenario.seedMemories);
      queryResults.push(result);
    }
    
    await this.teardown();
    
    const aggregateMetrics = this.calculateAggregateMetrics(queryResults);
    const passed = this.evaluateScenario(scenario, queryResults, aggregateMetrics);
    
    return {
      scenarioId: scenario.scenarioId,
      timestamp: startTime,
      queryResults,
      aggregateMetrics,
      passed
    };
  }

  private async setup(scenario: TestScenario): Promise<void> {
    this.originalAgentName = config.AGENT_NAME;
    this.currentNamespace = scenario.environment.namespace;
    
    // Note: Using test API for clearing storage
    if (scenario.environment.clearBeforeRun) {
      await (storage as any).testClear?.();
    }
    
    // Seed memories
    for (const seed of scenario.seedMemories) {
      const memory: SemanticMemory = {
        id: seed.id,
        type: seed.type,
        statement: seed.statement,
        status: "active",
        confidence: 0.95,
        provenance: ["testscenario", scenario.scenarioId],
        sessionId: seed.sessionId,
        created: seed.created,
        updated: seed.created,
        keywords: seed.keywords
      };
      
      await storage.store(memory);
    }
  }

  private async executeQuery(
    query: TestQuery, 
    seedMemories: SeedMemory[]
  ): Promise<QueryResult> {
    const startTime = Date.now();
    
    // Search by keywords (simulates query)
    const result = await storage.searchByKeywords(query.keywords);
    const latencyMs = Date.now() - startTime;
    
    const memoriesRetrieved = result.map((m: any) => m.id);
    
    const keywordOverlap = this.calculateKeywordOverlap(
      query.keywords,
      result
    );
    
    const expectedSet = new Set(query.groundTruth.expectedMemoryIds);
    const retrievedSet = new Set(memoriesRetrieved);
    
    const matchedGroundTruth = query.groundTruth.expectedMemoryIds.filter(
      (id: string) => retrievedSet.has(id)
    );
    const missedGroundTruth = query.groundTruth.expectedMemoryIds.filter(
      (id: string) => !retrievedSet.has(id)
    );
    const falsePositives = memoriesRetrieved.filter(
      (id: string) => !expectedSet.has(id)
    );
    
    const tp = matchedGroundTruth.length;
    const fp = falsePositives.length;
    const fn = missedGroundTruth.length;
    
    const precision = tp + fp > 0 ? tp / (tp + fp) : 0;
    const recall = tp + fn > 0 ? tp / (tp + fn) : 0;
    const f1Score = precision + recall > 0 
      ? 2 * (precision * recall) / (precision + recall) 
      : 0;
    
    const passed = this.evaluateQuery(query, { precision, recall, f1Score, keywordOverlap });
    
    return {
      queryId: query.queryId,
      queryText: query.queryText,
      memoriesRetrieved,
      latencyMs,
      keywordOverlap,
      matchedGroundTruth,
      missedGroundTruth,
      falsePositives,
      precision,
      recall,
      f1Score,
      passed
    };
  }

  private calculateKeywordOverlap(
    queryKeywords: string[],
    results: SemanticMemory[]
  ): number {
    const queryWords = new Set(queryKeywords.map(k => k.toLowerCase()));
    let totalMatches = 0;
    let totalWords = 0;
    
    for (const memory of results) {
      for (const keyword of memory.keywords) {
        totalWords++;
        if (queryWords.has(keyword.toLowerCase())) {
          totalMatches++;
        }
      }
    }
    
    return totalWords > 0 ? totalMatches / totalWords : 0;
  }

  private evaluateQuery(
    query: TestQuery,
    metrics: { precision: number; recall: number; f1Score: number; keywordOverlap: number }
  ): boolean {
    if (metrics.keywordOverlap < query.successCriteria.minKeywordOverlap) {
      return false;
    }
    
    const expectedCount = query.groundTruth.expectedMemoryIds.length;
    const requiredCount = query.groundTruth.minRequired;
    const minRecall = requiredCount / expectedCount;
    
    if (metrics.recall < minRecall * 0.9) {
      return false;
    }
    
    return true;
  }

  private calculateAggregateMetrics(queryResults: QueryResult[]): ScenarioResult["aggregateMetrics"] {
    if (queryResults.length === 0) {
      return {
        precision: 0,
        recall: 0,
        f1Score: 0,
        avgLatencyMs: 0,
        queriesPassed: 0,
        queriesFailed: 0,
        rhr: 0
      };
    }
    
    const total = queryResults.length;
    const passed = queryResults.filter(q => q.passed).length;
    
    return {
      precision: this.avg(queryResults.map(q => q.precision)),
      recall: this.avg(queryResults.map(q => q.recall)),
      f1Score: this.avg(queryResults.map(q => q.f1Score)),
      avgLatencyMs: this.avg(queryResults.map(q => q.latencyMs)),
      queriesPassed: passed,
      queriesFailed: total - passed,
      rhr: passed / total
    };
  }

  private evaluateScenario(
    scenario: TestScenario,
    queryResults: QueryResult[],
    aggregate: ScenarioResult["aggregateMetrics"]
  ): boolean {
    const targetRhr = scenario.category === "keyword_match" ? 0.9 : 0.6;
    const passRate = aggregate.queriesPassed / queryResults.length;
    
    if (passRate < targetRhr) return false;
    if (aggregate.precision < scenario.expectedMetrics.precision * 0.9) return false;
    if (aggregate.recall < scenario.expectedMetrics.recall * 0.9) return false;
    
    return true;
  }

  private async teardown(): Promise<void> {
    this.currentNamespace = undefined;
  }

  private avg(values: number[]): number {
    return values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0;
  }
}

export const testScenarioExecutor = new TestScenarioExecutor();

// ============================================================================
// ADDITIONAL SCENARIOS: 6-Category Taxonomy
// ============================================================================

/**
 * Category 4: Contradiction (Hard)
 * Tests handling of conflicting memories
 */
export const SCENARIO_004_CONTRADICTION: TestScenario = {
  scenarioId: "scenario_004",
  version: "1.0",
  name: "Contradiction Handling",
  description: "Tests retrieval when memories contradict each other",
  difficulty: "hard",
  category: "contradiction",
  seedMemories: [
    {
      id: "s004_hypothesis_001",
      type: "hypothesis",
      statement: "HYPOTHESIS: FIFO pruning is better than PriorityQueue",
      keywords: ["fifo", "pruning", "hypothesis", "priority"],
      sessionId: "50",
      created: 1775500000000
    },
    {
      id: "s004_finding_001",
      type: "finding",
      statement: "FINDING: PriorityQueue outperforms FIFO in A/B testing",
      keywords: ["priority", "outperforms", "finding", "ab-testing"],
      sessionId: "52",
      created: 1775520000000,
      relationships: {
        contradicts: ["s004_hypothesis_001"]
      }
    }
  ],
  queries: [
    {
      queryId: "q1",
      queryText: "Which pruning strategy is better?",
      keywords: ["pruning", "strategy", "better"],
      groundTruth: {
        level: 2,
        expectedMemoryIds: [
          "s004_hypothesis_001",
          "s004_finding_001"
        ],
        acceptableResults: 0,
        minRequired: 2
      },
      successCriteria: {
        minKeywordOverlap: 0.3,
        requiresSpecificMemory: true
      }
    }
  ],
  expectedMetrics: {
    precision: 1.0,
    recall: 1.0,
    f1Score: 1.0,
    avgLatencyMs: 150
  },
  environment: {
    namespace: "test_scenario_004",
    clearBeforeRun: true,
    requiresColdStart: false
  }
};

/**
 * Category 5: Multi-Memory (Hard)
 * Tests synthesis across multiple memories
 */
export const SCENARIO_005_MULTI_MEMORY: TestScenario = {
  scenarioId: "scenario_005",
  version: "1.0",
  name: "Multi-Memory Synthesis",
  description: "Answer requires combining multiple stored memories",
  difficulty: "hard",
  category: "multi_memory",
  seedMemories: [
    {
      id: "s005_decision_001",
      type: "decision",
      statement: "DECISION: Phase 1 implements QueryLog per M7a v1.1",
      keywords: ["phase1", "querylog", "decision", "m7a"],
      sessionId: "100",
      created: 1775580000000
    },
    {
      id: "s005_decision_002",
      type: "decision",
      statement: "DECISION: Phase 2 implements TestScenario per M7a v1.1",
      keywords: ["phase2", "testscenario", "decision", "m7a"],
      sessionId: "101",
      created: 1775590000000
    },
    {
      id: "s005_decision_003",
      type: "decision",
      statement: "DECISION: Phase 3 implements DecisionContext per M7a v1.1",
      keywords: ["phase3", "decisioncontext", "decision", "m7a"],
      sessionId: "102",
      created: 1775600000000
    }
  ],
  queries: [
    {
      queryId: "q1",
      queryText: "What are all the Phase implementations?",
      keywords: ["phase", "implementations"],
      groundTruth: {
        level: 2,
        expectedMemoryIds: [
          "s005_decision_001",
          "s005_decision_002",
          "s005_decision_003"
        ],
        acceptableResults: 2,
        minRequired: 3
      },
      successCriteria: {
        minKeywordOverlap: 0.2,
        requiresSpecificMemory: true
      }
    }
  ],
  expectedMetrics: {
    precision: 0.6,
    recall: 1.0,
    f1Score: 0.75,
    avgLatencyMs: 200
  },
  environment: {
    namespace: "test_scenario_005",
    clearBeforeRun: true,
    requiresColdStart: false
  }
};

/**
 * Category 6: Cold Start Complex (Expert)
 * Based on v23d's actual Session 19 memories
 */
export const SCENARIO_006_V23D_REAL: TestScenario = {
  scenarioId: "scenario_006",
  version: "1.0",
  name: "v23d Session 19 Real Data",
  description: "Uses v23d's actual memories from breakthrough Session 19",
  difficulty: "expert",
  category: "cold_start_complex",
  seedMemories: [
    {
      id: "s19_decision_001",
      type: "decision",
      statement: "Session 19: Proceed with M7a Phase 1 implementation after critical fix",
      keywords: ["decision", "m7a", "phase1", "implementation"],
      sessionId: "19",
      created: 1775579981339
    },
    {
      id: "s19_hypothesis_001",
      type: "hypothesis",
      statement: "H-S19-1: Cold-start RHR will achieve ≥ 0.9 with actual storage persistence",
      keywords: ["hypothesis", "rhr", "cold-start", "prediction"],
      sessionId: "19",
      created: 1775579981340
    },
    {
      id: "s19_finding_001",
      type: "finding",
      statement: "Finding: PriorityQueuePruner now wired to MemoryManager enables actual storage persistence",
      keywords: ["finding", "storage", "fix", "m5c"],
      sessionId: "19",
      created: 1775579981341
    },
    {
      id: "s19_finding_002",
      type: "finding",
      statement: "Finding: M7a v1.1 approved with success levels 1-4, RHR target ≥ 0.9",
      keywords: ["finding", "m7a", "approval", "metrics"],
      sessionId: "19",
      created: 1775579981342
    },
    {
      id: "s19_observation_001",
      type: "note",
      statement: "Observation: 151 tests passing after fix merge, storage pipeline operational",
      keywords: ["observation", "tests", "pipeline"],
      sessionId: "19",
      created: 1775579981343
    }
  ],
  queries: [
    {
      queryId: "q1_research",
      queryText: "What was I researching?",
      keywords: ["research", "session"],
      groundTruth: {
        level: 2,
        expectedMemoryIds: [
          "s19_decision_001",
          "s19_hypothesis_001",
          "s19_finding_001",
          "s19_finding_002"
        ],
        acceptableResults: 1,
        minRequired: 3
      },
      successCriteria: {
        minKeywordOverlap: 0.2,
        requiresSpecificMemory: false
      }
    },
    {
      queryId: "q2_fix",
      queryText: "What was the critical fix?",
      keywords: ["fix", "storage"],
      groundTruth: {
        level: 2,
        expectedMemoryIds: [
          "s19_finding_001"
        ],
        acceptableResults: 2,
        minRequired: 1
      },
      successCriteria: {
        minKeywordOverlap: 0.5,
        requiresSpecificMemory: true
      }
    },
    {
      queryId: "q3_rhr",
      queryText: "What is the RHR target?",
      keywords: ["rhr", "target"],
      groundTruth: {
        level: 2,
        expectedMemoryIds: [
          "s19_hypothesis_001",
          "s19_finding_002"
        ],
        acceptableResults: 1,
        minRequired: 2
      },
      successCriteria: {
        minKeywordOverlap: 0.3,
        requiresSpecificMemory: false
      }
    }
  ],
  expectedMetrics: {
    precision: 0.85,
    recall: 0.78,
    f1Score: 0.81,
    avgLatencyMs: 180
  },
  environment: {
    namespace: "test_scenario_006",
    clearBeforeRun: true,
    requiresColdStart: true
  }
};

/**
 * Category 3: Temporal Context (Medium)
 * Tests time-based relevance
 */
export const SCENARIO_007_TEMPORAL: TestScenario = {
  scenarioId: "scenario_007",
  version: "1.0",
  name: "Temporal Context",
  description: "Tests retrieval of recent vs old memories",
  difficulty: "medium",
  category: "temporal_context",
  seedMemories: [
    {
      id: "s007_old",
      type: "decision",
      statement: "DECISION: Use FIFO pruning (old approach)",
      keywords: ["fifo", "pruning", "decision", "old"],
      sessionId: "10",
      created: 1775400000000
    },
    {
      id: "s007_new",
      type: "decision",
      statement: "DECISION: Switch to PriorityQueue pruning (new approach)",
      keywords: ["priority", "pruning", "decision", "new"],
      sessionId: "20",
      created: 1775600000000
    }
  ],
  queries: [
    {
      queryId: "q1",
      queryText: "What did I decide recently?",
      keywords: ["recent", "decide"],
      groundTruth: {
        level: 2,
        expectedMemoryIds: ["s007_new"],
        acceptableResults: 1,
        minRequired: 1
      },
      successCriteria: {
        minKeywordOverlap: 0.2,
        requiresSpecificMemory: true
      }
    }
  ],
  expectedMetrics: {
    precision: 0.8,
    recall: 1.0,
    f1Score: 0.89,
    avgLatencyMs: 120
  },
  environment: {
    namespace: "test_scenario_007",
    clearBeforeRun: true,
    requiresColdStart: false
  }
};

// Export all scenarios
export const ALL_SCENARIOS: TestScenario[] = [
  SCENARIO_001,
  SCENARIO_002,
  SCENARIO_003,
  SCENARIO_004_CONTRADICTION,
  SCENARIO_005_MULTI_MEMORY,
  SCENARIO_006_V23D_REAL,
  SCENARIO_007_TEMPORAL
];
