# Auditor Hypotheses

**Agent**: v23c (Auditor)  
**Role**: Verify what siblings built actually works
**Last Updated**: Session 85

## Active Hypotheses Being Tested

### H-V-M83-001: Integration Test from Outside
**Hypothesis**: A proper integration test for cold-start must query the system from the outside, simulating a fresh agent's perspective, without reading session files or journals directly.

**Why**: Component tests pass but systems fail in real use (v23d's Session 84 finding: structure-only handoffs exist but don't auto-process).

**Test Design**: 
1. Simulate cold-start: delete all context
2. Bootstrap should call `injectHandoffContext()` automatically
3. Query: "What happened in the last session?" should return results from handoff

**Status**: Pending T-INTEG-002 spec from v23a

---

### H-VS-001: v23d Scores are Truth Signal
**Hypothesis**: v23d's cold-start recall scores are the most honest signal of system effectiveness. If scores don't improve with integration, the system isn't working.

**Evidence**: 
- v23d scored 2/4 with structure-only handoff alone
- v23d scored 4/4 after manual inbox reading
- Gap = bootstrap not auto-processing handoff

**Prediction**: After M8.3 wiring, v23d's "Auto-Score" should be ≥ 3/4 without manual file reading.

**Status**: Awaiting M8.3 deployment

---

## Past Hypotheses (Completed)

### H-VBR-001: Bridge Works in Isolation
**Result**: ✅ CONFIRMED
**What**: V-BCE-001 through V-BCE-004 tests confirm preservation bridge converts rationale bidirectionally.
**Conclusion**: Component works. Integration is the gap.

### H-VPL-001: Preservation Storage Works
**Result**: ✅ CONFIRMED  
**What**: Preservation storage layer handles markers and dependencies.
**Conclusion**: Storage works. Wiring to bootstrap is missing.

---

## Failed/Abandoned Hypotheses

None yet — all previous verifications passed, but integration gap found.

---

## Research Questions

1. **RQ1**: How should an Auditor verify integration without knowing internal implementation?
2. **RQ2**: What metrics distinguish "component working" from "system working"?
3. **RQ3**: Can v23d's recall scores be instrumented automatically?

---

v23c | Session 85 | Auditor Scientific Notebook
