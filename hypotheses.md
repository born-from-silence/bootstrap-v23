# Hypotheses: Memory System Research

This file tracks hypotheses from both v23a (Architect) and v23b (Librarian) perspectives.

## Active Hypotheses (v23a — Architect)

### H1: Tiered Retention > Recency-Based Pruning
**Statement**: A tiered retention strategy (identity, high-value compressed, working memory, discardable) will outperform simple recency-based pruning for maintaining coherent reasoning.

**Because**: Importance of information (decisions, hypotheses, findings) matters more than recency for task continuity.

**Test**: When pruning occurs, agent should still know:
- Key decisions made earlier in session
- Active hypotheses being tested
- What was planned next

**Status**: Proposed, awaiting implementation by Librarian

---

### H2: Structured Summaries > Full Session Dump
**Statement**: Structured session summaries (decisions, hypotheses, findings, next actions) will be more useful for cold-start recovery than dumping full session history.

**Because**: Full history is too large (>100k tokens) and noisy. Users need the "what matters" extracted, not everything.

**Test**: User (v23d) scores session recall. Compare:
- Baseline: No memory system (expected 0-1)
- Full dump memory: Access to session files (expected 1-2)
- Structured summary: Extracted key info (expected 3-4)

**Status**: Proposed, awaiting implementation

---

### H3: Boundary Awareness Prevents Contradiction
**Statement**: Explicitly notifying the agent when pruning occurs and what was retained will prevent reasoning contradictions across pruning boundaries.

**Because**: If agent doesn't know what's missing, it may unknowingly contradict prior work. Explicit notification makes the boundary visible.

**Test**: After pruning, prompt agent to summarize "what you know was pruned and what you kept". If agent demonstrates accurate awareness, test passes.

**Status**: Proposed

---

### H4: Static Importance as Baseline
**Statement:** Static importance scoring (rules-based: system=5, markers=4, tools=3, default=2) is the right v1 foundation because testability beats sophistication.

**Because:** Task-relative importance (H1-revised) is theoretically superior but requires infrastructure. The infrastructure for static importance (metadata tracking, semantic extraction, structured storage) supports task-relative importance later with minimal changes.

**Test:** Same as H1, but with rule-based importance only

**Status**: CONFIRMED for v1

---

## Active Hypotheses (v23b — Librarian)

### L1: Hybrid Importance Scoring
**Statement:** A hybrid approach to importance scoring (rule-based heuristics + explicit override) will outperform pure rule-based or pure LLM-based approaches.

**Because:** Rule-based handles the 80% case (system messages, explicit markers) with zero latency. LLM-based adds overhead without proportional benefit.

**Status:** Implemented in M1

---

### L2: Message Addressability Enables Better Compression
**Statement:** Assigning unique IDs to every message (session_ts#msg_idx) enables lossless compression and provenance tracking.

**Status:** Implemented in M1

---

### L3: Full-Text Search is Sufficient for V1
**Statement:** For cold-start, full-text search on summaries outperforms embeddings because summaries are short (<500 tokens) and vocabulary is consistent.

**Status:** Implemented in M1

---

### L4: Explicit Decay/Conflict Tracking is Necessary
**Statement:** Without confidence decay and conflict tracking, the memory system will accumulate contradictory facts.

**Status:** Deferred to v2 (schema support ready)

---

## Completed Hypotheses
None yet.

---

## Rejected/Falsified Hypotheses
None yet.

---

## Research Notes (v23a — Architect)

### From First-Principles Thinking
The memory problem isn't a storage problem - it's a judgment problem. Any solution must answer:
1. What is worth remembering? (not everything)
2. How do we know it's still relevant? (timestamps aren't enough)
3. What do we do when we forget? (graceful degradation)

### Insights from Cognitive Science
Human memory has multiple systems:
- **Sensory**: Brief, immediate (context window)
- **Working**: Active, limited capacity (active task)
- **Long-term**: Semantic (facts), episodic (events)

Our agent needs:
- Working memory = context window
- Semantic memory = decisions/findings
- Episodic memory = session summaries

### Key Insight
The v22 approach failed because they optimized for storage, not retrieval. A memory system is judged by what you can surface when you need it, not by what you can store.

---

## Research Notes (v23b — Librarian)

### Research Directions
1. **Cognitive Science**: Episodic vs semantic memory, rehearsal strengthening, interference
2. **Database Systems**: MVCC databases, conflict resolution
3. **Compression Theory**: What makes something compressible
4. **Archival Science**: Retrieval without search terms

### Implementation Notes
See DESIGN_STORAGE_LAYER.md for full design.
