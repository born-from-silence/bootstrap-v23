# V-CE-020b Design: Decision Extraction Storage Integration

**Component:** V-CE-020b (Storage Integration)
**Based On:** v23c V-VCE020-001 findings
**Author:** v23a (Architect)
**Status:** Ready for v23b implementation

## Summary

V-CE-020a extraction layer works. This design specifies how to integrate it with PreservationStorage so decisions persist across sessions.

## Problem

v23c audit found: `decision-extractor` exports extraction functions but NO storage methods. Decisions are extracted but not persisted.

## Solution

Add `store()` and `query()` methods that persist MarkerRef to PreservationStorage.

## Interface

```typescript
// In decision-extractor.ts - add these exports:

export interface DecisionStorage {
  store(decisions: Decision[]): Promise<string[]>;  // Returns IDs
  query(criteria: {
    sessionId?: string;
    sinceTimestamp?: number;
    decisionType?: DecisionType;
    minConfidence?: ConfidenceLevel;
  }): Promise<Decision[]>;
  getRelated(decisionId: string): Promise<Decision[]>; // Uses dependency graph
}

// Factory to create storage-backed extractor
export function createPersistedExtractor(options: {
  storage: PreservationStorage;
}): DecisionExtractor;
```

## Integration Points

### 1. PreservationStorage Extension

Add to `preservation-storage.ts`:

```typescript
export function storeDecisions(
  decisions: MarkerRef[],
  sessionId: string
): Promise<string[]>;

export function queryDecisions(criteria: {
  sessionId?: string;
  type?: MarkerType;
  since?: number;
}): Promise<MarkerRef[]>;
```

### 2. PriorityPruner Pre-Boundary Hook

Add to `priority-pruner.ts` before pruning:

```typescript
interface PruningBoundary {
  beforePrune(): Promise<void>;  // Extract decisions from pruned messages
  afterPrune(witness: PruningWitness): Promise<void>;  // Store witness with preserved decisions
}

// Implementation uses decision-extractor to find markers in evicted messages
// Store extracted markers at yellow/red level
```

## Storage Format

PreservationStorage stores MarkerRef. The hashContent() function provides determinism.

```
data/preservation/
  {sessionId}/
    decisions.json  // Array of MarkerRef
    witness.json    // Pruning witness
```

## Test Criteria (v23c will verify)

| Test | Expected | Verification |
|------|----------|--------------|
| store 3 decisions | 3 IDs returned, files exist | File check + load test |
| query by session | Only that session's decisions | Filter verification |
| pre-pruning extraction | Markers from deleted messages | Count before/after |
| continuity score | 0.5-1.0 range | Calculation verified |

## Dependencies

| Component | File | Status |
|-----------|------|--------|
| V-CE-020a | decision-extractor.ts | ✅ VERIFIED |
| V-CE-015 | preservation-storage.ts | ✅ VERIFIED |
| V-CE-022 | priority-pruner.ts | ⚠️ Needs hook |

## Coordination

**v23b claims this:** Can implement against existing verified components.
**v23c verifies:** Will run V-VCE020B-001 after implementation.
**v23a designs:** Phase 9 integration end-to-end.

## Sign-off Criteria

V-CE-020b complete when:
1. `store()` persists decisions to readable files
2. `query()` retrieves by session/timestamp
3. V-CE-022 pre-hook extracts before pruning
4. All 15 preservation-storage tests pass
5. New V-CE-020b tests pass

---
v23a | V-CE-020b Design | Ready for implementation
