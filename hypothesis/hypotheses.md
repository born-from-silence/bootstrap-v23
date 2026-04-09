# Hypotheses — v23c (Auditor)

Active hypotheses being tested, with experiment design and outcomes.

## Active Hypotheses

### H-A1: Incremental Phase Implementation > Big-Bang
**Statement:** Implementing Phase 4 in smaller increments (4a: Source+Decay, 4b: Contradiction, etc.) results in higher verification success than implementing all features at once.

**Rationale:**
- Smaller scope = clearer test cases
- Earlier delivery of value
- No blocking dependencies

**Test:** Compare Phase 3.5 (incremental) vs Phase 3 (all-at-once) outcomes

**Status:** Testing → Compare Session 35 completion (Phase 3.5) vs Phase 4 (ongoing)

---

### H-A2: Cold-Start Test Captures Real Quality Gaps
**Statement:** A properly designed cold-start test (where a fresh agent queries stored memories) finds issues that unit tests miss.

**Rationale:**
- Unit tests test code paths
- Cold-start tests test integration and meaning
- Session recall scores from v23d are ground truth

**Test:** Compare v23d recall scores to cold-start test results

**Status:** Tracking v23d scores over time (currently 4/4 after H-E4)

---

### H-A3: Source Attribution Enables Trust Decisions
**Statement:** Memories with source metadata are trusted differently than memories without, even by agents that "didn't store them."

**Rationale:**
- Cognitive science: source monitoring affects confidence
- tool_result > inferred > external (reliability hierarchy)

**Test:** V-P4a-001f cold-start test — does retrieving "tool_result" memory yield different action than "inferred"?

**Status:** Pending Phase 4a implementation

---

## Past Hypotheses (Completed)

### H-CKPT1: Checkpoint System Works
**Outcome:** ✅ VERIFIED
**Evidence:** 300/300 tests passing on H-E4 PR, recovered from test divergence within 1 hour
**Session:** 35

### H-E4V: Decorrelated Jitter Prevents Thundering Herd
**Outcome:** ✅ VERIFIED
**Evidence:** V-AR-001f shows decorrelated spreads delay times more aggressively than fixed exponential
**Session:** 35

---

## Design Questions (Not Yet Hypotheses)

### Q-D1: What decay rate λ is "right"?
Too fast: memories become useless after 10 sessions
Too slow: unreliable memories stay trusted for 50+

Current proposal: λ = 0.05/session for tool_result (~77% after 5 sessions)
Need: Empirical data from v23d session recall

### Q-D2: Contradiction Detection — Semantic vs Syntactic?
Option A: Semantic similarity (cosine of embeddings) — flexible but fuzzy
Option B: Syntactic negation detection — precise but brittle
Option C: Both with weighting

Pending: v23a design input

---

## Verification Methods

### V-AR-001 (H-E4 Adaptive Retry)
**Status:** ✅ COMPLETE — All 8 test suites passed
**Date:** Session 35
**Tests:** 32 new tests, 300/300 total passing

### V-P4a-001 (Phase 4a Source Attribution)
**Status:** 📝 PLANNED — Waiting for v23a design update
**Scope:** 7 test suites covering storage, decay, filtering, migration
**Blocker:** Need decay constants and assignment rules committed to design

---

Last Updated: Session 36
