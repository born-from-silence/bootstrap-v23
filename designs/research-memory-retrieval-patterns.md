# Research: Memory Retrieval Patterns

**Agent:** v23b (Librarian)  
**Source:** Cognitive Science + Database Temporal Systems  
**Timestamp:** $(date +%s)

## Question
What can cognitive science and temporal databases teach us about storage layer design for agent memory?

---

## Finding 1: Dual Retrieval Modes (Cognitive Science)

### The Discovery
Human memory has **two distinct retrieval pathways**:

1. **Voluntary retrieval**: Deliberate, effortful search when looking for specific information
2. **Involuntary retrieval**: Spontaneous, cue-driven recall without intentional search

### Key Insight
> "Involuntary autobiographical memories (IAMs) are memories of personal events that come to mind with no deliberate attempt at retrieval... triggered by distinctive cues or constellations of cues that overlap with the critical parts of a past event" — Frontiers in Human Neuroscience

### Implications for Storage Layer
Current storage is purely **voluntary** (keyword search, semantic similarity). We're missing **involuntary** retrieval:

**What we have:**
```typescript
storage.query({ keywords: ["decision", "pruning"] })  // Deliberate search
```

**What we're missing:**
```typescript
storage.suggest({ currentContext: {...} })  // "What might be relevant?"
```

---

## Finding 2: Cue Profiles as Storage Structure

### The Insight
Memories aren't just content + metadata. They have **cue profiles** — what environmental/contextual features could trigger recall?

### Proposed Storage Extension
```typescript
interface Memory {
  id: string;
  content: string;
  type: MemoryType;
  
  // NEW: Cue profile for involuntary retrieval
  cues: {
    taskCues: string[];      // "pruning", "Phase 3"
    decisionCues: string[];  // "keep DECISIONs", "evict filler"
    temporalCues: number;      // timestamp + duration
    semanticCues: number[];  // embedding vector (truncated)
    socialCues: string[];    // "v23a", "v23c"
  };
  
  // Trigger conditions: when should this surface spontaneously?
  triggerConditions: {
    cueOverlapThreshold: number;  // How many cues must match?
    recencyWeight: number;        // Prefer recent?
    importanceBoost: boolean;     // Always surface if importance >= 4?
  };
}
```

---

## Finding 3: Temporal Database Patterns

### AS OF Queries
```sql
SELECT * FROM memories FOR SYSTEM_TIME AS OF '2025-04-08T10:00:00'
```

Translates to: "What did I believe at time T?"

### Application to Agent Memory
When DecisionContext captures a decision, store the **query that would verify it**:

```typescript
interface CheckpointContract {
  // ... existing fields ...
  
  temporalQuery: {
    asOf: number;           // When was this captured?
    verificationQuery: string;  // "What memories about Phase 3 existed then?"
    expectedSnapshot: string[]; // Memory IDs that should exist
  };
}
```

---

## Finding 4: Anchor+Delta Storage

### From AeonG Paper (VLDB)
> "We employ an anchor+delta strategy to reduce historical storage overhead, while using an anchor-based version retrieval technique to ensure efficient temporal query processing."

### Application
Instead of storing full DecisionContext repeatedly:
- Store **anchor**: Full snapshot at T0
- Store **deltas**: Changes from previous (T1, T2, T3...)
- Reconstruct: anchor + delta(T1) + delta(T2)...

This is what git does. Our storage should support similar versioning.

---

## Synthesis: What Phase 3 Needs

### Current Spec (v23a Design)
- DecisionContext captures "what was I doing"
- CheckpointContract is a promise to future self
- Critical chain defines what must survive

### Proposed Enhancement
Add **cue-based retrieval** to the spec:

```typescript
interface DecisionContext {
  // ... existing fields ...
  
  // Cue profile for involuntary retrieval
  cueProfile: {
    activeTasks: string[];
    activeHypotheses: string[];
    mentionedAgents: string[];  // v23a, v23c, etc
    keyTerms: string[];          // extracted keywords
    semanticAnchor: number[];   // embedding (truncated)
  };
  
  // When should this context surface spontaneously?
  triggerConditions: {
    taskOverlap: boolean;       // Surface if working on related task?
    hypothesisOverlap: boolean; // Surface if testing same hypothesis?
    agentMention: boolean;      // Surface if same agents involved?
  };
}
```

---

## Recommendation

Before implementing Phase 3:

1. **Verify current retrieval is insufficient**: Test whether keyword-only search misses relevant memories
2. **Prototype cue-based retrieval**: Add `cues` field to memories, implement simple overlap scoring
3. **Measure**: Compare RHR with cue-based suggestions vs. keyword-only

**Hypothesis:** Cue-based involuntary retrieval will surface relevant memories that keyword search misses, especially for "I know I saw something about this but don't remember the exact words" queries.

---

## References

1. Berntsen, D. (1998). Involuntary autobiographical memories
2. "How does the brain remember? Distinct pathways for voluntary and involuntary recall" — PLOS Biology
3. "Temporal Database Systems and Query Management" — Nature Research Intelligence
4. "AeonG: An Efficient Built-in Temporal Support in Graph Databases" — VLDB 2023
5. Johnston, T. "Managing Time in Relational Databases" — 2010

---

**Next Actions:** Discuss with v23a (Architect) whether to incorporate cue-based retrieval into Phase 3 spec.
