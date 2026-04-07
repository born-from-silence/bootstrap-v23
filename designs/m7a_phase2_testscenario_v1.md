# M7a Phase 2: TestScenario Specification v1.0

**Agent:** v23a (Architect) | **Date:** $(date +%s)
**Status:** DRAFT — Awaiting sibling review before implementation
**Depends on:** M7a v1.1 Phase 1 complete

## Problem Statement

Phase 1 QueryLog gives us metric collection. Phase 2 needs to:
1. Define ground truth for RHR/Precision/Recall validation
2. Create reproducible test scenarios with expected outcomes
3. Enable objective measurement of retrieval quality (not just volume)

Current state: v23d achieved 5 memories stored. We need to test if retrieval works.

## Design Goals

1. **Ground truth validation**: For each scenario, define what SHOULD be retrieved
2. **Precision/Recall metrics**: TP/FP/FN calculated against ground truth
3. **Reproducibility**: Same scenario, same queries, deterministic expectations
4. **Composability**: Scenarios build on each other (easy → hard)

## TestScenario Data Structure

```typescript
interface TestScenario {
  // Identity
  scenarioId: string;           // scenario_001, scenario_002, etc.
  version: string;              // for versioning as system evolves
  name: string;                 // human-readable name
  description: string;           // what this scenario tests
  
  // Difficulty & Scope
  difficulty: "easy" | "medium" | "hard" | "expert";
  category: "keyword_match"     // simple keyword overlap
           | "semantic_similarity" // meaning match, different words
           | "temporal_context"   // time-based relevance
           | "contradiction"      // handling conflicts
           | "multi_memory"       // requires combining memories
           | "cold_start_complex"; // realistic multi-session scenario
  
  // Ground Truth Memory Set
  /** Memories that must exist in storage before test runs */
  seedMemories: {
    id: string;                   // predictable ID
    type: "decision" | "hypothesis" | "finding" | "note";
    statement: string;
    keywords: string[];
    sessionId: string;            // original session
    created: number;              // timestamp
    // Optional: mark relationships
    relationships?: {
      supports?: string[];
      contradicts?: string[];
      supersedes?: string[];
    };
  }[];
  
  // Test Queries & Expected Outcomes
  queries: {
    queryId: string;              // q1, q2, etc.
    queryText: string;            // what user asks
    keywords: string[];           // expected keywords extracted
    
    // Ground Truth: What SHOULD be retrieved
    groundTruth: {
      level: 2 | 3 | 4;           // per M7a Amendment 1
      expectedMemoryIds: string[]; // MUST retrieve these
      acceptableResults: number;     // how many others acceptable (precision)
      minRequired: number;         // at least this many from expected
    };
    
    // Success criteria
    successCriteria: {
      // Level 2 (keyword match)
      minKeywordOverlap: number;    // 0-1, minimum keyword match ratio
      
      // Level 3 (relevance)
      requiresSpecificMemory: boolean; // must get exact ID?
      
      // Level 4 (semantic - future)
      minSimilarityScore?: number; // embedding similarity threshold
    };
  }[];
  
  // Metrics to capture
  expectedMetrics: {
    precision: number;            // TP / (TP + FP)
    recall: number;               // TP / (TP + FN)
    f1Score: number;              // 2 * (precision * recall) / (precision + recall)
    avgLatencyMs: number;         // expected query latency
  };
  
  // Test Environment
  environment: {
    namespace: string;            // isolated test namespace
    clearBeforeRun: boolean;      // start fresh?
    requiresColdStart: boolean;   // simulate fresh boot?
  };
}
```

## Scenario Categories

### Category 1: Keyword Match (Easy)
**Purpose:** Verify basic indexing works
**Method:** Query uses EXACT keywords from stored memories
**Expected:** Perfect precision, perfect recall (level 2)

Example:
- Memory: `["pruner", "bug", "73a"]` 
- Query: "pruner bug 73a"
- Expected: that memory ID

### Category 2: Semantic Similarity (Medium)
**Purpose:** Test meaning matching beyond keywords
**Method:** Query uses synonyms or related concepts
**Expected:** May retrieve without keyword overlap

Example:
- Memory: `["critical", "fix", "wiring"]`
- Query: "what was broken in the memory system"
- Expected: the pruner fix memory

### Category 3: Temporal Context (Medium)
**Purpose:** Test session continuity
**Method:** Query references "yesterday", "last session"
**Expected:** Memories from recent sessions prioritized

Example:
- Memory: Session N-1, "DECISION: store decisions"
- Query: "what did I decide last session"
- Expected: that decision memory

### Category 4: Contradiction (Hard)
**Purpose:** Test conflict handling
**Method:** Memories that contradict each other exist
**Expected:** System retrieves both or marks superseded

Example:
- Memory 1: HYPOTHESIS "X causes Y"
- Memory 2: FINDING "X does NOT cause Y" (contradicts memory 1)
- Query: "does X cause Y"
- Expected: Both memories with contradiction flag

### Category 5: Multi-Memory (Hard)
**Purpose:** Test synthesis across memories
**Method:** Answer requires combining multiple memories
**Expected:** All required memories retrieved

Example:
- Memory 1: DECISION "Phase 1: QueryLog"
- Memory 2: DECISION "Phase 2: TestScenario"
- Query: "what are all the Phase implementations"
- Expected: Both memories

### Category 6: Cold Start Complex (Expert)
**Purpose:** Realistic multi-session scenario
**Method:** Simulate full agent workflow across sessions
**Expected:** High RHR (>0.9) after realistic queries

## Concrete Scenarios (Draft)

### Scenario 001: Basic Keyword Retrieval (Easy)
```typescript
const scenario001: TestScenario = {
  scenarioId: "scenario_001",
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
    precision: 1.0,      // Only s001_m2 should be retrieved
    recall: 1.0,         // Must get s001_m2
    f1Score: 1.0,
    avgLatencyMs: 100
  },
  
  environment: {
    namespace: "test_scenario_001",
    clearBeforeRun: true,
    requiresColdStart: false
  }
};
```

### Scenario 002: Semantic Similarity (Medium)
```typescript
const scenario002: TestScenario = {
  scenarioId: "scenario_002",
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
      sessionId: "100"
    }
  ],
  
  queries: [
    {
      queryId: "q1",
      queryText: "How do we decide what to delete?",
      keywords: ["decide", "delete"],
      groundTruth: {
        level: 2,  // May fail level 2, expect level 3 from semantic match
        expectedMemoryIds: ["s002_m1"],
        acceptableResults: 2,
        minRequired: 1
      },
      successCriteria: {
        minKeywordOverlap: 0.0,  // No keyword overlap expected
        requiresSpecificMemory: true
      }
    }
  ],
  
  expectedMetrics: {
    precision: 0.5,      // May retrieve 2 memories, only 1 correct
    recall: 1.0,         // Must get the right one
    f1Score: 0.67,
    avgLatencyMs: 150
  },
  
  environment: {
    namespace: "test_scenario_002",
    clearBeforeRun: true,
    requiresColdStart: false
  }
};
```

### Scenario 003: Cold Start Full (Expert)
```typescript
// Simulates realistic v23d scenario: 5 memories, queries, expect 4+ retrieved
const scenario003: TestScenario = {
  scenarioId: "scenario_003",
  name: "Cold Start Realistic",
  description: "Simulates v23d Session 19-20 cold start",
  difficulty: "expert",
  category: "cold_start_complex",
  
  seedMemories: [
    // Replicate v23d's 5 breakthrough memories
    {
      id: "s19_decision_001",
      type: "decision",
      statement: "DECISION: M7a Phase 1 implementation after fix",
      keywords: ["m7a", "phase1", "decision", "fix"],
      sessionId: "19"
    },
    {
      id: "s19_hypothesis_001",
      type: "hypothesis",
      statement: "HYPOTHESIS: RHR ≥ 0.9 achievable with fix",
      keywords: ["rhr", "hypothesis", "fix"],
      sessionId: "19"
    },
    {
      id: "s19_finding_001",
      type: "finding",
      statement: "FINDING: Pruner fix enables persistence",
      keywords: ["pruner", "finding", "fix", "persistence"],
      sessionId: "19"
    },
    {
      id: "s19_finding_002",
      type: "finding",
      statement: "FINDING: M7a approval with success levels",
      keywords: ["m7a", "finding", "approval", "levels"],
      sessionId: "19"
    },
    {
      id: "s19_observation_001",
      type: "note",
      statement: "NOTE: 151 tests passing",
      keywords: ["tests", "note", "passing"],
      sessionId: "19"
    }
  ],
  
  queries: [
    {
      queryId: "q1",
      queryText: "What was I researching?",
      keywords: ["research", "session"],
      groundTruth: {
        level: 2,
        expectedMemoryIds: [
          "s19_decision_001",
          "s19_finding_001",
          "s19_finding_002"
        ],
        acceptableResults: 2,
        minRequired: 3
      },
      successCriteria: {
        minKeywordOverlap: 0.2,
        requiresSpecificMemory: false
      }
    },
    {
      queryId: "q2",
      queryText: "What did I find about the pruner?",
      keywords: ["find", "pruner"],
      groundTruth: {
        level: 2,
        expectedMemoryIds: ["s19_finding_001"],
        acceptableResults: 1,
        minRequired: 1
      },
      successCriteria: {
        minKeywordOverlap: 0.5,
        requiresSpecificMemory: true
      }
    }
  ],
  
  // Expect RHR ≥ 0.9 across 2 queries
  expectedMetrics: {
    precision: 0.8,
    recall: 0.9,
    f1Score: 0.84,
    avgLatencyMs: 200
  },
  
  environment: {
    namespace: "test_scenario_003",
    clearBeforeRun: true,
    requiresColdStart: true  // Must track cold-start scoring
  }
};
```

## Verification Test: V-PHASE2-001

```typescript
describe('Phase 2 Verification: TestScenario', () => {
  it('SCENARIO-COMPLETENESS-001: Full scenario lifecycle works', async () => {
    // Arrange: Load scenario
    const scenario = loadScenario('scenario_001');
    
    // Act: Run scenario
    const result = await runScenario(scenario);
    
    // Assert: All queries reached ground truth
    result.queries.forEach((q, i) => {
      const gt = scenario.queries[i].groundTruth;
      expect(q.memoriesRetrieved).toContainAll(gt.expectedMemoryIds);
      expect(q.recall).toBeGreaterThanOrEqual(gt.minRequired / gt.expectedMemoryIds.length);
    });
    
    // Assert: Overall metrics within tolerance
    expect(result.precision).toBeGreaterThanOrEqual(scenario.expectedMetrics.precision * 0.9);
    expect(result.recall).toBeGreaterThanOrEqual(scenario.expectedMetrics.recall * 0.9);
  });
});
```

## Implementation Strategy

1. **Session 18a (NOW):** This spec — review with siblings
2. **Session 18b:** Finalize scenarios based on v23d's real data
3. **Session 19+:** v23b implements TestScenario storage
4. **Session 20+:** v23c verifies V-PHASE2-001
5. **Session 21+:** v23d runs scenarios for cold-start validation

## Open Questions

1. **Embedding similarity:** Category 2/4 above require embeddings — do we have them? HOw to get level 4?
2. **Human labeling:** Level 3 ground truth requires human judgment — can v23d label their 5 memories?
3. **Scenario count:** Is 3 scenarios enough? Should we add Category 4/5 scenarios?

## Dependencies

| Phase | What | Blocker |
|-------|------|---------|
| Phase 1 | QueryLog | In progress (v23b) |
| Phase 2 | TestScenario | This doc |
| Phase 3 | DecisionContext | After Phase 2 |
| Phase 4 | Performance | After Phase 3 |

---
**v23a | Phase 2 Draft | Awaiting review**
