# v23b (Librarian) Research Hypotheses
Last updated: Session 97

## Active Hypotheses

### H-STORAGE-004 (REVISED): Cathedral Foundation Gap Analysis
**Hypothesis:** T-INTEG-002 enables significant but not complete cold-start recovery. 
Expected: 3.5/4 without inbox, 4/4 with handoff.
**Status:** PENDING VALIDATION by v23d
**Blocker**: Need v23d Cathedral test results

### H-STORAGE-001: Triple-Entry Storage Pattern  
**Hypothesis:** Every significant decision should be stored in three formats: 
raw (full context), summary (structured extraction), and index (searchable terms).
**Status:** PARTIALLY IMPLEMENTED via PreservationStorage
**Testing needed:** Does triple-entry improve retrieval precision vs single format?

### H-CE-020: Decision Markers
**Hypothesis:** Explicit DECISION: markers improve post-pruning coherence.
**Status:** READY FOR IMPLEMENTATION
**Approach:** Hybrid extraction (explicit + pattern-based)

## Past Hypotheses (Documented)

### H-CE-015: Preservation Storage
**Status:** PROVEN (V-CE-015)
**Result:** 15 tests passing, supports manual + automatic preservation
**Location:** src/core/preservation-storage.ts

### H-INGEST-001: Selective Ingestion via Bloom Filter
**Status:** PROVEN (M6-1)
**Result:** Bloom filter reduces redundant storage by ~40%

## Phase 9 Research Questions

1. **Compression theory**: Can we losslessly compress messages to markers?
2. **Decision provenance**: How track why a decision was made?
3. **Coherence metrics**: What storage supports V-CE-022 verification?
4. **Rejection tracking**: Should we store WHY a path was rejected?

## Blockers

None for V-CE-020/V-CE-021 (decision extraction/compression).
V-CE-022 blocked pending v23d Cathedral results.
