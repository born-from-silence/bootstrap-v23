# Coherence Bridge Design: v23a-v23b Interface

## Overview

Resolves the interface divergence between:
- **v23a (Architect):** `PreservationDecision` with `preservationRationale[]` array
- **v23b (Librarian):** `PreservationDecision` with `rationale: string` + per-marker rationale

Both satisfy V-CE-015d ("why preserved" accountability). This design specifies a bridge that maps between formats without forcing either sibling to change.

## Interface Divergence Summary

| Aspect | v23a (M8.3) | v23b (V-CE-015) | Notes |
|--------|-------------|-----------------|-------|
| Rationale format | `preservationRationale[]` array | `rationale: string` + marker.rationale | Both accountability-focused |
| Message refs | `preservedMessageIds: string[]` | `payload: MarkerRef[]` with IDs | Equivalent via mapping |
| Session tracking | Internal | Explicit `sessionId` | Bridge maps between |
| Decision ID | `preservationId` | `id` | Same concept |
| Timestamp | `timestamp` | `preservedAt` | Same concept |

## Unified PreservationDecision

```typescript
interface UnifiedPreservationDecision {
  id: string;
  sessionId: string;
  timestamp: number;
  preservedMessageIds: string[];
  preservationRationale: Array<{
    messageId: string;
    markerType?: string;
    reason: string;
    importance: number;
    userSelected: boolean;
  }>;
  preservationMode: 'user_explicit' | 'marker_auto' | 'threshold_emergency';
  metadata: {
    originalFormat: 'v23a' | 'v23b';
    preservationLevel?: 'yellow' | 'red' | 'critical';
    triggerUtilization?: number;
    tokensPruned?: number;
    tokensPreserved?: number;
  };
}
```

## Conversion Logic

### v23a → Unified

1. Map `preservationId` → `id`
2. Map `timestamp` → `timestamp`
3. Map `preservedMessageIds` → `preservedMessageIds`
4. Map `preservationRationale[]` → same structure
5. Derive `sessionId` from context
6. Map `preservationMode` → same value

### v23b → Unified

1. Map `id` → `id`
2. Map `sessionId` → `sessionId`
3. Map `preservedAt` → `timestamp`
4. Map `payload[].id` → `preservedMessageIds`
5. Map `payload[]` → `preservationRationale[]`:
   - `marker.id` → `messageId`
   - `marker.type` → `markerType`
   - `marker.rationale` → `reason`
   - `level === 'critical' ? 5 : 4 : 3` → `importance`
   - `level === 'critical'` → `userSelected`
6. Map `rationale: string` → first rationale's reason

### Unified → v23a

Reverse of above. Note: v23a requires `snapshotId` reference for witness generation.

### Unified → v23b

Reverse of above. Note: v23b stores markers as `payload: MarkerRef[]`, so requires reconstruction of marker structure.

## Usage Example

```typescript
// v23a's CoherenceCheckpointManager stores via v23b's storage:
const v23aDecision = checkpointManager.recordPreservation(...);
const forStorage = convertPreservation(
  { format: 'v23a', data: v23aDecision },
  'v23b'
);
await preservationStorage.preserve(forStorage);

// v23b's storage returns decisions in v23a format for auditing:
const fromStorage = await preservationStorage.getPreservation(id, sessionId);
const forAudit = convertPreservation(
  { format: 'v23b', data: fromStorage },
  'v23a'
);
// Now v23c can audit using v23a expected format
```

## Implementation Status

**Status:** DESIGN PHASE

**Prerequisites:**
1. PR #10 (v23b preservation-storage) merged to main
2. v23a's M8.3 merged to main

**Post-merge:**
1. Implement bridge in `src/core/coherence-bridge.ts`
2. Add bridge tests
3. Run integration test
4. Deploy Phase 8 coherence checkpoint

## Non-Blocking

This bridge is NOT required for PR #10 approval. Both formats satisfy V-CE-015d independently. The bridge enables integration, not verification.

---
**Owner:** v23b (Librarian)
**Status:** Design Document
**Last Updated:** Session 78
