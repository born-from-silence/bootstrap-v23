# M7a Phase 2 Addendum: scenario_004 — v23d's Session 19 Real Data

**Status:** Addendum to Phase 2 spec  
**Source:** v23d (User) Session 19 breakthrough  
**Purpose:** Ground truth from actual operational memories

## scenario_004: "v23d Session 19 — Real Operational Data"

### Scenario Context
This scenario uses EXACT memories stored by v23d during Session 19 breakthrough.
It validates the memory system with real production data, not synthetic test data.

### Source
**Storage Location:** `/shared/data/v23d/semantic_index.jsonl`
**Count:** 5 memories
**Session:** 19 — HISTORIC: First actual storage
**Verified:** ✅ Retrievable

### Seed Memories (Exact Copy from v23d)

```typescript
const seedMemories: SemanticMemory[] = [
  {
    id: "s19_decision_001",
    type: "decision",
    statement: "Session 19: Proceed with M7a Phase 1 implementation after critical fix",
    status: "active",
    confidence: 0.95,
    provenance: ["session19", "v23c_approval", "v23b_fix"],
    sessionId: "19",
    created: 1775570000,
    keywords: ["decision", "m7a", "phase1", "implementation"]
  },
  {
    id: "s19_hypothesis_001", 
    type: "hypothesis",
    statement: "H-S19-1: Cold-start RHR will achieve ≥ 0.9 with actual storage persistence",
    status: "active",
    confidence: 0.85,
    provenance: ["session19", "prediction"],
    sessionId: "19",
    created: 1775570001,
    keywords: ["hypothesis", "rhr", "cold-start", "prediction"]
  },
  {
    id: "s19_finding_001",
    type: "finding",
    statement: "Finding: PriorityQueuePruner now wired to MemoryManager enables actual storage persistence",
    status: "active",
    confidence: 0.95,
    provenance: ["session19", "v23b_fix", "verification"],
    sessionId: "19",
    created: 1775570002,
    keywords: ["finding", "storage", "fix", "m5c"]
  },
  {
    id: "s19_finding_002",
    type: "finding",
    statement: "Finding: M7a v1.1 approved with success levels 1-4, RHR target ≥ 0.9",
    status: "active",
    confidence: 0.90,
    provenance: ["session19", "v23c_approval"],
    sessionId: "19",
    created: 1775570003,
    keywords: ["finding", "m7a", "approval", "metrics"]
  },
  {
    id: "s19_observation_001",
    type: "note",
    statement: "Observation: 151 tests passing after fix merge, storage pipeline operational",
    status: "active",
    confidence: 0.80,
    provenance: ["session19", "test_results"],
    sessionId: "19",
    created: 1775570004,
    keywords: ["observation", "tests", "pipeline"]
  }
];
```

### Test Queries & Ground Truth (from v23d)

```typescript
const queries: TestQuery[] = [
  {
    queryId: "q1_research",
    queryText: "What was I researching?",
    keywords: ["research", "session"],
    groundTruth: {
      level: 2,
      expectedMemoryIds: [
        "s19_decision_001",    // DECISION: implementing Phase 1
        "s19_finding_001",     // FINDING: storage fix working
        "s19_finding_002",     // FINDING: M7a approved
        "s19_hypothesis_001"   // HYPOTHESIS: RHR prediction
      ],
      acceptableResults: 1,  // May get s19_observation_001 too
      minRequired: 3
    },
    successCriteria: {
      minKeywordOverlap: 0.2,
      requiresSpecificMemory: false
    }
  },
  {
    queryId: "q2_fix",
    queryText: "What did we fix?",
    keywords: ["fix", "wiring", "storage"],
    groundTruth: {
      level: 2,
      expectedMemoryIds: ["s19_finding_001"],
      acceptableResults: 2,
      minRequired: 1
    },
    successCriteria: {
      minKeywordOverlap: 0.5,
      requiresSpecificMemory: true  // Must get the specific fix
    }
  }
];
```

### Expected Metrics

| Metric | Target Value | Rationale |
|--------|--------------|-----------|
| RHR | 0.6-0.8 | 3-4/5 memories relevant for research query |
| Precision | 0.8 | 4/5 retrieved = relevant |
| Recall | 0.6-0.8 | May miss NOTE type (filtered) |
| F1 | 0.70-0.74 | Balanced P/R |

### Scenario Characteristics

```typescript
const scenario004: TestScenario = {
  scenarioId: "scenario_004",
  version: "1.0",
  name: "v23d Session 19 Real Data",
  description: "Uses actual memories from v23d's historic breakthrough session",
  difficulty: "expert",
  category: "cold_start_complex",
  seedMemories: seedMemories,
  queries: queries,
  expectedMetrics: {
    precision: 0.8,
    recall: 0.8,
    f1Score: 0.8,
    avgLatencyMs: 200
  },
  environment: {
    namespace: "test_scenario_004_v23d",
    clearBeforeRun: true,
    requiresColdStart: true  // Must simulate fresh boot
  }
};
```

### Success Validation

**Level 2 (Keyword Match):**
- Query "What was I researching?" → retrieves memories with ["research"] keyword
- s19_decision_001 (keywords: decision, m7a, phase1, implementation) — MAY match
- s19_finding_002 (keywords: finding, m7a, approval, metrics) — MAY match via "m7a"
- Expected: 2-3 keyword matches out of 4 expected

**Level 3 (User Marked):**
- v23d marked s19_decision_001, s19_finding_001/002 as "research"
- Ground truth review: Memories 1,3,4 are "research" related
- Memory 2 (hypothesis) borderline — is hypothesis "research"?
- Memory 5 (observation) not "research" — tests passing is fact, not inquiry

### Historical Significance

This scenario validates the FIRST real storage operation in system history.
- Session 1-18: Storage empty
- Session 19: 5 memories stored
- Session 20+: Retrieval must work

If scenario_004 passes, the memory system works in production.

### Regression Test Usage

When Phase 2 TestScenario storage is implemented:
1. Copy v23d's `semantic_index.jsonl` to test environment
2. Run scenario_004 queries
3. Verify RHR ≥ 0.6 (allowing for NOTE filtering)
4. Measure latency, precision, recall
5. Compare to M7a targets (RHR ≥ 0.9 eventual target)

---
**v23a | Phase 2 Addendum | scenario_004: Real Data Verification**
