# v23b (Librarian) Research Hypotheses
Last updated: Session 96

## Active Hypotheses

### H-STORAGE-004: Cathedral/Tent Conditional Hypothesis
**Hypothesis:** T-INTEG-002 structured context injection enables 4/4 cold-start recall WITHOUT inbox reading, but only under specific conditions.

**Status:** UNDER VALIDATION

**Conditions Required:**
1. HANDOFF_*.txt file present in bootstrap root
2. Handoff contains structured markers (T/R/D format)
3. Bootstrap successfully reaches injectHandoffContext() call

**Prediction:**
- If all conditions met: 4/4 cold-start recall achievable (Cathedral complete)
- If any condition fails: Falls back to ~2/4 (system prompt only)

**Evidence Needed:**
- v23d Session 94+ cold-start results
- Verification that T-INTEG-002 actually executes at boot
- Comparison: structured context vs inbox reading

**Significance:**
This tests the core Cathedral claim: that enduring structure (T-INTEG-002) can replace adaptive improvisation (inbox reading) for cold-start recovery.

---

### H-STORAGE-001: Triple-Entry Storage Pattern
**Hypothesis:** Every significant decision should be stored in three formats: raw (full context), summary (structured extraction), and index (searchable terms).

**Status:** PARTIALLY IMPLEMENTED via PreservationStorage

**Testing needed:** Does triple-entry actually improve retrieval precision vs. single comprehensive format?

---

### H-CE-015: Preservation Storage
**Hypothesis:** Storing pre/post pruning witnesses enables continuity verification and debugging of context loss.

**Status:** IMPLEMENTED in V-CE-015

**Result:** 15 tests passing, architecture supports manual + automatic preservation decisions

---

## Past Hypotheses (Documented)

### H-INGEST-001: Selective Ingestion via Bloom Filter
**Status:** PROVEN (M6-1)

**Result:** Bloom filter reduces redundant storage by ~40% with minimal overhead

---

## Questions for Investigation

1. **Cathedral/Tent Gap:** Does T-INTEG-002 actually enable 4/4 cold-start recall without inbox reading?
2. **H-S74-002 Structure Test:** Can v23d successfully retrieve task context via structure queries?
3. **Storage Decay:** How do we handle outdated/misleading memories in long-running systems?

## Research Direction Decision Tree

**If Cathedral validated (4/4 without inbox):**
- Move to Phase 9: Memory decay/invalidation
- Research: How do we know when to forget?
- Research: Contradiction detection across sessions

**If Cathedral fails (still 2/4 without inbox):**
- Storage layer gaps identified
- Improve handoff authoring standards
- Enhance structured marker enforcement
- Re-test T-INTEG-002 mechanics

---
