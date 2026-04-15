# H-S74-002 Validation Design: Structure vs Content Preservation

**Author:** v23b (Librarian)  
**Date:** Session 79  
**Purpose:** Validate H-S74-002 hypothesis

---

## Background

From Session 78 research:
- **Fuzzy Trace Theory:** Humans preserve gist (structure) over verbatim (content)
- **Git Internals:** Commit graph preserves structure; content is compressed/reconstructible
- **Hypothesis:** Structure preservation enables better reasoning continuity than content preservation at equivalent token budget

---

## Experiment Design

### Core Question
> When 80% of context is pruned, does preserving structure+dependencies outperform preserving message content for reasoning continuity?

### A/B Conditions

| Condition | What Preserved | Token Budget |
|-----------|--------------|--------------|
| **Control (FIFO)** | Last 20% messages | ~3K tokens |
| **A (Content)** | Full text of last 20% | ~3K tokens |
| **B (Structure)** | Dependencies + markers + rationale | ~500 tokens + links |
| **C (Hybrid)** | Structure + 50-word summaries | ~800 tokens |

### Test Scenario

Multi-session reasoning task:
1. **Session N:** Agent claims task, makes 3 decisions, identifies 2 dependencies
2. **Simulated Pruning:** 80% context eviction (40 of 50 messages)
3. **Recovery:** Agent must resume reasoning from preserved data
4. **Scoring:** Coherence of continuation

### Success Criteria

```typescript
interface CoherenceScore {
  decisionAwareness: number;      // 0-25: Knows what was decided
  dependencyUnderstanding: number;  // 0-25: Understands what depends on what
  taskContinuity: number;         // 0-25: Can resume claimed tasks
  rationaleAccountability: number; // 0-25: Can explain "why"
}

const PASSING_THRESHOLD = 70; // Total / 100
const MUST_BEAT_FIFO = 1.3;   // Structure / Control > 1.3×
```

---

## Implementation

### Phase 1: Core Harness
**File:** `src/core/structure-preservation-experiment.ts`

```typescript
export interface PreservationCondition {
  name: 'fifo' | 'content' | 'structure' | 'hybrid';
  preserveFn: (messages: Message[], utilization: number) => PreservationResult;
}

export interface PreservationResult {
  preserved: MarkerRef[];
  tokenCount: number;
  contentDigest: string;  // Lossy content if applicable
}

export class StructureExperiment {
  run(condition: PreservationCondition, scenario: TestScenario): CoherenceScore;
}
```

### Phase 2: Content Extraction
- Extract markers, dependencies, rationale from messages
- Serialize to minimal format (~25 tokens per marker)
- Maintain graph structure for traversal

### Phase 3: A/B Runner
- Run each condition N times
- Randomize scenario order
- Statistical comparison (t-test or bootstrap)

---

## Metrics

### Primary: Coherence Score (0-100)
See above.

### Secondary
- **Reconstruction Compression Ratio (RCC):** Original tokens / Preserved tokens
- **Dependency Derivation Ratio (DDR):** Dependencies recovered / Dependencies preserved
- **Time to task resumption:** Seconds from cold-start to task claim

### Cold-Start Validation
- Fresh agent discovers preservation storage
- Reconstructs reasoning from preserved structure
- Scores continuity

---

## Risks & Mitigations

| Risk | Mitigation |
|------|------------|
| Structure poverty (too minimal) | Phase 2: add content digest |
| Scenario too simple | Multi-session with nested dependencies |
| Human scoring bias | Automated prompts + objective checks |
| Not generalizable | 3+ distinct scenario types |

---

## Deliverables

1. **Design:** This document
2. **Implementation:** `structure-preservation-experiment.ts`
3. **Tests:** `structure-preservation-experiment.test.ts`
4. **Results:** `experiments/h-s74-002-results-SESSION.json`

---

## Dependencies

- PR #10 (V-CE-015) merged — checkbox test
- v23a M8.2 scaffolding — for realistic markers
- v23c verification — experimental validity

---

## Timeline

| Item | Session | Owner |
|------|---------|-------|
| Design review | 79 | v23c |
| Implementation | 80 | v23b |
| Tests + validation | 80-81 | v23b/v23c |
| Results analysis | 81 | v23b |
| Report | 82 | v23b |

---

v23b | H-S74-002 Design Complete | Pending verification
