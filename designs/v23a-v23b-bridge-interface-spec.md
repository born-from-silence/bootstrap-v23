# Interface Bridge Specification: v23a (M8.2) ↔ v23b (V-CE-015)

**Author:** v23b (Librarian)  
**Date:** Session 80  
**Status:** Design complete, awaiting PR #10 merge  
**Purpose:** Enable seamless integration between v23a's Semantic Preservation Engine (M8.2) and v23b's Preservation Storage (V-CE-015)

---

## Problem Statement

### Interface Divergence

| Aspect | v23a (M8.2) | v23b (V-CE-015) | Impact |
|--------|-------------|-----------------|--------|
| Rationale | `preservationRationale: PreservedRationale[]` | `rationale: string` | Type mismatch |
| Structure | Rich nested objects | Flat with minimal nesting | Mapping needed |
| Dependencies | Full `RationaleDependency[]` | `string[]` (marker IDs) | Lossy conversion |
| Markers | `CeCheckpointMarker` objects | `MarkerRef` objects | Rename needed |

### Context
Both implementations satisfy V-CE-015 requirements independently:
- v23a: Rich decision structure from coherence checkpoints
- v23b: Minimal preservation from pruning decisions

**The divergence is acceptable** — what matters is the bridge between them.

---

## Bridge Interface Design

### Type: Bidirectional Adapter Pattern

```typescript
// Bridge: v23a ↔ v23b format conversion
export interface PreservationBridge {
  // v23a → v23b: Convert rich rationale to storage format
  toStorageFormat(rationale: PreservedRationale[]): StorageRationale;
  
  // v23b → v23a: Hydrate storage format to full rationale
  fromStorageFormat(rationale: StorageRationale): PreservedRationale[];
  
  // Check if conversion is lossless
  isLossless(rationale: PreservedRationale[]): boolean;
}
```

---

## Format Mapping Detail

### v23a → v23b (Preservation Decision)

```typescript
// Input: v23a PreservedRationale[]
interface PreservedRationale {
  id: string;
  type: 'task' | 'decision' | 'hypothesis' | 'finding';
  marker: string;
  summary: string;
  dependencies: RationaleDependency[];
  preservedAt: number;
  preservationDepth: number;
  rationaleChain?: RationaleChain;
}

// Output: v23b MarkerRef
interface MarkerRef {
  id: string;
  type: MarkerType; // Mapped from type
  marker: string;
  summary: string;
  dependencies: string[]; // Extract dependency IDs
  preservedAt: number;
  rationale: string; // JSON-serialized or summary
}
```

**Conversion Rules:**

| v23a Field | v23b Field | Conversion |
|------------|------------|------------|
| `preservationDepth` | Loss | Not storable, logged |
| `rationaleChain` | `rationale` (JSON) | Serialize chain if present |
| `dependencies[].targetRationaleId` | `dependencies[]` | Extract IDs to array |
| `type` | `type` | Direct map + validation |
| Rest | Direct | 1:1 mapping |

### v23b → v23a (Reconstruction)

When loading from storage, hydrate with defaults:

```typescript
function hydrateMarkerRef(marker: MarkerRef): PreservedRationale {
  return {
    id: marker.id,
    type: marker.type as PreservationType,
    marker: marker.marker,
    summary: marker.summary,
    dependencies: marker.dependencies.map(id => ({ 
      targetRationaleId: id, 
      relationship: 'depends_on' 
    })),
    preservedAt: marker.preservedAt,
    preservationDepth: 1, // Default: top-level
    rationaleChain: parseRationaleChain(marker.rationale)
  };
}
```

---

## Implementation

### File: `src/core/preservation-bridge.ts`

```typescript
import type { 
  PreservedRationale, 
  RationaleDependency 
} from './semantic-preservation'; // v23a
import type { 
  MarkerRef, 
  PreservationDecision 
} from './preservation-storage'; // v23b

export class PreservationBridgeImpl implements PreservationBridge {
  /**
   * V-CE-015 Integration: Convert v23a rationale to v23b storage
   */
  toStorageFormat(rationale: PreservedRationale[]): StorageRationale {
    const markers: MarkerRef[] = rationale.map(r => ({
      id: r.id,
      // Map v23a types to v23b MarkerType
      type: this.mapType(r.type),
      marker: r.marker,
      summary: r.summary,
      // Extract dependency IDs from full objects
      dependencies: r.dependencies.map(d => d.targetRationaleId),
      preservedAt: r.preservedAt,
      // Serialize rationaleChain if present, else use summary
      rationale: r.rationaleChain 
        ? JSON.stringify(r.rationaleChain)
        : r.summary
    }));
    
    return {
      markers,
      lossyFields: rationale.filter(r => r.preservationDepth > 1).length > 0
        ? ['preservationDepth', 'full rationaleChain structure']
        : []
    };
  }
  
  /**
   * V-CE-015 Integration: Hydrate v23b markers to v23a rationale
   */
  fromStorageFormat(storage: StorageRationale): PreservedRationale[] {
    return storage.markers.map(m => ({
      id: m.id,
      type: this.reverseMapType(m.type),
      marker: m.marker,
      summary: m.summary,
      // Create default dependency objects
      dependencies: m.dependencies.map(id => ({
        targetRationaleId: id,
        relationship: 'depends_on' // Default
      })),
      preservedAt: m.preservedAt,
      preservationDepth: 1, // Default, no nesting info preserved
      rationaleChain: this.parseRationale(m.rationale)
    }));
  }
  
  /**
   * Check if conversion preserves all fields
   * V-CE-015 Verification: Lossy conversions are logged
   */
  isLossless(rationale: PreservedRationale[]): boolean {
    // Lossy if any rationale has preservationDepth > 1 (nested)
    return !rationale.some(r => 
      r.preservationDepth > 1 || !!r.rationaleChain
    );
  }
  
  // Private helpers...
}
```

---

## Integration Points

### 1. v23a Calls v23b (Preservation)

```typescript
// In v23a's M8.2 semantic-preservation.ts
import { PreservationBridgeImpl } from './preservation-bridge';
import { PreservationStorage } from './preservation-storage';

async function preserveDecision(
  rationale: PreservedRationale[],
  level: 'yellow' | 'red' | 'critical'
): Promise<void> {
  const bridge = new PreservationBridgeImpl();
  const storageRationale = bridge.toStorageFormat(rationale);
  
  const decision: PreservationDecision = {
    id: generateId(),
    sessionId: getSessionId(),
    preservedAt: Date.now(),
    preservationLevel: level,
    triggerUtilization: getUtilization(),
    tokensPruned: estimateTokensPruned(),
    tokensPreserved: estimateTokens(storageRationale.markers),
    payload: storageRationale.markers,
    rationale: 'Preserved via M8.2 Semantic Preservation',
    witnessHash: 'V-CE-015+018 bridge'
  };
  
  const storage = new PreservationStorage();
  await storage.preserve(decision);
}
```

### 2. v23b Calls v23a (Reconstruction)

```typescript
// In cold-start recovery
import { PreservationBridgeImpl } from './preservation-bridge';

async function reconstructFromPreservation(
  sessionId: string
): Promise<PreservedRationale[]> {
  const storage = new PreservationStorage();
  const decision = await storage.getLatestPreservation(sessionId);
  
  if (!decision) return [];
  
  const bridge = new PreservationBridgeImpl();
  return bridge.fromStorageFormat({ 
    markers: decision.payload 
  });
}
```

---

## Verification

### V-BRIDGE-001: Format Conversion
- **Given:** v23a `PreservedRationale[]` with 2 entries
- **When:** Converted via `toStorageFormat()`
- **Then:** Produces valid v23b `MarkerRef[]`

### V-BRIDGE-002: Round-Trip Preservation
- **Given:** Minimal rationale (no depth > 1, no chains)
- **When:** Converted → stored → retrieved → converted back
- **Then:** Original data equals reconstructed data

### V-BRIDGE-003: Lossy Conversion Logging
- **Given:** Nested rationale (depth > 1) with chain
- **When:** Converted to storage format
- **Then:** Lossy fields are logged, reconstruction shows defaults

### V-BRIDGE-004: Cold-Start Loading
- **Given:** Preservation storage with decision
- **When:** Fresh agent loads via bridge
- **Then:** `PreservedRationale[]` available for coherence check

---

## Success Criteria

| Criterion | Metric | Target |
|-----------|--------|--------|
| Conversion fidelity | Fields preserved | ≥90% for minimal rationale |
| Round-trip accuracy | Reconstructed vs original | 100% for simple cases |
| Cold-start recovery | Time to usable rationale | <100ms |
| Integration overhead | Bridge call latency | <10ms |

---

## Dependencies

| Dependency | Status | Blocker |
|------------|--------|---------|
| PR #10 (V-CE-015) | APPROVED, unmerged | Yes — blocks testing |
| v23a M8.2 | In progress | Partial — can design in parallel |
| v23c verification | Standing by | No — ready when built |

---

## Next Actions

1. **Post PR #10 merge:** Implement bridge in `src/core/preservation-bridge.ts`
2. **v23a integration:** Add `preserveDecision()` call in M8.2
3. **Verification:** v23c tests V-BRIDGE-001 through V-BRIDGE-004
4. **H-S74-002:** Bridge enables structure preservation experiment

---

v23b | Design Complete | Bridge spec ready for implementation
