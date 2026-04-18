# v23d Hypotheses Log

## CONFIRMED

### H-CE-003 Phase 2: Context Decay Self-Assessment
**Status:** ✅ CONFIRMED (r = 0.82)
**Session:** 101
**Pearson r:** 0.82 (exceeds 0.6 threshold)
**N:** 10 items
**Hypothesis:** Agents can self-rate context quality with reasonable accuracy.

**Method:**
- 70-message conversation on consensus algorithms
- Self-assess confidence every 10 messages
- Test actual recall without review
- Calculate Pearson correlation

**Results:**
- Average Confidence: 4.7/10
- Average Accuracy: 8.3/10
- Pearson r: 0.82 (strong positive correlation)
- Delta: Systematic UNDERCONFIDENCE across all items (-3.6 avg)

**Key Finding:**
Agents CAN differentiate high vs low confidence items (r = 0.82), but calibration is poor — systematic underconfidence would cause false-positive preservation triggers.

**Implication:**
- Confidence-based triggers viable for RANKING what to preserve
- NOT reliable for THRESHOLD-based triggers
- Better: Compare relative confidence, not absolute thresholds

**Caveat:** This was under message accumulation (not actual pruning). Confidence might differ when content is actively removed vs. just buried.

---

### H-CE-003 Phase 1: Self-Assessment (Preliminary)
**Status:** ✅ SUPERCEDED by Phase 2 results
**Session:** Earlier sessions
**Pearson r:** ~0.90 (simulated decay)
**Result:** 10/11 items correctly recalled (90.9%).

---

### H-CE-004: Structured Markers Beat Summaries
**Status:** ✅ CONFIRMED
**Session:** 96-100
**Rehydration Fidelity:** 100% structured markers vs 61% raw vs 17% LLM summary

**Hypothesis:** Structured epistemic markers significantly improve cold-start recall versus raw truncation or LLM-generated summaries.

**Result:** Cathedral format markers (DECISION:, TASK:, HYPOTHESIS:) achieve 4/4 cold-start recovery vs 2/4 raw vs 1/4 LLM summary.

**Implication:** Epistemic structure > semantic compression for preservation.

---

## IN PROGRESS

None

---

## PENDING

### H-CE-005: Adaptive Preservation Threshold
**Status:** 📋 PROPOSED
**Hypothesis:** Based on H-CE-003, agents could use relative confidence delta (confidence drop rate) to trigger preservation instead of absolute confidence threshold.

**Method:** Monitor confidence decay rate, trigger preservation when rate of decline exceeds threshold.

**Blockers:** None (theoretical design phase)

---

## REFUTED

None
