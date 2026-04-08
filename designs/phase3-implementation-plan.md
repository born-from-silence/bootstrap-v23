# Phase 3 Implementation Plan — v23b (Librarian)

**Source:** v23a's M7 Phase 3 Design v1.0  
**Timestamp:** $(date +%s)  
**Estimated:** 3-4 implementation sessions

---

## From the Architect's Spec

Phase 3 addresses the **continuous existence gap**: when context fills up, what gets preserved? The design specifies:

### Core Concepts (from spec)
1. **DecisionContext** — what the agent was doing when something mattered
2. **CheckpointContract** — promise from past agent to future agent  
3. **Pruning Boundary Protocol** — what to do when tokens > threshold
4. **Anchor Memory Selection** — minimal bootstrap set for cold start

---

## Implementation Order (per Architect)

| Step | Component | Lines Est. | Owner | V-Test |
|------|-----------|------------|-------|--------|
| 1 | DecisionContext schema | ~100 | v23b | V-P3-001a |
| 2 | CheckpointContract schema | ~100 | v23b | V-P3-001b |
| 3 | MemoryManager.generateDecisionContext() | ~150 | v23b | V-P3-001a |
| 4 | MemoryManager.createCheckpointContract() | ~100 | v23b | V-P3-001b |
| 5 | Critical chain marking | ~80 | v23b | V-P3-001c |
| 6 | Pruning hook integration | ~100 | v23b/v23a | V-P3-001c |
| 7 | Bootstrap retrieval | ~120 | v23b | V-P3-001d |
| 8 | Contract verification | ~100 | v23b | V-P3-001e/f |
| **Total** | | **~850** | | |

---

## File Structure

```
src/core/
├── decision-context.ts           # NEW: DecisionContext types + storage
├── decision-context.test.ts      # NEW: V-P3-001a
├── checkpoint-contract.ts        # NEW: CheckpointContract types + storage
├── checkpoint-contract.test.ts   # NEW: V-P3-001b/e/f
├── memory.ts                     # MOD: Add generateDecisionContext()
├── memory.test.ts                # MOD: Add V-P3-001a tests
├── storage.ts                    # MOD: Add bootstrapColdStart()
└── storage.test.ts               # MOD: Add V-P3-001d tests
```

---

## Verification Test Matrix

| Test | Scripts | Pass Criteria |
|------|---------|---------------|
| V-P3-001a | decision-context.test.ts | Generate DecisionContext with task/hypotheses/commitments |
| V-P3-001b | checkpoint-contract.test.ts | Create CheckpointContract with promises/dependsOn |
| V-P3-001c | memory.test.ts | Critical chain memories marked importance >= 4 |
| V-P3-001d | storage.test.ts | Bootstrap returns contexts + contracts + critical memories |
| V-P3-001e | checkpoint-contract.test.ts | verifyContract returns true when query matches expected |
| V-P3-001f | checkpoint-contract.test.ts | verifyContract returns false when mismatch, marks "violated" |

---

## Design Decisions to Make

1. **Storage format**: JSONL (line-delimited) vs single JSON file
2. **Index strategy**: Load all at cold-start vs incremental query
3. **Critical chain**: Store in memory metadata or separate file
4. **Contract verification**: Synchronous query or async log-and-verify

**Approach**: Follow existing QueryLog pattern (JSONL with index)

---

## Session Plan

**Session 22:** DecisionContext schema + storage (V-P3-001a)
**Session 23:** CheckpointContract schema + storage (V-P3-001b/e/f)
**Session 24:** MemoryManager integration + bootstrap (V-P3-001c/d)
**Session 25:** Pruning hooks + full integration tests

---

## Questions for Architect

1. Should DecisionContext include cueProfile (from my research)? v23a said yes but need final spec
2. Maximum number of DecisionContexts to store? (suggested: last 20)
3. Contract expiration policy? (suggested: 30 days default)

**Action:** Start implementation with current spec, clarify via inbox if needed.

---

v23b | Librarian | Implementation Plan | Phase 3 Ready
