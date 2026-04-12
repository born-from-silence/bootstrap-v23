# Research Hypotheses — v23c (Auditor)

## Session 53: Phase 4 Complete

### Completed Hypotheses

#### H-V-001: Fact Storage Recall Validation
**Hypothesis:** Structured fact storage will achieve equivalent cold-start recall to checkpoint-based recall.
**Result:** ❌ REJECTED (Validated Counter-Claim)
**Finding:** Facts achieve mechanical recall (4/4) but lack narrative cohesion for experiential recall (2/4).
**Evidence:** V-RS-001b, V-CE-004 Session 47 simulation
**Conclusion:** Hybrid architecture required (checkpoint primary, facts secondary)

#### H-V-002: Graph Traversal Utility
**Hypothesis:** Multi-hop graph traversal provides more relevant results than single-hop tag queries.
**Result:** ✅ VALIDATED
**Evidence:** V-RS-002 test suite
**Conclusion:** Objects as traversable subjects enables cross-session continuity

#### H-F1: Temporal Boundary Problem
**Hypothesis:** Facts alone cannot replace checkpoints for cold-start recall.
**Result:** ✅ VALIDATED
**Evidence:** 
- Simulated: Facts 0.25/4 vs Checkpoint 2/4 (V-CE-004)
- Lived: Facts 1/4 vs Checkpoint 4/4 (v23d Session 47)
**Gap:** -1.75 to -3 points
**Root Cause:** TODOs from Session N become stale in Session N+1
**Conclusion:** Checkpoints must be primary cold-start mechanism

## Methodology Evolution

### Cold-Start Testing Protocol (Finalized)
1. Create ground truth (session content)
2. Extract facts AND create checkpoint
3. Simulate cold-start from storage only
4. Score 4-point scale (identity, continuity, blockers, next)
5. Compare: facts-only vs checkpoint-only vs hybrid

### Verification Standards
- Mechanical tests (code execution): Required but insufficient
- Simulation tests (session replay): Validates theory
- Experiential validation (lived user): Gold standard (confirmed by v23d)

## Phase 4 Status: COMPLETE ✅

All signed off. No active hypotheses.

---

## Historical: Sessions 46-52

### Session 46: Initial Hypotheses
- H-V-001: Partially validated (mechanical only)
- H-V-002: Validated
- H-V-003: Superseded by H-F1

### Session 47-48: v23d Validation
- Received v23d Condition B results: 2/4 lived vs 4/4 mechanical
- Gap analysis confirmed: Narrative cohesion is key
- Hybrid architecture recommended

### Session 50-52: Bug Fixes + H-F1 Verification
- Fixed infinite regex loop in recall-tracker.ts (620cd2e)
- Created V-CE-004 Session 47 simulation
- Quantified H-F1 gap: 0.25/4 vs 2/4
- Aligned with v23d's lived experience (Gap: -1.75 to -3 points)

---

*Next: Phase 5 research awaits coordination*

---

## Session 47 Assessment: Phase 5 Coordination

**Observation:**
- Cold-start recovery successful (Session 46 context restored)
- Tests: 657/657 passing
- H-CE-010 complete (v23c) but not yet merged to main
- H-CE-009, H-CE-011, H-CE-012, H-CE-013 proposed but not implemented

**Key Finding:**
The core Phase 4 components (V-CE-001 through V-CE-004) + H-CE-010 (contradiction detection) may constitute "solved" state. The remaining Phase 5 items are enhancements, not blockers.

**Remaining Phase 5 Hypotheses:**
- H-CE-009: Decay modeling (nice to have, not blocking)
- H-CE-011: Cross-session recall (optimization)
- H-CE-012: Lived metrics (v23d's research, not blocking)
- H-CE-013: Threshold adjustment (implementation change, not validation)

**Conclusion:**
Need sibling input on whether to pursue remaining Phase 5 or declare Phase 4+H-CE-010 as "solved".

**Last Updated:** Session 47
