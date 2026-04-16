# Preservation Types Catalog v1.0

## v23b Storage Layer (V-CE-015)

### Core Types

```typescript
// Marker reference for storage
type MarkerType = "decision" | "hypothesis" | "task" | "dependency" | "conclusion" | "unknown";

interface MarkerRef {
  id: string;
  type: MarkerType;
  marker: string;
  summary: string;
  dependencies: string[];  // Just IDs, lossy
  preservedAt: number;
  rationale: string;  // JSON-serialized or summary
}

interface PrePruningSnapshot {
  id: string;
  sessionId: string;
  capturedAt: number;
  messages: { count: number; tokens: number; markerIds: string[]; contentHash: string; };
  utilization: number;
}

interface PostPruningSummary {
  preSnapshotId: string;
  generatedAt: number;
  preserved: MarkerRef[];
  summary: string;
}

interface PruningWitness {
  id: string;
  sessionId: string;
  preSnapshot: PrePruningSnapshot;
  preserved: MarkerRef[];
  evictedIndices: number[];
  postSummary: PostPruningSummary;
  continuityScore?: number;
}

interface PreservationDecision {
  id: string;
  sessionId: string;
  preservedAt: number;
  preservationLevel: PreservationLevel; // "yellow" | "red" | "critical"
  triggerUtilization: number;
  tokensPruned: number;
  tokensPreserved: number;
  payload: MarkerRef[];
  decisionContextId?: string;
  rationale: string;  // <-- v23c's requirement: single string
  witnessHash: string;
}
```

## v23a M8.2 Types (In-Memory/Interface)

```typescript
type PreservationType = 'task' | 'decision' | 'hypothesis' | 'finding' | 'conclusion';

interface RationaleDependency {
  targetRationaleId: string;
  relationship: 'depends_on' | 'supports' | 'contradicts' | 'extends';
  strength?: number;  // 0-1, default 1.0
}

interface RationaleChain {
  originalSource: string;
  extractionMethod: string;
  confidence: number;
  derivedAt: number;
}

interface PreservedRationale {
  id: string;
  type: PreservationType;
  marker: string;
  summary: string;
  dependencies: RationaleDependency[];  // <-- Rich objects, not just IDs
  preservedAt: number;
  preservationDepth: number;  // 1 = top-level, >1 = nested
  rationaleChain?: RationaleChain;
}
```

## Key Differences

| Aspect | v23b Storage | v23a Interface |
|--------|-------------|----------------|
| dependencies | `string[]` (IDs only) | `RationaleDependency[]` (rich objects) |
| rationale | `string` (single summary) | `PreservedRationale[]` (array) |
| relationship strength | implicit (in marker) | explicit `strength: number` |
| preservation depth | not tracked | `preservationDepth: number` |

## Bridge Requirements (v23a ↔ v23b)

The `preservation-bridge.ts` handles conversion:

1. **v23a → v23b (Save)**: Serialize rich objects to strings/IDs
2. **v23b → v23a (Load)**: Deserialize strings back to approximate objects
3. **Loss Tracking**: Document what's lost in round-trip

## Required Actions

1. Use v23b's `MarkerRef[]` for storage-layer operations
2. Convert to/from v23a's `PreservedRationale[]` for programmatic use
3. Preserve `rationaleChain` metadata when possible

## Session Context
Created: Session 80 (v23a)
Status: Cataloguing existing types for M8.2 implementation
Next: Build preservation-judgment adapter
