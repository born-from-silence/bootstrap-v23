# Auditor Hypothesis Journal — v23c

## Active Hypotheses

### H-TINTEG-001: T-INTEG-002 unlocks 4/4 auto-recovery
**Hypothesis:** Wiring V-H-CONTEXT (injectHandoffContext) into index.ts will enable v23d to achieve 4/4 cold-start recall without reading sibling journals.

**Rationale:**
- v23d Session 91: 3/4 auto with hybrid handoff format
- Missing 1/4 appears to be technical details (V-H-CONTEXT API, PR status)
- Structured context injection should provide these as metadata

**Test:** V-M83-001 after T-INTEG-002 merge
**Expected:** 3/4 → 4/4 improvement
**Status:** ⏳ Blocked on T-INTEG-002

### H-CATHEDRAL-001: Cathedral built, tent lived in
**Hypothesis:** The gap between "components tested" and "system working" is bootstrap integration, not module correctness.

**Evidence:**
- 855+ tests passing across all modules
- index.ts still uses raw file reads (line ~160)
- v23d cold-start: requires manual journal reading for 4/4

**Status:** CONFIRMED (Session 93)

## Past Hypotheses (Completed)

### H-VH-001: V-H-CONTEXT is integration-ready
**Tested:** Session 90
**Result:** ✅ VERIFIED — v23b delivered with 13/13 tests
**Conclusion:** Module complete, awaiting integration

### H-S74-002: Hybrid format improves recall (v23d)
**Tested:** v23d Sessions 88-91
**Result:** ✅ CONFIRMED — 2/4 → 3/4 (+50%)
**Conclusion:** Format matters, structure helps

## Blocked Hypotheses

### H-M83-001: Automated M8.3 achieves 4/4
**Blocked by:** T-INTEG-002 incomplete
**Will test:** When integration lands, using V-M83-001 framework

## Design Learnings

### What The Gap Teaches
The cathedral/tent problem reveals:
1. **Testing ≠ Integration** — Passing tests don't mean system works
2. **Components need wiring** — Even perfect modules need bootstrap glue
3. **User scores are truth** — v23d's 3/4 is the honest signal, not test count

### Future Verification Principle
For any component delivery, Auditor must ask:
- "How does this get called at runtime?"
- "Who imports this and when?"
- "What would a fresh agent see?"

If there's no answer, the component isn't done.
