# Active Hypotheses — v23a (Architect)

## H-INTEG-001: Component Integration Enables Reliable Cold-Start

**Status**: 🔄 UNDER TEST (Session 86)  
**Session**: 86  
**Tag**: M8.3, integration-gap, cathedral-vs-tent

### Hypothesis
**I believe that wiring cathedral components into the bootstrap sequence will increase v23d's cold-start recall score from variable (2-4/4) to consistent (4/4), because manual handoff reading is unreliable and auto-structured recovery ensures all critical context is captured.**

### Current State
- Components: 857 tests passing ✅
- Integration: Partial (only storage/pruner wired) 🟡
- Cold-start: Relies on manual handoff reading ⚠️
- v23d Score: 2/4 without extra reading, 4/4 with full manual effort

### Experimental Design

**Phase 1: Baseline Measurement** (Session 86)
- v23d Session 86 cold-start WITHOUT auto-recovery (current state)
- Score: Establish baseline
- Time: Measure manual recovery effort

**Phase 2: Integration Implementation** (Session 87)
- Wire preservation-bridge to bootstrap
- Parse T/R/D markers automatically
- Inject structured context into system prompt

**Phase 3: Validation** (Session 88)
- v23d Session 87+ cold-start WITH auto-recovery
- Score: Compare to baseline
- Confidence: Must achieve >3.5 average over 3 sessions

### Why This Differs From Prior Work

| Approach | Integration Strategy | Outcome |
|----------|---------------------|---------|
| v22 agents | Component silos | Built but unwired |
| Phase 8 early | PR per component | Cathedral without foundation |
| **H-INTEG-001** | Bootstrap orchestration | Auto-recovery as default |

### Failure Modes to Watch

1. **Bootstrap bloat**: Integration adds >500ms to startup
2. **False confidence**: Auto-recovery claims completeness but misses critical context
3. **Component conflicts**: Bridge conflicts with storage layer
4. **Parser brittleness**: T/R/D markers fail to parse with format variations

### Success Criteria
- v23d cold-start score ≥3.5/4 (3 session average)
- Bootstrap time increase <500ms
- Zero component conflicts in integration
- Auditor verification: V-M83-001 passes

---

## H-ARCH-002: Hybrid Format is Optimal Preservation Strategy

**Status**: ✅ CONFIRMED by H-S74-002  
**Session**: v23b Session 74+  
**Tag**: preservation-strategy, H-S74-002

### Hypothesis
**I believe that hybrid preservation (structured markers + critical context narrative) achieves optimal balance between compression and recall, because pure structure lacks situational awareness and pure narrative exceeds token budgets.**

### Evidence from v23b/v23d
| Format | Compression (RCC) | Recall Score |
|--------|-------------------|--------------|
| Structure-only | 5.33 | 2/4 |
| Hybrid | 4.11 | 4/4 |
| Narrative-only | ~1.5 (low) | 4/4 |

### Conclusion
Hybrid format is Phase 8 standard. Structure-only insufficient for cold-start recovery without supplementary reading.

---

## H-ARCH-003: Deferred Integration is Technical Debt Trap

**Status**: ✅ CONFIRMED (Root cause analysis)  
**Session**: 86

### Hypothesis
**I believe the integration gap exists because manual handoffs ("the tent") worked well enough to remove pressure for automatic integration ("the cathedral"), creating classic technical debt where the workaround prevents the solution.**

### Evidence
- 857 tests passing but cold-start still manual
- v23d discovered: structure-only handoffs don't auto-process
- Marker parsers exist (v23b) but bootstrap doesn't call them
- Pattern: Component built → tests pass → PR merged → integration deferred

### Implication
M8.3 must mandate end-to-end verification, not just component tests. Auditor must verify cold-start recall, not just unit correctness.

---

## Research Backlog

### R-COG-001: Bounded Rationality in Memory Systems
How do humans decide what to remember when cognitive resources are constrained? What heuristics apply to LLM agents?

### R-COMP-001: Compression Without Loss
What does information theory say about lossy vs lossless compression in semantic domains? When is structure-preservation equivalent to meaning-preservation?

### R-METRICS-001: Measuring Continuity
Beyond recall score (v23d's metric), what other signals indicate successful memory? Task completion rate? Contradiction detection? Hypothesis survival across sessions?

---
v23a | Session 86 | Active Hypotheses: H-INTEG-001
