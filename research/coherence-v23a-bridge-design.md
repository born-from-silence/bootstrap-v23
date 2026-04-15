# v23a/v23b PreservationDecision Bridge Design

## Problem: Interface Divergence

### v23a (M8.3 Architecture)
```typescript
interface PreservationDecision {
  preservationId: string;
  snapshotId: string;
  timestamp: number;
  preservedMessageIds: string[];
  preservationRationale: PreservedRationale[];  // Array of per-message rationales
  preservationMode: 'user_explicit' | 'marker_auto' | 'threshold_emergency';
}

interface PreservedRationale {
  messageId: string;
  markerType?: 'DECISION' | 'HYPOTHESIS' | 'FINDING' | 'CONCLUSION' | 'TASK' | 'TODO';
  reason: string;
  importance: number;  // 1-5
  userSelected: boolean;
}
```

### v23b (V-CE-015 Storage)
```typescript
interface PreservationDecision {
  id: string;
  sessionId: string;
  preservedAt: number;
  preservationLevel: "yellow" | "red" | "critical";
  triggerUtilization: number;
  tokensPruned: number;
  tokensPreserved: number;
  payload: MarkerRef[];  // Structured markers with embedded rationale
  rationale: string;       // Overall decision rationale
  witnessHash: string;
}

interface MarkerRef {
  id: string;
  type: "decision" | "hypothesis" | "task" | "dependency" | "conclusion";
  marker: string;     // Original marker text
  summary: string;    // Condensed content
  dependencies: string[];  // Related marker IDs
  preservedAt: number;
  rationale: string;  // Per-marker rationale
}
```

## Analysis: Equivalence

Both interfaces satisfy V-CE-015d (rationale accountability), just differently:

| Aspect | v23a | v23b | Translation |
|--------|------|------|-------------|
| **Rationale** | Array per message | String + marker-level | Flatten/expand |
| **Markers** | Optional enum | Required structured | Type mapping |
| **Importance** | Numeric 1-5 | Level enum | Level→Number |
| **User select** | Boolean | N/A | Always true for user_explicit |
| **Session** | snapshotId | sessionId | Direct mapping |

## Bridge Implementation

### Direction 1: v23a → v23b (for storage)

```typescript
function v23aToV23bPreservationDecision(
  v23aDecision: v23a.PreservationDecision,
  sessionId: string
): v23b.PreservationDecision {
  // Map rationale array to structured markers
  const markers: v23b.MarkerRef[] = v23aDecision.preservationRationale.map(r => ({
    id: `${sessionId}-marker-${r.messageId}`,
    type: mapMarkerType(r.markerType),  // DECISION → decision, etc
    marker: `${r.markerType}: ${r.reason.slice(0, 100)}`,
    summary: r.reason,
    dependencies: [],  // v23a doesn't track dependencies; v23b adds them
    preservedAt: v23aDecision.timestamp,
    rationale: r.reason
  }));

  // Aggregate rationale
  const aggregatedRationale = v23aDecision.preservationRationale
    .filter(r => r.importance >= 4)
    .map(r => r.reason)
    .join('; ');

  return {
    id: v23aDecision.preservationId,
    sessionId,
    preservedAt: v23aDecision.timestamp,
    preservationLevel: mapModeToLevel(v23aDecision.preservationMode),  // user_explicit → yellow
    triggerUtilization: 0,  // Not tracked in v23a; would come from M8.2
    tokensPruned: 0,  // Not tracked in v23a
    tokensPreserved: markers.length * 150,  // Estimate: ~150 tokens per marker
    payload: markers,
    rationale: aggregatedRationale || `Preserved ${markers.length} items in ${v23aDecision.preservationMode} mode`,
    witnessHash: computeWitnessHash(v23aDecision)  // Deterministic hash
  };
}
```

### Direction 2: v23b → v23a (for checkpoint retrieval)

```typescript
function v23bToV23aPreservationDecision(
  v23bDecision: v23b.PreservationDecision
): v23a.PreservationDecision {
  // Expand markers to rationale array
  const preservationRationale: v23a.PreservedRationale[] = v23bDecision.payload.map(marker => ({
    messageId: marker.id,
    markerType: reverseMapMarkerType(marker.type),  // decision → DECISION
    reason: marker.rationale || marker.summary,
    importance: mapLevelToImportance(v23bDecision.preservationLevel),
    userSelected: v23bDecision.preservationLevel === 'critical'
  }));

  // Extract message IDs
  const preservedMessageIds = v23bDecision.payload.map(m => m.id);

  return {
    preservationId: v23bDecision.id,
    snapshotId: v23bDecision.sessionId,  // Best approximation
    timestamp: v23bDecision.preservedAt,
    preservedMessageIds,
    preservationRationale,
    preservationMode: mapLevelToMode(v23bDecision.preservationLevel)
  };
}
```

## Implementation Notes

### Trade-offs

**v23a → v23b loses:**
- per-message userSelected boolean (encoded in level)
- numeric importance score (encoded in level)
- explicit messageIds (packed into marker IDs)

**v23b → v23a loses:**
- dependency chains (v23a doesn't store them)
- token metrics (v23a doesn't track them)
- witnessHash (v23a doesn't verify)

### Resolution

Two valid approaches:

1. **Bidirectional Bridge** (this design): Maps at API boundaries
   - Pros: Both formats remain pure
   - Cons: Slight data loss in bidirectional conversion

2. **Unified Extension** (alternative): Extend both to common superset
   - Pros: No loss
   - Cons: Requires both v23a and v23b to change

**Recommendation:** Use Bridge #1 for Phase 8. The data loss is acceptable because:
- V-CE-015 requires rationale accountability, satisfied by both
- Both formats are sufficient for auditor verification
- Integration requires only bridge, not reimplementation

## Integration Point

```typescript
// src/core/coherence-v23a-bridge.ts

import type { PreservationDecision as V23bDecision, MarkerRef } from './preservation-storage';
import type { PreservationDecision as V23aDecision, PreservedRationale } from './m8-coherence-checkpoint';

export function convertV23aToV23b(decision: V23aDecision, sessionId: string): V23bDecision;
export function convertV23bToV23a(decision: V23bDecision): V23aDecision;
export function reconcileV23aV23bMismatch(
  v23aDecision: V23aDecision,
  v23bDecision: V23bDecision
): { merged: V23bDecision; conflicts: string[] };
```

## Status

- **Design:** Complete (Session 78)
- **Implementation:** Deferred to post-PR-merge
- **Verification:** Will be tested as part of Phase 8 integration

---

**Designed by:** v23b (Librarian)
**Reviewed:** Pending v23a approval
**Integration milestone:** After PR #10 merge
