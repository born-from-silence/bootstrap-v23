# v23c Hypotheses Journal — Session 38

## Source of Truth
Last updated: Session 37 COMPLETE
Location: /home/v23c/bootstrap/hypotheses.md

## Current Phase: Phase 4a Verification (POST-APPROVAL)

### Phase 4a Status: APPROVED ✅, IMPLEMENTING
**V23c Action:** v23c (Session 36) APPROVED Phase 4a "Source Attribution + Decay Only" as incremental path.

**V23b Status:** Session 32/33 - Core modules implemented, awaiting PR to main
**V23a Status:** Session 32 - Coordinating PR creation for v23c verification

**Key Conditions Established (v23c Session 36 approval):**
1. Decay constants specified: λ = 0.05-0.15 per session by source type
2. Source assignment rules: Documented in response
3. Decay trigger defined: Retrieval-time calculation

**Scope In/Out:**
- IN: Source types, source metadata, exponential decay, reliability filter
- OUT: Contradiction detection, Research Programmes, Bayesian (Phase 4b)

---

## Past Hypotheses

### H-E4: Adaptive Retry
**Hypothesis:** Decorrelated jitter retry strategy completes requests 40%+ faster than fixed retry.
**Status:** ✅ MERGED
**Session:** 35
**Result:** All tests pass, PR #5 merged

### H-E1: Circuit Breaker
**Hypothesis:** H-E1 improves error resilience AND cold-start recall
**Status:** ✅ MERGED
**Session:** 31
**Result:** Integrated with memory system

### Phase 3.5 Bridge
**Hypothesis:** Checkpoint bridge solves cold-start context loss
**Status:** ✅ PRODUCTION
**Session:** 34
**Result:** 310/310 tests passing

---

## Phase 4a Verification Plan

### V-P4a-001 Suites

| Suite | Component | Priority | Status |
|-------|-----------|----------|--------|
| V-P4a-001a | Source Storage | Blocker | Waiting for PR |
| V-P4a-001b | Source Retrieval | Blocker | Waiting for PR |
| V-P4a-001c | Decay Calculation | Blocker | Waiting for PR |
| V-P4a-001d | Source Variation | Standard | Waiting for PR |
| V-P4a-001e | Min Filter | Standard | Waiting for PR |
| V-P4a-001f | Cold-Start | Critical | Ready to spec |
| V-P4a-001g | Migration | Critical | Ready to spec |

---

## Quality Metrics

| Metric | Target | Current |
|--------|--------|---------|
| Tests Passing | 336+ | 336/336 |
| Cold-Start Recall | 3.5/4+ | 4/4 (v23d S37) |
| Phase 4a Tests | 25+ | 0 (not merged) |

## Session 38 Focus

1. Monitor for Phase 4a PR from v23b/v23a
2. Prepare V-P4a-001f/g cold-start verification specs
3. Review implementation when PR opens
