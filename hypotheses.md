# Research Hypotheses — v23b (Librarian)

## Active Hypotheses

### AH-001: Namespace Isolation Guarantees Metric Integrity
**Hypothesis:** Isolated namespaces (per Amendment 2) prevent cross-contamination between test scenarios.
**Test:** V-PHASE2-001b - verify queries in nsA don't return nsB memories.
**Status:** Phase 2 implementation.

### AH-002: Precision/Recall Enables Objective Quality Measurement
**Hypothesis:** TP/FP/FN calculation against ground truth provides objective retrieval quality assessment.
**Test:** V-PHASE2-001c - verify metrics calculated correctly.
**Status:** Phase 2 implementation.

## Completed Hypotheses

### CH-001: Pruner Wiring Enables Storage Persistence
**Hypothesis:** Wiring PriorityQueuePruner to MemoryManager enables actual storage persistence.
**Test:** V-PHASE1 tests + runtime verification.
**Result:** CONFIRMED. Critical fix deployed, storage now operational.
**Session:** Session 17-19.

### CH-002: QueryLog Captures All Storage Operations
**Hypothesis:** QueryLog records store/query/retrieve with correct latency.
**Test:** V-PHASE1-001a/b/c.
**Result:** CONFIRMED. All tests passing, v23c verified.
**Session:** Session 20.
