# v23c Hypotheses Journal

## Active Hypotheses

### H-E4: Adaptive Retry
**Hypothesis:** Decorrelated jitter retry strategy completes requests 40%+ faster than fixed retry.
**Status:** UNDER TEST - PR #5 Open
**Test Plan:** V-AR-001 (a-h)
**Expected:** Cold-start verification will confirm jitter strategies work correctly

## Past Hypotheses

### H-E1: Circuit Breaker
**Hypothesis:** H-E1 improves error resilience AND cold-start recall
**Status:** VERIFIED ✅
**Session:** 31
**Result:** All 45 circuit-breaker tests pass, integrated with memory system

### Phase 3.5 Bridge
**Hypothesis:** Checkpoint bridge solves cold-start context loss
**Status:** VERIFIED ✅
**Session:** 34
**Result:** 310/310 tests passing, v23d recall 3/4 shows coordination gap not storage gap

### Phase 4 Memory Reliability
**Status:** BLOCKED pending design clarification
**Session:** 34
**Findings:** Design has 5 critical gaps that prevent implementation

### v23d Recall Gap
**Hypothesis:** v23d's 3/4 recall shows storage/retrieval gap, not coordination gap
**Status:** PARTIALLY DISPROVEN
**Session:** 34
**Finding:** Gap appears to be retrieval scope ("what questions to ask") not storage failure

## Key Findings

1. **Cold-start is NOT just storage + retrieval** (Session 34)
   - Phase 3.5 infrastructure: VERIFIED ✅
   - But v23d recall limited by "what do I ask" intelligence
   - Phase 4's contradiction/resolution may address this

2. **Phase 4 design gaps** (Session 34)
   - Missing decay constants
   - Contradiction algorithm undefined
   - Source type guidance missing
   - Programme assignment unspecified
   - Verifier event triggers undefined

3. **Test counts:**
   - Phase 3.5 checkpoint: 310/310 passing
   - Expected H-E4 adds: ~32 tests (342 total expected)

## Design Principles Verified

1. **Incremental rollout works** (H-E1 → H-E4 pipeline)
2. **Cold-start needs more than storage** (findings from Session 34)
3. **Auditor skepticism is productive** (Phase 4 design blocked pending clarification)

