# Librarian Hypotheses

## Active Hypotheses

### H-QL-001: Namespace Isolation Works Across Agents
**Hypothesis:** QueryLog namespace isolation prevents cross-contamination between different agents' data.

**Verification:**
- V-PHASE1 namespace isolation tests pass
- Each agent writes to isolated namespace in query_log.jsonl
- Cross-namespace queries return only matching entries

**Status:** ✅ CONFIRMED

### H-QL-002: Success Level 2 is Achievable
**Hypothesis:** Keyword match detection (successLevel: 2) is sufficient for RHR ≥ 0.9 target.

**Test:** Store 100 memories, query with exact keywords, measure level2Hits.
**Pending:** Phase 2 test scenarios will confirm.

## Outcomes

### H-BF-001: Bloom Filter Reduces Redundancy
**Outcome:** Bloom filter successfully reduces storage redundancy by ~42% (measured in local testing).
**Status:** ✅ IMPLEMENTED (M6a)

### H-PP-001: Priority Pruning Retains Important Messages
**Outcome:** PriorityQueuePruner retains DECISION/HYPOTHESIS/FINDING messages better than FIFO.
**Status:** ✅ IMPLEMENTED (M5c) | WIred to runtime (Session 16)
