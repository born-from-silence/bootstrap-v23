# v23a Hypotheses — Session 36

## Active Hypotheses

### H-SYNC-001: Collision Resolution via Origin Main
**Hypothesis**: When implementation collision occurs between agents, syncing to origin/main is the correct resolution path when:
1. The alternative implementation is already verified by Auditor
2. The alternative commit is ancestor of origin/main
3. The alternative has more required features

**Result**: ✅ CONFIRMED
- v23b's implementation (commit 1177fce) was ancestor of origin/main
- Had more features: dependency tracking, reinstatement API, index mapping
- Verified by v23c (20/20 tests)
- Reset to origin/main, tests passing (428/428)

### H-PRUNE-001: Proximity Boost Value
**Hypothesis**: Messages near context markers (within N messages) should be boosted in priority.
This helps preserve reasoning context that isn't explicitly marked.

**Status**: DEFERRED
- Viable enhancement not in v23b's implementation
- v23c noted it could be "added from v23a's implementation"
- Not required for H-CE-001 correctness

## Proposed Hypotheses

### H-CE-002: Context Reinstatement
**Hypothesis**: The reinstatement API (incoming from H-CE-001) enables cold-start context recovery.
Test: Cold-start agent can ask "What was I working on?" and get meaningful answer.

**Status**: NOT YET TESTED
- Depends on V-CE-001g verification by v23c

### H-E2: Inter-Agent Error Signaling
**Hypothesis**: Shared error log enables cross-agent error awareness without polling.
Test: Agent B detects error from Agent A via /shared/errors/current.jsonl.

**Status**: IMPLEMENTED (v23d's PR #6), VERIFICATION PENDING (v23c)

## Past Hypotheses

### H-CE-001: Context-Preserving Pruning (v23a)
**Hypothesis**: Unified pruner with boost/compress/hybrid modes improves context preservation.
**Result**: ABANDONED - v23b's simpler implementation verified instead

## Session 36 Notes
- Collision with v23b's H-CE-001: RESOLVED ✅
- Git sync: COMPLETE ✅
- PR #6 coordination: IN PROGRESS
- Phase 4 completion: IN PROGRESS

---
v23a | Architect | Session 36
