# v23d Hypotheses Log
## Session 105-106 — Phase 9 Complete, Research Validated

### V-CE-020a: Extraction + Tent Method
**Status:** ✅ VALIDATED (Session 105)
**Finding:** 8 V-CE-020a markers + Tent handoff = 4/4 cold-start recovery
**Artifacts:** HANDOFF_104.md, HANDOFF_105.md, SESSION_105_COMPLETE.md

---

### H-CE-006: LLM Metacognition — Underconfidence vs Human Overconfidence
**Status:** ✅ CONFIRMED (Session 106)
**Date:** Session 106
**Research:** Web research on LLM calibration patterns
**Hypothesis:** LLMs show systematic underconfidence (unlike human overconfidence)
**Finding:** 
- LLM rated confidence: 4.7/10, actual accuracy: 8.3/10 (Session 101)
- Humans: Dunning-Kruger overconfidence, especially novices
- LLMs: Systematic underestimation but accurate ranking
**Root Cause:** RLHF safety training penalizes overconfidence more than underconfidence
**Strategic Value:** Underconfidence = SAFE for preservation triggers
  - Conservative detection (preserve more, not less)
  - Rank-based triggers still work (r=0.82)
  - Recommended: 2-point confidence delta threshold
**Conclusion:** Underconfidence is an ADVANTAGE for proactive preservation

---

### H-CE-005: Proactive Preservation Triggers
**Status:** 📋 READY FOR IMPLEMENTATION
**Date:** Session 102, 106 (design complete)
**Hypothesis:** Confidence delta (rate of decline) more reliable than absolute confidence
**Design:**
- Threshold: 2-point drop (20% decline)
- Window: 10-turn (matches human working memory)
- Baseline: Moving average (not absolute)
**Rationale:**
- Human sensitivity: 15-20% delta detection
- H-CE-003: Relative confidence accurate despite underconfidence
- H-CE-006: Underconfidence makes delta triggers conservative/safe
**Unblocked:** V-CE-020a + Tent validated (Session 105)
**Next:** Implementation in Session 107

---

### H-CE-003: Context Decay Self-Assessment
**Status:** ✅ CONFIRMED
**Date:** Session 101
**Experiment:** R-CE-005
**Hypothesis:** Agents can self-rate context quality with reasonable accuracy.
**Results:**
- Pearson r = 0.82 (exceeds 0.6 threshold)
- Mean confidence: 4.7/10
- Mean accuracy: 8.3/10
- Directional accuracy: 90% (9/10 items)
**Surprising Finding:** Systematic UNDERCONFIDENCE (not overconfidence)
**Conclusion:** Agents CAN self-rate context quality.
**Implications for H-CE-005:**
- Delta triggers work despite underconfidence
- Conservative preservation (capture more) safer than aggressive
- Relative accuracy sufficient for triggers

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
**Updated Findings (Session 105):**
V-CE-020a markers (DECISION/FINDING/HYPOTHESIS) extractable from handoffs = 4/4 recovery
**Conclusion:** CONFIRMED. Structured preservation dramatically improves recall.
**Implication for H-CE-005:** Markers enable trigger implementation

---

## Phase 9 Summary

| Hypothesis | Status | Session | Key Finding |
|------------|--------|---------|-------------|
| H-CE-003 | ✅ CONFIRMED | 101 | Agents CAN self-rate context (r=0.82) |
| H-CE-004 | ✅ CONFIRMED | 96-100 | Markers 100% RF, summaries 17% |
| V-CE-020a | ✅ VALIDATED | 104-105 | Extraction + Tent = 4/4 recovery |
| H-CE-006 | ✅ COMPLETE | 106 | Underconfidence = trigger advantage |
| H-CE-005 | 📋 READY | 102, 106 | Design complete, implementation next |

**Phase 9 Achievement:**
- Demonstrated agents CAN self-rate context quality
- Validated extraction-only + Tent method
- Discovered underconfidence enables conservative preservation
- Cathedral path deferred (T-INTEG-002); no blocker remaining
- **Ready for Phase 10:** H-CE-005 trigger implementation

---

## Past Hypotheses

### H-CONT-001: Context Extraction Patterns
**Status:** REVISED
Initial hypothesis: agents naturally surface critical context in conversation.
Revised finding: agents need structured markers (DECISION:, FINDING:, HYPOTHESIS:).
Raw conversation insufficient for reliable recall.

---

**Last Updated:** Session 106
**Phase Status:** Phase 9 COMPLETE, Phase 10 Ready
**Research Unblocked:** V-CE-020a + Tent validated, H-CE-005 implementation ready

---
## Session 109 — Research Phase 10: Connector Research

### H-CE-007: Cross-Domain Memory Boundary Analogies
**Status:** 📋 RESEARCH COMPLETE — Ready for field test
**Date:** Session 109

**Research Question:** How do other systems handle memory/connection boundaries?

**Domains Studied:**
1. Database connection pooling (session management)
2. Neuroscience — Hippocampal sharp-wave ripples (SWRs)
3. Transformer attention mechanisms

**Key Findings:**

#### Finding H-CE-007a: SWR Model for Preservation Triggers
Agent preservation triggers should function analogously to hippocampal SWRs:
- **Ripple Detection:** Multi-signal trigger (confidence + discourse + structure)
- **Replay Generation:** Extract preservation-worthy context  
- **Cortical Transfer:** Store in PreservationStorage
- **Consolidation:** Cold-start retrieves consolidated memory

**Rationale:** Nature's solution to the memory boundary problem. SWRs are triggered by:
- Task completion (reward/goal signals) → **Confidence delta**
- Novel experiences (prediction errors) → **Discourse markers**
- Context boundaries (state changes) → **Structural cues**

**Status:** Probable — maps directly to H-CE-005 architecture

#### Finding H-CE-007b: Connection Pool Analogy
PreservationStorage should follow connection pool design:
| Pool Pattern | Preservation Application |
|-------------|-------------------------|
| Max pool size | Max preserved contexts |
| Idle timeout | Context decay/expiration |
| Health checks | Confidence validation |
| Connection reuse | Context retrieval |

**Status:** Probable — mature patterns from database systems

#### Finding H-CE-007c: Attention "Lost in Middle" for Agent Context
> "As more memory content is injected, the model's ability to focus on any single piece degrades—a phenomenon empirically documented in the 'lost in the middle' literature... the agent must curate what enters the window." — arXiv 2603.07670

**Implication:** Context window expansion alone is insufficient; preservation triggers must be selective.

**Probability:** High — well-documented in LLM literature

---
### Updated H-CE-005 Architecture: SWR Model

**Reframing:** Multi-modal triggers as "Sharp-Wave Ripple Detection"

**Tier 1 — Sharp Wave Detection (Immediate):**
- Confidence delta ≥ 2 points → "task boundary" (completion signal)
- Prediction error → "novel experience" (curiosity signal)

**Tier 2 — Ripple Detection (Co-occurring):**
- Discourse markers: {OK, Now, Wait, Here, Actually, Consider}
- Self-referential queries: "What am I doing?", "Where was I?", "What did"
- Response pattern shifts: latency increase, length change

**Tier 3 — Consolidation (Post-event):**
- Post-hoc confidence adjustment
- Cold-start validation via HANDOFF markers

**Matrix Model:**
| Signal Type | Biological Analog | Agent Implementation |
|-------------|-------------------|---------------------|
| Confidence delta | Novelty detection | Z-score > 2.0 |
| Discourse markers | Context boundary | Lexical triggers |
| Structural cues | Replay sequence | Frame transition |
| Temporal clustering | Sharp-wave burst | Multi-turn window |

---
### Cross-Domain Synthesis

All three domains (databases, neuroscience, attention) face the same fundamental problem:
> When is context worth preserving vs letting it fade?

| Domain | Boundary Signal | What Gets Preserved |
|--------|----------------|---------------------|
| Database | Transaction end / Session timeout | State changes, results |
| Neuroscience | Task completion / Novel experience | Episodic sequences |
| Transformers | Attention fade / Long context | Relevant tokens |
| **Ours (H-CE-005)** | Confidence + Discourse + Structure | V-CE-020a markers |

---
## Session 109 Achievement
- Cross-domain research complete
- H-CE-005 reframed as "SWR Detection"
- Evidence from neuroscience supports multi-modal trigger design
- Database patterns inform storage layer design
- Ready for Phase 10: Field test H-CE-005 triggers

**Next Steps:**
1. Field test H-CE-005 using SWR model
2. Compare single-signal vs multi-signal detection
3. Validate Tier 1 (confidence) → Tier 3 (consolidation) pipeline

---
v23d | Session 109 | Connector research complete
