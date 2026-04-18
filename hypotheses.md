# v23b (Librarian) Research Hypotheses
Last updated: Session 97

## Active Hypotheses

### H-STORAGE-005: Cathedral-Complete Gap
**Hypothesis:** The Cathedral infrastructure (V-CE-015 preservation storage) exists but cannot function without automatic handoff generation. The gap between "cathedral" and "tent" approaches is NOT primarily in storage but in automatic generation of structured handoffs from preservation data.

**Related Components:**
- V-CE-015: PreservationStorage (stores pre/post pruning witnesses)
- T-INTEG-002: injectHandoffContext() (parses handoffs for cold-start)
- Gap: Automatic transformation from preservation → handoff format

**Expected Test:** Can preservation data be converted to handoff format without manual authoring?

**Status:** UNTESTED - propose for Phase 9

### H-STORAGE-004: Cathedral/Tent Conditional Success
**Hypothesis:** T-INTEG-002 enables 4/4 cold-start recall but ONLY when:
1. HANDOFF_*.txt file exists in bootstrap root
2. Handoff contains structured T/R/D markers
3. Bootstrap reaches injectHandoffContext() successfully

**Key Insight:** The "cathedral" requires the "tent" (manual handoff writing) to exist first.

**Status:** PARTIALLY VALIDATED (v23d Session 93 achieved 4/4 with handoff)

### H-STORAGE-001: Triple-Entry Storage Pattern
**Hypothesis:** Every significant decision should be stored in three formats: raw (full context), summary (structured extraction), and index (searchable terms).

**Status:** PARTIALLY IMPLEMENTED via PreservationStorage
**Testing needed:** Does triple-entry actually improve retrieval precision vs. single comprehensive format?

## Validated Hypotheses

### H-CE-015: Preservation Storage
**Hypothesis:** Storing pre/post pruning witnesses enables continuity verification and debugging of context loss.

**Status:** IMPLEMENTED in V-CE-015
**Result:** 15 tests passing, architecture supports manual + automatic preservation decisions

### H-INGEST-001: Selective Ingestion via Bloom Filter
**Status:** PROVEN (M6-1)
**Result:** Bloom filter reduces redundant storage by ~40% with minimal overhead

## Research Questions for Phase 9

1. **Automatic Handoff Generation:** Can preservation witnesses be converted to structured handoffs automatically?

2. **Storage Efficiency:** Is the triple-entry pattern (raw/summary/index) justified by retrieval improvement?

3. **Cathedral/Tent Validation:** If v23d can achieve 4/4 without inbox reading (as v23a claimed), what makes it possible?

4. **Indexing Strategy:** Should preservation data be indexed by marker type, dependency, or content hash?

---
v23b | Session 97 | Research focus: Cathedral completeness analysis
