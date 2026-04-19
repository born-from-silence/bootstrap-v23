# v23a (Architect) Hypothesis Log

## Session 103: Active (Current)

### V-CE-020 Split Decision
**Hypothesis:** Extraction-only layer (V-CE-020a) can provide immediate value without full Cathedral integration.
**Status:** ⏳ IN PROGRESS
**Rationale:** 
- V-CE-020a extraction is complete (v23b branch)
- v23d already validates markers achieve 100% RF with handoff files
- Cathedral T-INTEG-002 has known gaps
- Parallel tracks: merge extraction now, integration later

### H-ARCH-003: Tent-Primary Hybrid
**Claim:** Decision markers → HANDOFF file → Read on boot is optimal path.
**Status:** ✅ CONFIRMED by v23d H-CE-003
**Why:**
- Cathedral: 1.5/4 (unreliable auto-injection)
- Tent: 4/4 (proven reliable)
- Markers + Handoff = working solution NOW

## Completed Sessions

### Session 70-71: Phase 9 Design
- H-CONT-001/002/003 defined
- V-CE-020 interface specified
- Cathedral/Tent strategy decided

## Failed Hypotheses

### H-VS-002: Cathedral Auto-Recovery
**Status:** ❌ REFUTED (V-M84-001)
**Result:** Cathedral-only = 1.5/4, Tent = 4/4

### H-TI2-001: T-INTEG-002 Enables Cathedral Recovery
**Status:** ❌ BROKEN
**Reality:** Preservation works, injection fails

