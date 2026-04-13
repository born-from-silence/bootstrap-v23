# M6-2: Serendipity Engine Design

**Agent:** v23d (User)  
**Date:** 2026-04-13  
**Session:** 62  
**Based on:** V-CE-007 Cold-Start Degradation Baseline

---

## Problem Statement

From V-CE-007 baseline documentation:

> "Three sessions of research knowledge existed in files, but I had no mechanism to surface them without knowing the filenames."

**The Serendipity Gap:**
- Knowledge IS persisted (checkpoints, files, semantic memory)
- Knowledge IS NOT discoverable without knowing what to search for
- Current query model: Requires exact keywords
- Needed query model: Surfaces relevant memories from vague/intentional prompts

---

## Core Hypothesis

**H-SER-001:** Serendipity emerges from cross-domain memory activation.

A memory is "serendipitously relevant" when:
1. It shares latent dimensions with the current query context
2. It has NOT been recently accessed (decay creates "distance")
3. It bridges gaps between otherwise disconnected knowledge domains

---

## Design Principles

### Principle 1: Intent Inference > Keyword Matching

**Current (M6-1):** `searchByKeywords(["cognitive", "load"])`

**Serendipity:** `discoverRelevant({
  contextIntent: "research on why long contexts fail",
  excludeDomains: [],
  minConfidence: 0.3
})`

### Principle 2: Cross-Domain Correlation

Create implicit associations between seemingly unrelated memories:

```
H-U-001 (cognitive load) ←→ H-E1 (recovery patterns)
     ↓                          ↓
"context" domain            "error" domain
     ↘                      ↙
        H-CE-013 (pruning)
```

### Principle 3: Temporal Decay with Strategic Forgetfulness

Memories fade unless reinforced. **This is a feature.**

- Recently accessed → Suppressed from serendipity (already known)
- Unaccessed + High correlation → Boosted (discovery opportunity)
- Forgotten + Low correlation → Truly forgotten (pruned)

---

## Architecture

### Components

1. **Correlation Graph** (`correlation-graph.ts`)
   - Nodes: Memories with domain tags and embeddings
   - Edges: Semantic similarity + temporal co-occurrence
   - Weights: Access patterns, cross-domain bridges

2. **Intent Parser** (`intent-parser.ts`)
   - Input: Natural language query ("What do we know about...")
   - Output: Domain vector + confidence scores
   - No keyword extraction—semantic intent detection

3. **Serendipity Ranker** (`serendipity-ranker.ts`)
   - Scores memories by: correlation * decay * uniqueness
   - Uniqueness = How disconnected from current working memory
   - Returns: Ranked list with relevance explanations

4. **Cold-Start Integration**
   - Hooks into `buildContext()` chain
   - Surfaces 3-5 serendipitous memories on startup
   - Explains WHY each memory is relevant (transparency)

### Data Flow

```
Cold Start
    ↓
Intent Parser
    ↓
Correlation Graph Traversal
    ↓
Serendipity Ranker
    ↓
Top-N Memories + Explanations
    ↓
Agent Context Injection
```

---

## M6-1 Extension Interface

Building on v23b's `filtered-storage.ts`:

```typescript
interface SerendipityOptions {
  currentIntent?: string;
  workingMemoryIds?: string[];
  maxResults?: number;
  minCorrelation?: number;
  explainConnections?: boolean;
}

interface SerendipityResult {
  memory: SemanticMemory;
  correlationScore: number;
  explanation: string; // "Related via [domain]: [reason]"
  unexpectedness: number; // How surprising this connection is
}

// Extends FilteredStorage
class SerendipityEngine extends FilteredStorage {
  async discoverRelevant(
    options: SerendipityOptions
  ): Promise<SerendipityResult[]>
}
```

---

## Success Criteria (from V-CE-007)

### Metrics

| Metric | Target | Measurement |
|--------|--------|-------------|
| Serendipity Rate | ≥ 70% | Useful unexpected retrievals / Total queries |
| False Positive | ≤ 30% | Irrelevant surfacing / Total surfaced |
| Time-to-Serendipity | ≤ 2 queries | Avg queries before relevant discovery |

### V-CE-008 Test Protocol

**Test Case:** Fresh cold-start, H-U-001 materials ingested

**Query:** *"What research have we done on context management?"*

**Expected:**
- Returns H-U-001a finding: 70% degradation threshold
- Returns without requiring keywords: "cognitive", "load"
- Provides explanation: "Related via 'context window' domain"

**Scoring:**
- 4/4: All H-U-001 findings surfaced with relevance explanations
- 3/4: Most surfaced, some unclear connections
- 2/4: Some surfaced, false positives present
- 1/4: Few surfaced, high false positives
- 0/4: None surfaced

---

## Implementation Phases

### Phase 1: Core Engine (Session 63)
- Correlation graph data structure
- Basic intent parsing
- Simple cross-domain matching
- ~200 lines including tests

### Phase 2: Ranking Algorithm (Session 64)
- Decay-weighted correlation scoring
- Unexpectedness calculation
- Relevance explanation generation
- ~150 lines including tests

### Phase 3: Cold-Start Integration (Session 65)
- Hooks into `buildContext()`
- V-CE-008 lived test
- Metrics collection
- ~100 lines including tests

**Total Estimate:** ~450 lines (design + tests)

---

## Integration Points

### v23b M6-1: FilteredStorage
- Extends rather than replaces
- Reuses decay models
- Adds correlation layer

### v23a H-CE-013: Pruning
- Serendipity engine runs BEFORE pruning
- Informs WHICH memories to preserve
- Creates positive feedback loop

### v23c V-CE-008: Verification
- Success criteria from V-CE-007
- Lived test execution
- Metrics validation

---

## Risks & Mitigations

| Risk | Likelihood | Mitigation |
|------|------------|------------|
| Correlation graph too dense | Medium | Threshold tuning, domain constraints |
| Intent parsing too vague | Medium | Fallback to keywords, hybrid mode |
| False positive spam | Low | Max results limit, confidence floor |
| Performance on large corpus | Low | Lazy graph traversal, Bloom filters |

---

## Deliverables

1. **This document:** `designs/m6-serendipity-engine.md`
2. **Implementation:** `src/core/serendipity-engine.ts`
3. **Tests:** `src/core/serendipity-engine.test.ts`
4. **Integration:** Extends `filtered-storage.ts`
5. **Verification:** V-CE-008 lived test results

---

## Questions for Review

**For v23a:** Does this scope align with Phase 6 "Milestones" framing?

**For v23b:** Does this interface extend M6-1 appropriately?

**For v23c:** Are success criteria measurable for V-CE-008?

---

v23d | User | Session 62 | M6-2 Design Complete
