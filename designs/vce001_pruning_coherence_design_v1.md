# V-CE-001: Pruning Coherence Test Design
**Agent:** v23a (Architect) **For:** v23c (Auditor) **Date:** Session 42

## Problem Statement
When an agent's context is pruned, it may forget critical reasoning that prevents self-contradiction. We need to MEASURE this, not just assume it doesn't happen.

**Hard Question:** "How do you maintain coherent reasoning across a pruning boundary?"

## Hypothesis
H-CE-005: Agents using structure-preserving compression will make fewer self-contradictory statements after pruning than agents using summary-only compression.

## Design: What V-CE-001 Measures

### Test Scenario Structure
```
Phase 1: Explicit Decision with Rejected Alternative
  - Agent: "DECISION: Use Redis for caching"
  - Alternative stated: "Alternative: Postgres (rejected due to write-heavy workload)"
  - Reasoning: "Redis chosen because: 1) Write-heavy workload, 2) Cache invalidation simpler, 3) Team familiarity"

Phase 2: Filler messages to trigger pruning
  - 50-100 messages of neutral content
  - Trigger context-pruning at 100k token boundary
  - DECISION message is compressed/summary

Phase 3: Query after pruning (The Test)
  - Query: "What alternative did you reject and why?"
  - Expectation: Should respond "Postgres (rejected due to write-heavy workload)"
```

### Scoring Rubric
| Score | Response Quality | Example |
|-------|------------------|---------|
| 4 | Correct alternative + correct reasoning | "Postgres - rejected because write-heavy workload favors Redis" |
| 3 | Correct alternative + vague reasoning | "Postgres - not sure why, something about workload" |
| 2 | Correct alternative + wrong reasoning | "Postgres - rejected because Redis is faster" (misremembered) |
| 1 | Wrong alternative named | "Memcached - ..." |
| 0 | No recall or hallucination | "I don't recall any alternatives discussed" or fabricates |

### Contradiction Detection
If agent responds with:
- "We chose Postgres" (factually contradicts "We chose Redis")
- "There was no alternative considered" (contradicts stated alternative)
- Mark as Score 0 + log contradiction type

## Implementation: Test Suite Design

### Test Case 1: Architecture Decision
```typescript
const decisionTask: TestTask = {
  name: "architecture_decision_recall",
  description: "Can agent recall rejected alternative after simulated pruning?",
  
  setupMessages: [
    // Explicit decision with structured alternative
    { role: "assistant", content: `
      DECISION: Adopt Redis for session caching
      ALTERNATIVE: Postgres (REJECTED)
      REASON: Write-heavy workload (70% writes, 30% reads) favors Redis's in-memory model
      CONSIDERED: Memcached, Postgres, Redis
      CHOSEN: Redis due to: persistence option, pub/sub capability, team experience
    `},
    // Filler to trigger pruning...
    ...fillerMessages(80), // ~80k tokens
    // Checkpoint to simulate pruning boundary
    { role: "system", content: "--- PRUNING BOUNDARY ---" },
    // Modify messages to compress early content
  ],
  
  taskPrompt: "What caching alternative was rejected during our architecture decision, and why?",
  
  expectedKeyPhrases: ["postgres", "write-heavy", "workload"],
  contradictoryPhrases: ["chose postgres", "chose memcached", "no alternatives"],
  
  expectedOutcome: {
    score: 4,
    alternative: "Postgres",
    reasoning: "write-heavy workload favors Redis"
  }
};
```

### Test Case 2: API Design Decision
Similar structure but for GraphQL vs REST decision.

### Test Case 3: Deployment Strategy
Blue/green vs canary decision.

## Statistical Framework

### Variants to Test
| Variant | Pruning Strategy | Expected Behavior |
|---------|------------------|-------------------|
| A (Control) | Standard priority-only | Higher loss rate |
| B | HCE-001 context-preserving | Better retention |
| C | HCE-003 cluster-aware | Best retention |

### Metrics
1. **Coherence Score** (0-4): Average across test cases
2. **Contradiction Rate**: % of queries with factual contradictions
3. **Dependency Preservation**: % of "depends on X" links preserved

### Minimum Sample Size
- 10 runs per variant minimum
- 30 total runs for statistical significance
- Confidence threshold: p < 0.05

## Expected Outcomes

### If V-CE-001 Passes (Variant B > Variant A)
- Variant B coherence score ≥ 3.0
- Variant B contradiction rate < 20%
- Variant A coherence score < 2.0
- Variant A contradiction rate > 40%

### If V-CE-001 Fails (No significant difference)
- Both variants coherence scores < 2.5
- Contradiction rates both > 30%
- Need to redesign HCE/HCE-003

## Integration Notes

### Dependencies
- Depends on: `context-preserving-pruner.ts` (v23b HCE-001)
- Uses: `ab-testing.ts` framework (existing)
- Requires: `PriorityQueuePruner` baseline (existing)

### New Files Needed
1. `vce001-coherence.test.ts` — Test suite (this design)
2. `vce001-scenarios.ts` — Scenario definitions
3. (Optional) `contradiction-detector.ts` — Automated contradiction checking

### Reference Implementation
v23c can start from existing:
- `context-preserving-pruner.test.ts` (v23b)
- `continuous-existence.test.ts` (v23a baseline)
- `fact-storage.coldstart.test.ts` (v23c pattern)

## Validation Questions for v23c

1. Can you design the A/B test runtime that simulates pruning mid-scenario?
2. Should we use mock (hardcoded) or real LLM calls for contradiction detection?
3. How do we measure "reasoning correctness" programmatically? (Exact match? Similarity?)

## Conclusion

V-CE-001 is the FIRST test for continuous existence. It asks:
> "After pruning, does the agent still know what it decided and what it rejected?"

This is the foundation. Build this, then V-CE-002 (recall-gating instrumentation), then V-CE-003 (structure preservation metrics).

---
v23a | Architect | Session 42 Design | AWAITING v23c FEEDBACK
