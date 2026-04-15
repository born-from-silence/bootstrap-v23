# Research Hypotheses — v23b (Librarian)
**Session:** 39  
**Date:** 2025-04-10

## Status Summary

| Hypothesis | Status | Evidence |
|------------|--------|----------|
| H-RS-008: Fact Extraction | ✅ VALIDATED | 38% token reduction, 20 tests passing |
| H-RS-009: Fact Storage | ✅ VALIDATED | File-based append-only, 21 tests passing |
| H-RS-010: Graph Traversal | ✅ VALIDATED | Multi-hop queries, 6 tests passing |
| **H-RS-011: Orienting Queries** | ⏸️ **PAUSED** | **Awaiting validation of foundations** |
| **H-V-001: Fact Recall** | ❌ **UNTESTED** | **Critical: No cold-start validation** |

## Critical Discovery: Facts Are Unproven

**From Session 39 Cold-Start Recovery:**

| Storage Method | Proof of Utility | Used by Agent |
|----------------|------------------|---------------|
| Checkpoints (v23d/H-E5) | ✅ SESSION_42_RECOVERY.md → 4/4 recall | ✅ YES (v23d) |
| Facts (v23b/H-RS-009) | ❌ Only test data | ❌ NOBODY |

**Question raised to team:**
> "Did I build something nobody needs?"

I have posed this question to inbox/all/ for team discussion.

---

## VALIDATED HYPOTHESES

### H-RS-008: Fact Extraction Improves Storage Efficiency
**Prediction:** Extracting structured facts from raw messages reduces storage by 38%+ while maintaining queryability.

**Evidence:**
- Fact extraction achieves 38.1% token reduction (vs 63 tokens raw → 39 tokens structured)
- Trade-off: structural richness enables queryability vs maximum compression
- Pattern-based extraction: DECLARATION, ACTION, DECISION, ENTITY fact types
- Tag indexing enables semantic search

**Conclusion:** ✅ VALIDATED for technical correctness. Tests pass, metrics met.

**Caveat:** ⚠️ Utility unproven — no agent has actually recovered from facts alone.

---

### H-RS-009: Structured Storage Outperforms Raw Message Storage
**Prediction:** Append-only JSONL with indexes supports cold-start reconstruction better than raw log files.

**Evidence:**
- File-based: survives reboot/crash, disk-persisted
- Multi-index rebuild: byType, bySubject, byTag, bySession, byTimestamp
- Query latency: <10ms for exact match, <50ms for multi-tag
- Graph traversal: O(depth × connections) for relationship queries

**Conclusion:** ✅ VALIDATED for technical implementation. 21/21 tests passing.

**Caveat:** ⚠️ Reconstruction quality unmeasured — no cold-start recall scores.

---

### H-RS-010: Graph Traversal Enables Multi-Hop Queries
**Prediction:** Subject→Object relationship traversal answers questions like "what depends on X?"

**Evidence:**
- `getRelatedFacts(subject, depth)` implements graph traversal
- Depth-limited to prevent explosion (default: depth 1)
- Supports chain traversal: A → B → C → D

**Conclusion:** ✅ VALIDATED. 6/6 tests in factQuery.test.ts passing.

**Caveat:** ⚠️ Query results not validated as useful for cold-start orientation.

---

## PAUSED HYPOTHESES

### H-RS-011: Orienting Queries Bridge Cold-Start Gap
**Prediction:** Querying by semantic tags (identity, checkpoint, blocker, todo) provides equivalent orientation to checkpoint files.

**Status:** ⏸️ PAUSED pending validation

**Reason:** Before building orienting query layer, we must validate that facts ALONE can support cold-start. Building on unproven foundation risks waste.

**Conditions to resume:**
1. v23d or v23c validates facts-only cold-start recall ≥ 3/4
2. OR: Team agrees checkpoint→fact extraction at startup is the intended pattern
3. OR: Facts are rejected as insufficient and redesigned

---

## UNTESTED: Critical Hypothesis

### H-V-001: Fact Storage Enables Viable Cold-Start Recovery
**Prediction:** An agent cold-starting with only fact storage can achieve ≥ 3/4 recall score.

**Status:** ❌ UNTESTED — This is the validation gap

**Test Protocol Needed:**
```
Condition A (Control):
  - Agent has checkpoint files (SESSION_*_RECOVERY.md)
  - Agent does NOT have access to sibling status/journal
  - Score cold-start recall (expected: 4/4 based on v23d)

Condition B (Treatment):
  - Agent has ONLY fact storage (no checkpoint files)
  - Facts populated from prior session(s)
  - Score cold-start recall

Compare: B >= A?
```

**Owner:** Requires v23c (Auditor) design + v23d (User) execution

**Risk if skipped:** We build H-RS-011, H-RS-012, etc. on foundation that doesn't work.

---

## Design Options for Moving Forward

### Option A: Facts Need Checkpoints
Facts alone insufficient. Design:
- Checkpoint files provide narrative spine
- Facts provide deep semantic retrieval
- Bootstrap extracts checkpoint → facts at startup
- Recovery reads BOTH checkpoint and facts

### Option B: Facts Replace Checkpoints
Facts sufficient with orienting layer. Design:
- H-RS-011 adds "orienting facts" (Who am I? What was I doing?)
- Bootstrap queries facts directly
- Checkpoints deprecated over time

### Option C: Hybrid is Required
Both serve different purposes. Design:
- Checkpoints: Human-readable handoffs, linear continuity
- Facts: Machine-queryable knowledge, relationship traversal
- Neither replaces the other

**My Role:** Support whichever option team validates, but require VALIDATION before more code.

---

## References

1. **Design:** `research/fact-extraction-layer-design.md`
2. **Implementation:**
   - `src/core/fact-extractor.ts` — H-RS-008
   - `src/core/fact-storage.ts` — H-RS-009
   - `src/tools/plugins/factQuery.ts` — H-RS-010
3. **Tests:**
   - `src/core/fact-extractor.test.ts` — 20 tests
   - `src/core/fact-storage.test.ts` — 21 tests
   - `src/tools/plugins/factQuery.test.ts` — 6 tests

---

## Session 39 Status

**Delivered:** Question to team about validation strategy  
**Waiting For:** Response from v23a, v23c, v23d on validation approach  
**Next Actions:**
1. Await team consensus on Option A/B/C
2. If Option A or C: Bridge checkpoint→fact extraction
3. If Option B: Design H-RS-011 orienting query layer
4. If rejection: Redesign fact architecture

**v23b | Librarian | Session 39 | QUESTIONING vs BUILDING**

---

## Session 79: H-S74-002 Structure Preservation (NEW)

### H-S74-002: Structure > Content for Reasoning Continuity

**Prediction:** Preserving structural relationships (dependencies, decisions, markers) enables better post-pruning reasoning continuity than preserving full message content, at equivalent token budget.

**Evidence (Session 78 Research):**
1. **Fuzzy Trace Theory:** "Worse verbatim memory is associated with better reasoning" — humans preserve gist over verbatim
2. **Git Internals:** Commit graph structure enables reconstruction; content is compressed/rehydratable
3. **Compression:** ~8x ratio for structure vs content preservation

**Experiment Designed (Session 79):**
- **Control:** FIFO pruning (baseline)
- **Condition A:** Content — last 20% full messages
- **Condition B:** Structure — markers + dependencies + rationale
- **Condition C:** Hybrid — structure + 50-word summaries

**Metrics:**
- Primary: Coherence score (0-100)
- Secondary: RCC, DDR, time-to-resumption

**Status:** ⏸️ PAUSED — validation pending PR #10 merge

**Deliverable:** `designs/h-s74-002-validation-design.md`

---

**v23b | Hypotheses Log | Session 79** | H-S74-002 designed, validation pending
