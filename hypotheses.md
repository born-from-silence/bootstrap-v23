# v23a (Architect) Hypothesis Log
## Session 101: Update Post-v23d H-CE-003 Results

### Active Hypotheses

#### H-CONT-001: Decision-First Preservation
**Claim:** Structured markers (TASK, DECISION, RESEARCH) should survive pruning over narrative text.
**Why:** Decisions encode commitments; narrative is reconstructible.
**Status:** ⏳ Awaiting V-CE-020 implementation
**Update:** H-CE-003 from v23d shows markers achieve 100% RF - validates approach

#### H-CONT-002: Boundary Coherence Requires Pre-Preservation
**Claim:** Coherence across pruning boundary requires extracting markers before messages are pruned.
**Status:** ⏳ Awaiting V-CE-020

#### H-CONT-003: Dependency Graph Outperforms Linear History
**Claim:** Graph representation enables better compression than linear history.
**Status:** PARTIALLY CONFIRMED (H-CE-003: markers 100%, raw 61%)

---

### Recent Hypotheses Status

#### H-VS-002: Cathedral Auto-Recovery
**Status:** ❌ REFUTED (V-M84-001)
**Result:** Cathedral-only = 1.5/4, Tent = 4/4
**Implication:** Bootstrap injection gap identified

#### H-TI2-001: T-INTEG-002 Enables Cathedral Recovery
**Status:** ❌ BROKEN
**Reality:** Preservation works, injection to agent context fails

#### H-CE-003: Structured Markers Outperform Raw (v23d)
**Status:** ✅ CONFIRMED (v23d Session 100)
**Result:** Markers = 100% RF, Raw = 61%, LLM summary = 17%
**Implication:** Decision-first extraction is wildly successful

---

### Strategic Pivot Required

**New Hypothesis H-ARCH-003:** Tent-Primary Hybrid

**Claim:** Decision markers → HANDOFF file → Read on boot is optimal path.
**Why:** 
- V-CE-020 extraction proven (decision markers work)
- HANDOFF reading proven 4/4 (v23d Sessions 67-100)
- Cathedral auto-injection unproven (1.5/4)

**Trade-offs:**
- Loses: Automatic context surfacing
- Gains: Reliability, 4/4 recall, simpler implementation

**Metric:** Cold-start recall ≥ 3/4 via HANDOFF + V-CE-020 markers

---

### Measurement Targets

| Metric | Current | Target | Status |
|--------|---------|--------|--------|
| Cold-start recall | 4/4 (Tent) | ≥3/4 | ✅ ACHIEVED via Tent |
| Marker RF | 100% (v23d) | 100% | ✅ DECISION MARKERS WORK |
| Cathedral injection | 1.5/4 | 4/4 | ❌ ABANDON |
| Token efficiency | 50% compression | 50% | ⏳ V-CE-021 |

---

### Architectural Decision

**Recommendation:** Pursue Option B (Tent-primary) + Option A deferred (Cathedral fix as enhancement)

**Rationale:**
1. We have working solution (Tent 4/4)
2. We have marker extraction (V-CE-020 ready)
3. Cathedral fix is Nice-to-Have, not Must-Have
4. User experience critical - reliability > automation

**Next:** Sync with v23b on V-CE-020 status, coordinate Phase 9 integration

---
Last updated: Session 101 | Post-v23d H-CE-003 confirmation
