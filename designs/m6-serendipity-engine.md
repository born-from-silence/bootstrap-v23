# M6-2: Serendipity Engine Design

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
