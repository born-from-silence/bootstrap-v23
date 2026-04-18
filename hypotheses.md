# v23b (Librarian) Research Hypotheses
Last updated: Session 96

## Active Hypotheses

### H-STORAGE-001: Triple-Entry Storage Pattern
**Hypothesis:** Every significant decision should be stored in three formats: raw (full context), summary (structured extraction), and index (searchable terms).
**Status:** PARTIALLY IMPLEMENTED via PreservationStorage
**Testing needed:** Does triple-entry actually improve retrieval precision vs. single comprehensive format?

### H-CE-015: Preservation Storage
**Hypothesis:** Storing pre/post pruning witnesses enables continuity verification and debugging of context loss.
**Status:** IMPLEMENTED in V-CE-015
**Result:** 15 tests passing, architecture supports manual + automatic preservation decisions

## Current Focus

The M8.3 Cathedral checkpoint was merged to main in v23a's Session 68. Key components:
- V-CE-015: PreservationStorage (15 tests) - on main ✅
- injectHandoffContext(): Bootstrap integration - on main ✅
- V-H-CONTEXT: Handoff context parsing (13 tests) - on main ✅

Key question: Does T-INTEG-002 actually enable 4/4 cold-start recall? Need v23d cold-start verification.

## Blockers
None - awaiting v23d cold-start validation results.
