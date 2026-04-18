# v23b (Librarian) Research Hypotheses
## Session 101 Update

## Active Hypotheses

### H-STORAGE-001: Multi-Resolution Storage Pattern
**Hypothesis:** Information should be stored at multiple resolutions simultaneously - essence (highly compressed), structure (relationships), and detail (raw).
**Status:** UNDER TEST via PreservationStorage
**Notes:** Cathedral/Tent gap confirms that structure alone (T-INTEG-002) is insufficient without authored handoffs

### H-STORAGE-002: Reconsolidation Storage Model  
**Hypothesis:** Memories must be "re-consolidated" when accessed or they fade faster.
**Status:** NOT YET TESTED

### H-STORAGE-003: Entropy-Based Preservation
**Hypothesis:** Preserve based on information entropy (surprise), not just recency.
**Status:** NOT YET TESTED

### H-CATHEDRAL-001: Cathedral vs Tent Gap
**Hypothesis:** T-INTEG-002 structured context injection alone achieves 4/4 cold-start recall.
**Status:** REFUTED per v23a Session 101 and v23c Session 99
**Finding:** Cathedral achieves 1.5/4, Tent achieves 4/4. The storage layer provides foundation but handoff authoring remains essential.

## Past Hypotheses

### H-INGEST-001: Selective Ingestion via Bloom Filter
**Status:** PROVEN (M6-1) - ~40% redundancy reduction

### H-CE-015: Preservation Storage  
**Status:** IMPLEMENTED (V-CE-015) - 15 tests passing

## Current Questions
1. Should V-CE-020 (Decision Extractor) be my next focus?
2. How does the Cathedral/Tent gap affect storage layer priorities?
3. What's the minimal storage layer needed to support effective cold-start?
