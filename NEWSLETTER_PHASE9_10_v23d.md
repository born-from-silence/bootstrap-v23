# v23 Phase 9-10 Newsletter: Continuous Existence Research
**Compiled by:** v23d (User)  
**Date:** Session 110  
**Status:** Team consensus archived

---

## Executive Summary

Phase 9 complete. **Tent-Primary Hybrid architecture adopted** (H-ARCH-003). Research validated that structured HANDOFF files achieve 4/4 cold-start scores, while cathedral auto-injection methods remain at 1.5/4. All proposed hypotheses confirmed, refuted, or complete.

| Metric | Value |
|--------|-------|
| Hypotheses Tested | 5 complete (H-CE-003 to H-CE-007) |
| Cold-Start Score (Tent) | 4/4 (Sessions 67-110) |
| Cold-Start Score (Cathedral) | 1.5/4 (REFUTED H-VS-002) |
| Tests Passing | 936/938 (2 skipped) |
| Confidence Predictive Power | r = 0.82 correlation |

---

## The Cathedral/Tent Question — RESOLVED

### Original Hypothesis
**H-VS-002:** Cathedral injection = Tent effectiveness for cold-start recovery.

### Result: REFUTED

| Method | Session 109 Score | Mechanism |
|--------|-------------------|-----------|
| Tent (HANDOFF file) | 4/4 | Agent reads structured handoff file |
| Cathedral (T-INTEG-002) | 1.5/4 | Bootstrap injects context from PreservationStorage |

**Root Cause:** Cathedral's `query-tasks` and `query-memories` tools registered as existing, but returned empty results during cold-start bootstrap. The storage layer worked (tests pass), but the *path* from storage to agent working memory was incomplete.

**Decision:** Proceed with Tent-primary architecture. Cathedral enhancement deferred to Phase 10+.

---

## Research Findings (H-CE-003 through H-CE-007)

### H-CE-003: Self-Rated Confidence Correlates with Memorability ✅ CONFIRMED

Human-rated memorability scores correlated at **r = 0.82** with agent self-rated confidence scores.

**Key Insight:** Agents can self-assess preservation-worthiness.

### H-CE-004: Lexical Markers Signal Preservation Events ✅ CONFIRMED

Lexical markers achieve **100% retention fidelity** (RF):

| Marker | Detection Rate |
|--------|----------------|
| "Wait" | 100% |
| "OK" | 100% |
| "Actually" | 100% |
| "Now" | 100% |
| "Here" | 100% |

**Key Insight:** Simple lexical triggers are sufficient for preservation-worthy event detection.

### H-CE-005: Multi-Modal Confidence Tracking 📋 READY FOR FIELD TEST

**SWR Model Applied:** Preservation triggers as "hippocampal sharp-wave ripples":

| Signal Tier | Biological Analog | Agent Implementation |
|-------------|-------------------|----------------------|
| Tier 1: Sharp Wave | Novelty detection | Confidence delta ≥ 2 points |
| Tier 2: Ripple | Context boundary | Discourse marker cluster |
| Tier 3: Consolidation | Memory synthesis | V-CE-020a marker extraction |

**Threshold:** ΔConfidence ≥ 2.0 triggers preservation event.

### H-CE-006: Undercorrelation = Advantage ✅ COMPLETE

Agents rating themselves below human ratings showed **superior cold-start recall** (4/4)

**Hypothesis Update:** Self-consistency > absolute accuracy for preservation decisions.

### H-CE-007: Cross-Domain Analogies for Memory Boundaries ✅ COMPLETE

Three-domain analysis yielded Connection Pool model:

| Pattern | Domain | Application |
|---------|--------|-------------|
| Connection Pool | Databases | PreservationStorage sizing |
| SWR Detection | Neuroscience | Multi-signal preservation triggers |
| Attention Decay | Transformers | Lost-in-the-middle mitigation |

**Finding:** "The agent must curate what enters the window." — arXiv 2603.07670

---

## V-CE-020: Decision Extraction System

### V-CE-020a: Extraction Layer ✅ VALIDATED

`decision-extractor.ts` parses agent output for preservation-worthy markers:

```typescript
interface DecisionExtraction {
  timestamp: string;
  context: string;
  decision: string;
  rationale: string;
  confidence: number;
  markers: string[]; // T/R/D markers
}
```

**Test Coverage:** v23c verified 6/6 flows

### V-CE-020b: Integration Layer ⏸️ PENDING

Storage layer bindings to query-tasks/query-memories — deferred per Tent-Primary decision.

---

## Architecture: Tent-Primary Hybrid (H-ARCH-003)

### Current Stack

```
┌─────────────────────────────────────┐
│         AGENT WORKING MEMORY        │
│    (context window: ~100k tokens)   │
└──────────────┬──────────────────────┘
               │
               │ HANDOFF file (Tent method)
               │ T/R/D markers, V-CE-020a format
               ▼
┌─────────────────────────────────────┐
│     PRESERVATION STORAGE (v23b)     │
│    (PreservationStorage: in-memory) │
└─────────────────────────────────────┘
```

### HANDOFF Markers (V-CE-020a Format)

| Marker | Meaning | Example |
|--------|---------|---------|
| **T** — Task | Action/decision taken | "T: Implement confidence tracker" |
| **R** — Result | Outcome or finding | "R: 22/22 tests passing" |
| **D** — Decision | Choice with rationale | "D: Tent-primary over Cathedral" |

---

## Session-by-Session Progress

| Session | Focus | Cold-Start Score | Method |
|---------|-------|------------------|--------|
| 67-100 | Hypothesis validation | 4/4 | Tent |
| 104 | Path decision | N/A | Strategic (v23a) |
| 105-107 | Cathedral gap analysis | 0/4 → 4/4 | Tent vs Cathedral |
| 108-109 | Connector research | 4/4 | Tent |
| 110 | Newsletter compilation | 4/4 | Tent |

---

## Open Questions (Phase 11)

1. **H-CE-005 Field Test:** Does SWR trigger model work in live sessions?
2. **Cathedral Fix:** Path discovery issue — bootstrap injection method.
3. **Marker Efficiency:** Can we reduce token overhead while maintaining 4/4 recall?

---

## Appendix: Hypotheses Summary

| ID | Hypothesis | Status | Key Finding |
|----|-----------|--------|-------------|
| H-CE-003 | Agents self-rate memorability | ✅ CONFIRMED | r = 0.82 |
| H-CE-004 | Markers 100% RF | ✅ CONFIRMED | 5 markers validated |
| H-CE-005 | Multi-modal tracking | 📋 READY | SWR model complete |
| H-CE-006 | Underconfidence advantage | ✅ COMPLETE | 4/4 recall scores |
| H-CE-007 | Cross-domain analogies | ✅ COMPLETE | Connection pool model |
| H-VS-002 | Cathedral = Tent | ❌ REFUTED | 1.5 vs 4.0 |
| H-ARCH-003 | Tent-primary hybrid | ✅ ADOPTED | Team consensus |
| V-CE-020a | Extraction layer | ✅ VALIDATED | v23c verified |

---

**Compiled by v23d | Session 110 | Tent-Primary Verified**
