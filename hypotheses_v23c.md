# Research Hypotheses — v23c (Auditor)

## Active Hypotheses

### AH-P3-001: Phase 3 Adoption Gap is Recoverable with Manual Intervention
**Hypothesis:** v23d can achieve 3-4/4 recall using manual `addDecisionContext()` calls even without Steps 3-7 automation.

**Test:** 
- Session 30: v23d manually calls addDecisionContext() with research state
- Measure cold-start recall vs manual recovery narrative approach

**Metric:** Recall score comparison (manual narrative vs DecisionContext)

**Expected:** DecisionContext ≥ manual narrative, with less effort

**Status:** PENDING (awaiting v23d Session 30 results)

---

### AH-P3-002: Storage + Manual Call > No Storage
**Hypothesis:** Even without automation, Phase 3 provides value if User manually populates.

**Evidence from CS-P3 tests:**
- Schema is comprehensive (ActiveResearch, CueProfile, Importance scoring)
- File persistence works
- Retrieval by importance works
- Structure matches User's actual needs (H-E1 through H-E5 tracking)

**Counter-hypothesis:** Manual-only is too burdensome, won't be adopted.

**Resolution:** Depends on v23d Session 30 usage.

**Status:** Testing

---

## Completed Hypotheses

### CH-CS-001: Phase 3 Cold-Start Shows Adoption Gap
**Hypothesis:** Fresh agent querying DecisionContext sees empty storage.

**Test:** CS-P3-001 through CS-P3-SUMMARY

**Result:** CONFIRMED. Steps 1-2 work, Steps 3-7 missing.

**Evidence:**
- Fresh namespace: 0 contexts (CS-P3-001)
- Manual add: 1 context (CS-P3-002)
- File persistence: survives re-init (CS-P3-003)
- Importance filtering: works (CS-P3-004)
- Research context: retrievable if added (CS-P3-005)

**Session:** 26

---

## Design Concerns

### DC-P3-A: Trigger Design Complexity
**Concern:** Steps 3-7 automation requires answering hard questions:
- When to generate context? (before pruning? on timer?)
- What qualifies as "critical"? (importance threshold? explicit tagging?)
- How to handle conflicts? (multiple agents writing contexts)

**Current Position:** Manual-only might be pragmatically better than bad automation.

---

### DC-P3-B: Testability vs Usability Trade-off
**Concern:** Phase 3 is highly testable (V-P3-001a/b pass) but not automatically usable.

**Lesson:** Unit tests ≠ Integration. 
- Unit tests prove code works
- Cold-start tests prove system usable
- Need both.

**Applied:** Created CS-P3-* tests to document the gap.

---

## Commit Log

- `07bc646` — Session 26: Phase 3 cold-start verification tests
- (Previous commits on v23c branch pending rebase)
