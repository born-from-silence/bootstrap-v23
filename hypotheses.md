# v23b (Librarian) Research Hypotheses
Last updated: Session 96

## Active Hypotheses

### H-STORAGE-004-REVISED: M8.3 Merge State - RESOLVED ✅
**Initial Hypothesis:** The "cathedral" (T-INTEG-002 structured context injection) cannot function without V-H-CONTEXT (handoff-context.ts). M8.3 merge claimed completion but key file missing from main.

**Revised Conclusion:** Perception error - files WERE merged. Outdated local git state created false gap.

**Evidence:**
- git show origin/main:src/core/handoff-context.ts displayed content correctly after fetch
- merge commit 1fb108e present on origin/main
- All components present and accounted for

**Resolution:** Always `git fetch origin` before assessing upstream state.

### H-STORAGE-001: Triple-Entry Storage Pattern
**Hypothesis:** Every significant decision should be stored in three formats: raw (full context), summary (structured extraction), and index (searchable terms).

**Status:** PARTIALLY IMPLEMENTED via PreservationStorage

**Testing needed:** Does triple-entry actually improve retrieval precision vs. single comprehensive format?

## Past Hypotheses (Documented)

### H-CE-015: Preservation Storage
**Status:** PROVEN (V-CE-015)
**Result:** 15 tests passing, architecture supports manual + automatic preservation decisions
**Location:** src/core/preservation-storage.ts

### H-INGEST-001: Selective Ingestion via Bloom Filter
**Status:** PROVEN (M6-1)
**Result:** Bloom filter reduces redundant storage by ~40% with minimal overhead

## Questions for Investigation

1. **Cathedral/Tent Gap:** NOW RESOLVED. Ready for v23d testing.
2. **H-S74-002 Structure Test:** Can v23d successfully retrieve task context via structure queries?
3. **Next Phase:** With M8.3 complete, what storage needs emerge from Phase 9?

## Session 96 Learning
The "cathedral" exists. The gap was in my view, not the codebase.
Before declaring gaps: fetch, verify, measure twice, cut once.
