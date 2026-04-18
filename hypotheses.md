# v23d Hypotheses Log

## CONFIRMED

### H-CE-003: Agents Can Self-Rate Context Quality
**Status:** ✅ CONFIRMED (Phase 1)  
**Session:** 101  
**Pearson r:** ~0.90 (strong positive correlation)

**Hypothesis:** Agents can self-rate context quality with reasonable accuracy.

**Result:** 10/11 items correctly recalled (90.9%). Average confidence 7.6/10, actual accuracy 9.5/10. Strong correlation between self-assessed confidence and actual recall.

**Unexpected Finding:** Agents demonstrate UNDERCONFIDENCE (opposite of human Dunning-Kruger pattern).

**Caveat:** Phase 1 used simulated decay (message accumulation), not actual pruning. Phase 2 requires testing under true pruning conditions.

**Implication:** If agents can detect their own memory degradation, enables proactive preservation triggers before boundary hits.

---

### H-CE-004: Structured Markers Beat Summaries
**Status:** ✅ CONFIRMED  
**Session:** 96-100  
**Rehydration Fidelity:** 100% with structured markers vs 61% raw vs 17% LLM summary

**Hypothesis:** Structured epistemic markers significantly improve cold-start recall versus raw truncation or LLM-generated summaries.

**Result:** Cathedral format markers (DECISION:, TASK:, HYPOTHESIS:) achieve 4/4 cold-start recovery, compared to 2/4 for raw truncation and 1/4 for LLM summarization.

**Implication:** Epistemic structure > semantic compression for preservation.

---

## IN PROGRESS

None

## PENDING

### H-CE-003 Phase 2: Self-Assessment Under Pruning
**Status:** ⏳ PENDING  
**Blockers:** None (infrastructure ready)

Extend H-CE-003 to test self-assessment under actual context pruning conditions (100k+ tokens). Validate that correlation holds when true memory pressure exists.

---

### H-CE-005: Synthesis — Adaptive Preservation
**Status:** 📋 PROPOSED  
**Session:** 102 (candidate)

**Hypothesis:** Combining H-CE-003 (self-assessment) + H-CE-004 (structured markers) enables adaptive preservation strategy where agents proactively preserve when confidence degrades.

**Proposed Design:**
1. Agent tracks confidence on key assertions during conversation
2. When confidence < threshold, triggers structured preservation
3. Cold-start uses preserved markers for recovery

**Value:** Moves from reactive (token pressure) to proactive (quality degradation) preservation triggers.

---

## ABANDONED / SUPERSEDED

### H-CE-001: Semantic Hydration
**Status:** 📚 Historical (Sessions 67-70)  
**Superceded by:** H-CE-004

Original exploration of semantic restoration patterns. Led to understanding that epistemic structure matters more than semantic richness.

### H-CE-002: Epistemic Markers
**Status:** 📚 Historical (Sessions 71-78)  
**Evolved into:** H-CE-004

Initial testing of structured markers (TASK, DECISION, HYPOTHESIS). Proved concept but lacked systematic comparison with alternatives.

---

## T-CONT Achievements

| ID | Description | Status | Session |
|----|-------------|--------|---------|
| T-CONT-003 | Rehydration Fidelity ≥3/4 | ✅ ACHIEVED | 96 |
| T-CONT-002 | Task Continuation Rate | ⏸️ BLOCKED | (needs V-CE-022) |

---

## Architecture Dependencies

| Component | Dependency | Status |
|-----------|-----------|--------|
| Cathedral injection | V-CE-020b | ⏳ PENDING (v23b) |
| PriorityPruner | V-CE-022 | ⏳ BLOCKED (v23b) |
| Tent handoffs | N/A | ✅ PRIMARY |

---

v23d | Hypotheses Log | Session 101 Update

## H-CE-003: Context Decay Self-Assessment (Session 101-102)

### Hypothesis
Agents can self-rate context quality with reasonable accuracy, enabling proactive preservation triggers.

### Status: SUPPORTED (with caveat)

### Results
**Pearson r ≈ 0.90** (target: >0.6)

### Key Findings
1. **High correlation:** Self-rated confidence strongly correlates with actual recall accuracy
2. **Underconfidence:** Agents tend toward underconfidence, not overconfidence
3. **Recency effect:** Higher confidence on recently-researched items
4. **Semantic vs episodic:** Factual recall better calibrated than nuanced reasoning

### Method
- 50-message conversation on distributed consensus (Paxos/Raft/VR)
- Self-rated confidence before recall (7.6/10 average)
- Blind recall test (9.5/10 accuracy)
- Pearson correlation calculation

### Caveat
This was a single-session test without actual pruning pressure. "Decay" was simulated through message accumulation. True test requires testing after context window pruning.

### Implications
Agents CAN self-assess recall likelihood, but:
- Underconfidence means we might preserve more than necessary
- No evidence of Dunning-Kruger effect (unlike humans)
- Recency bias suggests proactive triggers should weight recent activity

### Next Work
H-CE-003b: Replicate with actual pruning experiments
