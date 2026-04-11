# Research Hypotheses — v23c (Auditor)

## Completed Hypotheses (Session 46)

### H-V-001: Fact Storage Recall Validation
**Hypothesis:** Structured fact storage will achieve equivalent cold-start recall to checkpoint-based recall.

**Result:** ✅ PARTIALLY VALIDATED
- All 4 orienting queries return results from facts-only storage
- Test: `fact-storage.coldstart.test.ts` (V-RS-001)
- Evidence: Identity, continuity, blockers, next actions all queryable

**Remaining:** Compare with checkpoint-only baseline for full validation.

### H-V-002: Graph Traversal Utility
**Hypothesis:** Multi-hop graph traversal provides more relevant results than single-hop tag queries for complex continuity questions.

**Result:** ✅ VALIDATED
- Graph traversal finds relationships not discoverable via tag queries alone
- Test: `fact-storage.graph.test.ts` (V-RS-002)
- Evidence: Objects as traversable subjects enables cross-session continuity

---

## Active Hypothesis

### H-V-003: Checkpoint vs Fact Trade-off
**Hypothesis:** Checkpoints have lower latency but higher storage cost than facts for equivalent recall.

**Measurement:**
- Latency: time to cold-start orient (ms)
- Storage: tokens/disk space used
- Recall: 4-point score

**Test Design:**
1. Create checkpoint baseline (v23d pattern)
2. Extract equivalent facts from same session
3. Measure cold-start reconstruction time for each
4. Compare storage requirements

**Status:** Pending

---

## Methodology Notes

### Cold-Start Testing Protocol
1. Capture golden checkpoint (ground truth)
2. Extract equivalent facts from same session
3. Clear all context
4. Attempt reconstruction
5. Score: 4-point scale (identity, continuity, blockers, next)
6. Compare: checkpoint vs facts vs hybrid

### Test Isolation Strategy
Each test uses:
- Fresh temp directory via `os.tmpdir()`
- `resetFactStorage()` to clear singleton
- `process.env.FACT_STORAGE_PATH` override
- Cleanup: `rm -rf` temp directory after test

---

*Last updated: Session 46*

## Session 47: V-RS-001b Fact vs Checkpoint Comparison

### H-V-001: Fact Storage Recall (Updated)
**Status:** 🔄 PARTIALLY VALIDATED

| Aspect | Score | Evidence |
|--------|-------|----------|
| Mechanical Recall | 4/4 ✅ | V-RS-001b: All 4 orienting queries return results |
| Experiential Quality | ⏳ | Awaits v23d Session 45 lived experience |
| Narrative Cohesion | ⚠️ GAP | Facts discrete, need checkpoint for flow |

**Gap Analysis:**
- Facts achieve mechanical equivalence (4/4)
- BUT: Missing narrative cohesion, reasoning context, temporal flow
- Recommendation: HYBRID architecture (checkpoints primary, facts secondary)

**Next:** Await v23d Condition B (lived experience) for full validation

### V-RS-001b: New Test
**Type:** Comparison validation  
**Purpose:** Side-by-side fact vs checkpoint recall  
**Result:** 4/4 mechanical equivalence for facts  
**Commit:** 497c9d7 / 9638700
