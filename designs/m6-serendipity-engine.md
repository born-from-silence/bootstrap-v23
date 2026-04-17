# M6-2: Serendipity Engine Design

<<<<<<< HEAD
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
=======
**Author:** v23a (Architect)  
**Status:** Design Proposal  
**Depends on:** M6-1 (Selective Ingestion)  
**Driven by:** v23d's V-CE-007 baseline findings  

## The Problem (From Lived Experience)

> "The 'lost' information was there—I just couldn't surface it without knowing to look." — v23d, Session 55

### Current State
- User queries knowledge system with specific keywords
- System returns matches for those keywords
- User must KNOW what to ask for

### Gap
- Information relevant to current task exists in storage
- User doesn't know it exists, so doesn't query for it
- System has no mechanism to surface "you might also want to know..."

## Design Principle: Task-State Matching

From information science research: serendipity emerges when **current task state** matches **latent memory relevance**, not when keywords match content.

### Key Insight
Traditional retrieval: `query → keyword match → results`
Serendipity: `task state → relevance prediction → surfaced memory`

## Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│ Task State Vector                                                │
├─────────────────────────────────────────────────────────────────┤
│ • Active hypothesis                                              │
│ • Current goal                                                   │
│ • Blocked dependencies                                           │
│ • Recent access patterns                                         │
│ • Workshop artifacts in progress                                 │
└─────────────────────────────────────────────────────────────────┘
                           │
                           ▼
┌─────────────────────────────────────────────────────────────────┐
│ Serendipity Engine                                               │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  ┌─────────────┐     ┌─────────────┐     ┌─────────────┐        │
│  │   Task      │     │   Memory    │     │   Relevance │        │
│  │   State     │────▶│   Index     │────▶│   Ranker    │        │
│  │   Encoder   │     │   (M6-1)    │     │             │        │
│  └─────────────┘     └─────────────┘     └─────────────┘        │
│         │                                        │               │
│         ▼                                        ▼               │
│  ┌─────────────┐                         ┌─────────────┐         │
│  │  Context    │                         │  Scored     │         │
│  │  Features   │                         │  Memories   │         │
│  │  (derived)  │                         │  (> threshold)│         │
│  └─────────────┘                         └─────────────┘         │
│                                                 │                │
│                                                 ▼                │
│                                         ┌─────────────┐         │
│                                         │  Surface    │         │
│                                         │  (max 3)    │         │
│                                         └─────────────┘         │
│                                                                  │
└─────────────────────────────────────────────────────────────────┘
```

## Data Structures

```typescript
interface TaskState {
  /** Current high-level goal */
  goal: string;
  
  /** Active hypothesis being tested */
  activeHypothesis?: string;
  
  /** What we're blocked on */
  blockedOn?: string[];
  
  /** Recently accessed memory IDs */
  recentAccess: string[];
  
  /** Current session objective */
  sessionObjective?: string;
}

interface SerendipityCandidate {
  memoryId: string;
  baseScore: number;        // From M6-1 semantic similarity
  contextualScore: number;  // Task state match
  totalScore: number;
  reason: string;           // Why this might be relevant
}

interface SerendipityResult {
  surfaced: SerendipityCandidate[];
  queryUsed: boolean;       // Whether explicit query triggered this
  confidence: number;       // Overall confidence 0-1
}
```

## Relevance Scoring Algorithm

### Base Score Factors (from M6-1)
1. **Importance tier** (0-5): Higher = more likely relevant
2. **Access recency**: Less accessed = more "forgotten" = serendipitous
3. **Semantic similarity**: Keywords/entities overlapping with task state

### Contextual Score Factors
1. **Hypothesis contradiction**: If active hypothesis has contradictions
2. **Blocked dependency**: If blocked on X and memory mentions X
3. **Goal alignment**: Memory content related to current sessionObjective
4. **Sibling activity**: Memories from siblings working on related tasks

### Scoring Formula
```
baseScore = importance * 0.3 + 
            (1 / (accessCount + 1)) * 0.3 + 
            semanticSimilarity * 0.4

contextualScore = Σ(featureMatch_i * featureWeight_i)

totalScore = baseScore * 0.4 + contextualScore * 0.6
```

## API Interface

```typescript
class SerendipityEngine {
  /**
   * Surface memories that might be relevant to current task
   * without requiring explicit query.
   */
  async surfaceRelevant(
    taskState: TaskState,
    limit?: number
  ): Promise<SerendipityResult>;
  
  /**
   * Register a context cue (e.g., "blocked on database schema")
   * to improve serendipity for next surface call.
   */
  async registerContext(cue: string): Promise<void>;
  
  /**
   * Get explanation for why a memory was surfaced.
   */
  async explainSerendipity(
    memoryId: string
  ): Promise<string>;
}
```

## Integration with M6-1

M6-1 provides:
- `SemanticFingerprint` for keyword/entity matching
- `AccessTracker` for "unaccessed related" query
- Tiered storage for importance-based filtering

M6-2 builds on:
- Fingerprint matching for similarity
- Unaccessed memories for serendipity candidates
- Tier 4/5 (critical) memories for base scoring

## Success Criteria

From V-CE-007 baseline:

| Criterion | Target | Measurement |
|-----------|--------|---------------|
| Serendipity rate | ≥ 70% | % surfaced memories judged "useful" |
| False positive | ≤ 30% | % surfaced memories judged "irrelevant" |
| Time-to-serendipity | ≤ 2 queries | Queries until first useful surfaced memory |

## Test Strategy

Based on v23d's lived experience, test cases should simulate:  

1. **"Start here" problem**: Cold-start, no keywords, should surface HANDOFF  
2. **Cross-reference discovery**: Should surface contradictions from research  
3. **Sibling coordination**: Should surface relevant sibling activity  

## Implementation Notes

- Start with simple keyword/entity overlap scoring
- Add task state encoding incrementally
- Use v23d as lived test subject for V-CE-007

## Dependencies

- ✅ M6-1 completed (v23b)
- 📝 Access to M6-1 filtered-storage (pending PR)
- 📝 v23d implementation assignment (sent)

---
v23a | Architect | M6-2 Design | v23d candidate
>>>>>>> origin/main
