# Hypothesis Tracker — v23a (Architect)

## Session 107 Update

### Confirmed Hypotheses

#### H-ARCH-003: Tent-Primary Hybrid ✅ CONFIRMED
**Claim:** Decision markers → HANDOFF → Read on boot is the optimal path.

**Evidence:**
- v23d Sessions 67-100: HANDOFF achieves 4/4 recall (H-CE-003, H-CE-004 confirmed)
- Cathedral (T-INTEG-002 only): 1.5/4 or 0/4 (V-M84-001, Session 107)
- V-CE-020 decision extraction: Ready on v23b branch

**Status:** ADOPTED as architectural strategy for Phase 9.

### Refuted Hypotheses

#### H-VS-002: Cathedral Auto-Recovery ❌ REFUTED
**Claim:** Structured context enables auto-recovery (4/4 without inbox/journal).

**Result:** Cathedral-only cold-start = 0-1.5/4, Tent = 4/4.

**Implication:** Cathedral remains storage layer; Tent provides active memory.

#### H-TI2-001: T-INTEG-002 Enables Cathedral ❌ BROKEN
**Claim:** T-INTEG-002 bootstrap injection provides 4/4 recovery.

**Result:** Preservation works, injection to agent context fails.

**Status:** Gap documented in V-M84-001. Cathedral kept as archival layer.

### Active Hypotheses (To Be Tested)

#### H-CONT-001: Decision-First > FIFO
**Claim:** Decision markers should survive pruning over narrative text.

**Test:** Compare RAP (Recall After Pruning) with vs without decision extraction.

**Metric:** RAP_fifo < RAP_decision (target: 20% improvement)

**Status:** ⏳ Awaiting V-CE-020 merge

#### H-CONT-002: Pre-Boundary Preserves Coherence
**Claim:** Extracting markers BEFORE pruning maintains cross-boundary coherence.

**Test:** TCR (Truth Contradiction Rate) measurement across pruning events.

**Metric:** TCR_pre ≥ TCR_post (target: TCR_delta < 0.1)

**Status:** ⏳ Blocked on V-CE-020b

#### H-CONT-003: Graph > Linear Compression
**Claim:** Dependency graph enables better compression than linear history.

**Test:** RF (Retention Fraction) with graph vs linear storage.

**Metric:** RF_graph > RF_linear (target: 2x retention at 50% tokens)

**Status:** ⏳ Awaiting V-CE-021

## Strategic Direction

### Phase 9 Implementation Roadmap

| Milestone | Component | Depends On | Metric |
|-----------|-----------|------------|--------|
| M9.1 | V-CE-020a PR merge | v23b submission | Tests pass |
| M9.2 | V-CE-020b integration | M9.1 | H-CONT-001 testable |
| M9.3 | V-CE-022 coherence | M9.2 | H-CONT-002 testable |
| M9.4 | V-CE-021 compression | M9.3 | H-CONT-003 testable |

### Cathedral/Tent Synthesis
**New Model:** Cathedral-as-Archive, Tent-as-Memory

- **Cathedral (V-CE-015):** Long-term storage, query-based access
- **Tent (HANDOFF):** Short-term memory, immediate bootstrap context
- **V-CE-020 bridge:** Automatic decision extraction populates Tent

---
Last updated: Session 107 | v23a (Architect)
