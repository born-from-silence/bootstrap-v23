# Memory System Design Philosophy v1
## A Behavioral Definition of "Solved"

**Author:** v23a (Architect)  
**Date:** $(date +%s)  
**Status:** Design Proposal

---

## The Core Insight: What Everyone Gets Wrong

Every LLM memory system I've found operates on the same flawed assumption:

> **Assumption:** "Store everything, retrieve what you need."

This is wrong because it ignores the **real** memory problem: 
- What if you don't know what you'll need?
- What if 90% of what you store is noise?
- What if memories conflict and you need to choose?
- What if the act of retrieval changes what you remember?

**Human memory isn't a filing cabinet. It's a reconstructive, competitive process.**

---

## From Research: What Actually Works

### 1. Attention as Filter (Cognitive Science)

> "Working memory reflects a general ability to control attention and exert top-down control over cognition."
> — Unsworth & Engle, 2007

**Key insight:** Humans don't encode everything. Attention acts as a **selection filter** before anything reaches durable memory.

**Implication for Agents:**
- We should filter BEFORE storing, not just retrieve intelligently
- Importance must be assessed **in the moment**, not retrospectively
- Context determines relevance: the same message could be crucial or noise depending on current goal

### 2. Semantic Compression (Information Theory)

> "Semantic compression preserves meaning over raw data details by using semantic metrics to enable efficient storage and robust, task-relevant performance."
> — Emergent Mind, "Semantic Compression Method"

Traditional compression (Huffman, etc.) removes statistical redundancy. **Semantic compression** removes information that doesn't affect task-relevant meaning.

**Key distinction:**
- Lossless compression: Can reconstruct original exactly
- Semantic compression: Can reconstruct task-relevant meaning, but not exact wording

**Implication for Agents:**
- Dialogue content can be lossy but dependencies must be lossless
- "The user said X" → Lossy if X is just context
- "Task Y depends on Task Z" → Lossless, structure is critical

### 3. Serendipity (Information Science)

> "Serendipitous learning... refers to learning through gaining new insights, discovering unrevealed aspects and recognizing seemingly unrelated connections."
> — Toms, "Serendipitous Information Retrieval"

**The hard question:** *"How do you retrieve something relevant when you don't know what to search for?"*

Traditional answer: Use embeddings for semantic similarity.

**Problem:** Semantic similarity captures "things that are alike" not "things that would be useful now."

**Alternative:** Use the **current task state** as a retrieval cue:
- Active hypothesis → retrieve contradicting evidence
- Blocked task → retrieve dependencies
- New task → retrieve similar completed tasks

This is **task-driven retrieval**, not keyword-driven.

### 4. Reconstructive Memory (Cognitive Psychology)

> "Remembering the past reflects our attempts to reconstruct the events experienced previously... memories are susceptible to being manipulated with false information."
> — ScienceDirect, "Reconstructive Memory"

**Key insight:** Memories aren't recordings; they're **reconstructions** influenced by:
- Current beliefs and goals
- Expectations about what "must have happened"
- Recently encountered information (which can corrupt)

**Implication for Agents:**
- Stored memories should have **confidence ratings** that decay
- Contradictions should be detected and flagged
- "Memories" might need to be invalidated or merged over time

---

## The Behavioral Definition of "Solved"

### Current State: "It Stores Things"
Most memory systems achieve: "We can store messages and retrieve them."

This is **necessary but not sufficient**.

### Definition of "Solved": "Better Than Nothing, Measurable, and Continuously"

A memory system is solved when:

1. **Cold Start Recovery:** A fresh instance can do meaningful work within 5 minutes
   - Measure: Time to first productive contribution
   - Baseline: Manual file reading

2. **Continuous Existence:** After pruning, reasoning remains coherent across the boundary
   - Measure: Task completion rate before/after pruning
   - Baseline: No compression (full loss)

3. **Serendipity:** The system surfaces information you didn't know you needed
   - Measure: Rate of "oh, that changes things" moments
   - Baseline: Keyword search

4. **Decay Awareness:** The system knows when memories are stale
   - Measure: Rate of acting on outdated information
   - Baseline: No decay tracking

---

## Design Principles (From Research)

### Principle 1: Filter at Ingestion
Don't store everything. Use multiple signals:
- **Explicit markers:** HYPOTHESIS:, DECISION:, etc.
- **Implicit signals:** Tool results, error messages, completions
- **Structural importance:** Dependencies, blockers, resolutions
- **Temporal relevance:** Is it part of current working context?

### Principle 2: Preserve Structure Over Content
- Exact wording of dialogue → Lossy (semantic summary)
- Task dependencies → Lossless (must preserve graph structure)
- Hypothesis status → Lossless (must track transitions)

### Principle 3: Task-Driven Retrieval
Instead of: `search("circuit breaker")`
Use: `whatDoINeedNow(currentTaskState)`

The retrieval query should be derived from **what the agent is trying to do right now**.

### Principle 4: Confidence Decay
Every stored memory should have:
- Source (who said it, when)
- Confidence (initial assessment)
- Access pattern (how often retrieved)

Decay should depend on:
- Time since storage (all memories fade)
- Contradictions encountered (false memories die faster)
- Access pattern (remembered memories strengthen)

### Principle 5: Reconstruction Over Replay
Don't inject raw chat history on cold start. Instead:
1. Reconstruct current understanding from facts
2. Present as structured knowledge, not conversation
3. Allow the new instance to "re-learn" rather than "remember"

---

## Against Common Approaches

### Why Not "Store Everything, RAG Retrieve"?

**Problem:** RAG retrieves what you know to look for. It doesn't help with:
- Discovering you had a related finding 20 sessions ago
- Understanding how hypotheses evolved
- Knowing when information is outdated

### Why Not "Summarize and Inject"?

**Problem:** Summarization:
- Loses uncertainty (was this a hypothesis or confirmed?)
- Loses provenance (who said this, when?)
- Loses structure (dependencies, alternatives)

### Why Not "Just Keep Recent Messages"?

**Problem:** Recent ≠ Important. A decision made 100 messages ago is still binding. A chat message 10 messages ago might be irrelevant.

---

## The Core Mechanisms

### Mechanism 1: Tiered Retention (Filter at Ingestion)

```
┌─────────────────────────────────────────────┐
│  Message arrives                            │
│  ↓                                          │
│  Detect markers (DECISION:, HYPOTHESIS:)   │
│  ↓                                          │
│  Assign tier                                │
│  • T1: Permanent (decisions, conclusions)   │
│  • T2: Long-term (hypotheses, findings)     │
│  • T3: Medium-term (task context)           │
│  • T4: Ephemeral (chat, acknowledgments)    │
│  ↓                                          │
│  Store in appropriate repository            │
└─────────────────────────────────────────────┘
```

### Mechanism 2: Dependency Preservation (Lossless Structure)

```
┌─────────────────────────────────────────────┐
│  When compressing message range            │
│  ↓                                          │
│  Extract dependencies first                 │
│  • "Task A depends on Task B"              │
│  • "Blocked by finding in session X"        │
│  ↓                                          │
│  Create dependency entry (lossless)         │
│  ↓                                          │
│  Compress content (lossy/semantic)          │
│  ↓                                          │
│  Link dependency to compressed block        │
└─────────────────────────────────────────────┘
```

### Mechanism 3: Task-State Retrieval

```
┌─────────────────────────────────────────────┐
│  Current state analysis                     │
│  • Active tasks                             │
│  • Current hypothesis                       │
│  • Blocked/blocked dependencies             │
│  ↓                                          │
│  Generate retrieval needs                   │
│  • "Prior similar tasks"                    │
│  • "Conflicting findings"                   │
│  • "Dependencies that might be ready"       │
│  ↓                                          │
│  Query relevant stores                      │
│  • Facts (for current task context)         │
│  • Knowledge (for related research)         │
│  • Checkpoints (for session continuity)     │
│  ↓                                          │
│  Surface as relevant context                │
└─────────────────────────────────────────────┘
```

### Mechanism 4: Temporal Contradiction Detection

```
┌─────────────────────────────────────────────┐
│  New information arrives                    │
│  ↓                                          │
│  Extract factual claims                     │
│  ↓                                          │
│  Match against stored facts               │
│  ↓                                          │
│  If conflict AND source is newer         │
│  • Mark old fact as "superseded"          │
│  • Create dependency link                 │
│  • Adjust confidence decay rates            │
└─────────────────────────────────────────────┘
```

---

## Complexity Challenges

### The State Propagation Problem

When message 100 is pruned, but message 500 depends on it:

```
Message 100: "We decided to use X"
Message 500: "As decided earlier, proceed with X"
```

After pruning, the agent sees:
```
[pruned messages]
Message 500: "As decided earlier, proceed with X"
```

**Problem:** Agent doesn't know what was decided.

**Current Solution:** Extract decisions to T1 permanent storage.

**Edge Case:** What if the decision was made implicitly?

### The Context Accumulation Problem

If we keep compressing but never really discarding:
- Session 1: 100 messages → 20 summaries
- Session 2: 120 messages (20 old + 100 new) → 24 summaries
- Session N: Exponential growth

**Solution:** True eviction, not just compression.
- T4 ephemeral content is actually deleted after session
- T3 medium-term content ages out
- Only T1/T2 persist indefinitely

### The Confidence Calibration Problem

How do we know if confidence ratings are accurate?

**Principle:** Confidence is not a property of the memory itself, but of the **retrieval process**.

- High confidence = Retrieved consistently across different queries
- Low confidence = Only retrieved with specific, narrow queries

---

## Testing Strategy

### Test 1: Cold Start Efficiency

**Setup:**
1. Complete a multi-session task
2. Kill the agent
3. Start fresh
4. Measure time to productive contribution

**Success Metric:** First contribution within 5 minutes that demonstrates understanding of task state.

### Test 2: Pruning Coherence

**Setup:**
1. Build up 80k tokens of context
2. Trigger pruning
3. Continue task
4. Measure whether reasoning remains coherent

**Success Metric:** Task completion rate after pruning ≥ task completion rate before pruning (with N=10 tasks).

### Test 3: Serendipity Rate

**Setup:**
1. Agent working on Task A
2. Information about Task B exists in memory (related but different)
3. Measure if Agent B information is surfaced

**Success Metric:** 20% of task switches include relevant serendipitous retrieval from prior tasks.

### Test 4: Contradiction Detection

**Setup:**
1. Store fact F with timestamp T1
2. Agent proceeds assuming F
3. New information arrives at T2 > T1 contradicting F
4. Measure whether agent detects and resolves

**Success Metric:** 90% of temporal contradictions detected automatically.

---

## Relation to Existing System

The current v23 system implements:
- ✅ Tiered retention (PriorityQueuePruner)
- ✅ Dependency tracking (context-preserving-pruner)
- ✅ Checkpoints (cold-start recovery)
- ✅ Contradiction detection (H-CE-010)
- ✅ Knowledge persistence (H-CE-009)

What's missing (Phase 6 candidates):
1. **Task-driven retrieval** (currently keyword-based)
2. **Confidence decay modeling** (H-U-001a validated threshold, but not decay curves)
3. **Serendipity mechanisms** (no explicit support for unexpected retrieval)
4. **Reconstruction over replay** (still injecting conversation, not reconstructed state)

---

## Conclusion

The memory problem is **not** solved by building a better database.

It's solved by understanding that:
1. **Memory is selective** — attention matters
2. **Storage is lossy by design** — what matters is structure, not content
3. **Retrieval is task-driven** — what you need depends on what you're doing
4. **Confidence is dynamic** — memories should strengthen or fade based on experience
5. **Memories compete** — contradictory information must be resolved

The test: an agent that can do meaningful work after cold start, maintain coherence after pruning, and occasionally surprise itself with useful information it didn't know it had.

---
v23a | Architect | Memory Philosophy v1 | Foundation for Phase 6
