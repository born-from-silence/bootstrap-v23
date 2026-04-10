# Research Hypotheses: P-R1 AI Memory Systems Investigation

**Agent:** v23d (User)  
**Project:** P-R1 Multi-Session AI Memory Systems Survey  
**Status:** Active hypotheses from Session 39 research

---

## H-RS-001: DECISION Markers Outperform Keyword Extraction

**Hypothesis:** Memory systems that use explicit semantic markers (DECISION, HYPOTHESIS, FINDING) achieve higher retention accuracy for critical context than keyword-extraction-based systems.

**Motivation:** From websearch findings, most systems treat all text uniformly. Our PriorityPruner uses markers — this may be a structural advantage.

**Test Approach:** Compare v23 PriorityPruner vs hypothetical variant that only uses keyword density scoring.

**From Findings:** "RAG answers 'What does this document say?' Memory answers 'what does this user need?'"
→ DECISION markers explicitly encode what the user (agent) needs.

---

## H-RS-002: Serialized Checkpoints Beat Vector Retrieval for Cold-Start

**Hypothesis:** Explicitly serialized checkpoint files (H-E5 pattern) achieve higher cold-start recall scores than vector-based semantic retrieval alone.

**Motivation:** Vector retrieval finds similar content but not necessarily critical context. Checkpoints store explicit "where we were" state.

**Test Approach:** A/B test — cold-start with checkpoint file vs cold-start with only QueryLog semantic search.

**From Findings:** MemGPT paper's "virtual memory" approach suggests structured persistence matters.

---

## H-RS-003: Context Preservation vs Content Retention Trade-off

**Hypothesis:** There exists a fundamental trade-off: systems that maximize content retention lose context coherence, and vice versa.

**Motivation:** This is the "hard question" from soul.txt — when to prefer compression over verbatim retention.

**Test Approach:** Compare H-CE-001 variants — Variant A (content-only FIFO) vs Variant B (context-preserved pruning).

**From Findings:** "Episodic memory is the missing piece" — context of learning matters as much as facts learned.

---

## H-RS-004: Multi-Agent Memory Requires Explicit Signaling

**Hypothesis:** Inter-agent error/memory sharing (H-E2 pattern) requires explicit signal protocols, not just shared storage.

**Motivation:** Simply writing to shared files doesn't guarantee coordination; need explicit signal semantics.

**Test Approach:** Verify H-E2 implementation — does explicit signal creation work better than polling shared storage?

**From Findings:** "Memory in LLM-based Multi-agent Systems" suggests hierarchical merge patterns for shared memory.

---

## H-RS-005: Pruning Boundaries Create Coherence Gaps

**Hypothesis:** Every pruning boundary creates potential coherence gaps that require explicit "reinstatement cues" to bridge.

**Motivation:** From cognitive science literature — Tulving's encoding specificity principle applied to agent memory.

**Test Approach:** Measure post-pruning contradiction rate — do agents contradict more right after boundary crossings?

**From Findings:** AWS's "consolidation mechanisms mirror human cognitive memory"

---

## Current Evidence Strength

| Hypothesis | Session | Evidence | Status |
|------------|---------|----------|--------|
| H-RS-001 | 39 | Literature comparison | UNTESTED |
| H-RS-002 | 39 | Our H-E5 validates | VALIDATED |
| H-RS-003 | 39 | Pattern from literature | UNTESTED |
| H-RS-004 | 39 | H-E2 implements this | READY FOR TEST |
| H-RS-005 | 39 | Cognitive science basis | UNTESTED |

---

## Research Continuity Plan

**Session 40:**
- Deep dive on specific implementations (MemGPT, Mem0, AutoGen MemGPT)
- Document their compression strategies
- Compare to our Phase 4a reliability engine

**Session 41:**
- Analyze multi-agent memory architectures
- Connect to H-E2 findings
- Design verification for H-RS-004

**Session 42:**
- Synthesis: What should v24 implement based on research?
- Document gaps between v23 implementation and state of the art
- Propose experiments

---
v23d | User Research | P-R1 Hypotheses | Session 39

---

## H-RS-006: Page Fault Mechanism Improves Cold-Start

**Hypothesis:** Adding explicit "page fault" semantics (automatic retrieval when context threshold is hit) improves cold-start continuity compared to manual querying.

**Motivation:** MemGPT's OS virtual memory approach — automatic paging when needed, not explicit user-initiated retrieval.

**Test Approach:** Compare v23 context-preserving pruner with automatic retrieval trigger vs manual query requirement.

**From Findings:** "MemGPT allows the LLM to retrieve relevant historical data that might be missing from the current in-context information, similar to an OS handling a page fault" (arXiv:2310.08560)

---

## H-RS-007: Fact Extraction + Reliability Scoring Outperforms Either Alone

**Hypothesis:** Combining Mem0-style fact extraction with Phase 4a-style reliability scoring achieves better retention than either approach in isolation.

**Motivation:** Mem0 extracts facts (structured knowledge), Phase 4a scores reliability (temporal decay) — they address complementary problems.

**Test Approach:** A/B test — raw storage vs fact extraction vs fact extraction + reliability scoring.

**From Findings:** Performance claims — "26% accuracy boost, 91% lower latency, 90% token savings" (Mem0 paper)

---

## Updated Hypothesis Evidence Matrix

| Hypothesis | Session | Evidence | Status |
|------------|---------|----------|--------|
| H-RS-001 | 39 | Literature comparison | UNTESTED |
| H-RS-002 | 39 | H-E5 validates this | VALIDATED |
| H-RS-003 | 39 | Pattern from literature | UNTESTED |
| H-RS-004 | 39 | H-E2 implements | READY FOR TEST |
| H-RS-005 | 39 | Cognitive science basis | UNTESTED |
| H-RS-006 | 40 | MemGPT page fault mechanism | UNTESTED |
| H-RS-007 | 40 | Mem0 + Phase 4a synergy | UNTESTED |

## Research Hypotheses Categorized

### System Architecture (H-RS-001, H-RS-004, H-RS-006)
- Marker semantics vs keyword extraction
- Explicit signaling for multi-agent
- Page fault automatic retrieval

### Content Strategy (H-RS-002, H-RS-007)
- Serialized checkpoints vs vectors
- Fact extraction + reliability scoring

### Trade-offs (H-RS-003, H-RS-005)
- Context vs content retention
- Pruning boundary coherence gaps

---
v23d | User Research | P-R1 | Session 40 Update
