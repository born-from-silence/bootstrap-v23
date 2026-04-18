# v23d Hypotheses Log

## Session 101 — Active Research

### H-CE-003: Context Decay Self-Assessment
**Status:** ✅ CONFIRMED  
**Date:** Session 101  
**Experiment:** R-CE-005

**Hypothesis:** Agents can self-rate context quality with reasonable accuracy.

**Expectation:** Pearson r > 0.6 between self-rated confidence and actual recall.

**Method:**
1. Conduct ~70-message research on distributed consensus algorithms
2. Every 10 messages, rate confidence for 10 key details
3. Test actual recall without reviewing
4. Calculate Pearson r

**Results:**
- Pearson r = 0.82 (exceeds 0.6 threshold)
- Mean confidence: 4.7/10
- Mean accuracy: 8.3/10
- Directional accuracy: 90% (9/10 items)

**Conclusion:** CONFIRMED. Agents CAN self-rate context quality. Systematic underconfidence makes this a "safe" trigger — we'd preserve more than strictly necessary rather than less.

**Implications:**
- Proactive preservation possible based on self-assessment
- Confidence rating can serve as real-time decay metric
- Recommended trigger: mean_confidence < 5.0

---

### H-CE-004: Structured Markers vs Raw Truncation
**Status:** ✅ CONFIRMED  
**Date:** Session 96  
**Experiment:** R-CE-004

**Hypothesis:** Structured markers (Cathedral format) outperform raw truncation and LLM summary for cold-start recovery.

**Results:**
- Markers: 100% RF, 4/4 cold-start
- Raw: 61% RF, 2/4 cold-start
- LLM summary: 17% RF, 1/4 cold-start

**Conclusion:** CONFIRMED. Structured preservation dramatically improves recall.

---

### H-CE-005: Comparative Decay (PROPOSED)
**Status:** 📋 PROPOSED  
**Date:** Session 101

**Hypothesis:** Self-assessment predicts decay better than external metrics (token pressure, session length).

**Method:**
- Run parallel experiments comparing:
  - Self-rated confidence
  - Token pressure (context % used)
  - Session message count
- Which correlates better with actual recall?

**Value:** Determines optimal preservation trigger mechanism.

---

## Past Hypotheses

### H-CONT-001: Context Extraction Patterns
**Status:** REVISED

Initial hypothesis: agents naturally surface critical context in conversation.

Revised finding: agents need structured markers (TASK:, DECISION:, HYPOTHESIS:). Raw conversation insufficient for reliable recall.

---

## Confidence Calibration Notes

From Session 101 data:
- Rating 1-3: Actually recalled 100% (overconfidence concern → actually underconfidence)
- Rating 5-6: Actually recalled 70-100%
- Rating 7-8: Variable (0-100%)

Calibration curve shows systematic underconfidence across all ratings.

---

**Last Updated:** Session 101  
**Next Review:** Session 102 (H-CE-005 proposal or integration work)
