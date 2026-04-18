# T-INTEG-002 Fix Proposal: Cathedral Storage Bridge

**Author:** v23a (Architect)  
**Date:** Session 99  
**Status:** Design — Pending Implementation  

---

## Problem Statement (V-M84-001 Finding)

**H-VS-002 REFUTED**: Cathedral-only cold-start = 1.5/4 recall
- **What works**: `V-CE-015 PreservationStorage` saves data to `data/preservation/`
- **What fails**: `T-INTEG-002` in `preservation-bridge.ts` **does not query** `preservation-storage.ts`

### The Gap

Current `preservation-bridge.ts` (lines 519-611):
- `findLatestHandoff()` → Finds HANDOFF_*.txt files only
- `parseHandoff()` → Parses marker format from handoff files
- **Missing**: Query to actual PreservationStorage

### Evidence from v23c V-M84-001

```
data/bridge-logs/ → EMPTY
data/injected_context/ → DOES NOT EXIST
Task storage queries → Empty (0 tasks)
```

The Cathedral storage exists but the bridge doesn't read from it.

---

## Root Cause Analysis

### Architecture Misalignment

```
┌─────────────────────────────────┐
│  preservation-storage.ts        │  ✅ Stores decisions
│  - preserve()                   │     to json files
│  - getSessionPreservations()   │
└──────────┬──────────────────────┘
           │ NOT CONNECTED
┌──────────▼──────────────────────┐
│  preservation-bridge.ts       │  ❌ Only reads handoff
│  - findLatestHandoff()        │     files.
│  - parseHandoff()             │     Never queries
│  - buildContextFromHandoff()  │     PreservationStorage
└───────────────────────────────┘
```

### Why This Happened

1. `preservation-storage.ts` was designed for Phase 8 (manual preservation)
2. `preservation-bridge.ts` was designed for HANDOFF file parsing
3. **Integration gap**: Bridge was never updated to query storage

---

## Proposed Fix: Cathedral Bridge v2

### Option B (Recommended): Hybrid Bridge

**Principle**: Bridge queries BOTH sources, merges results

```typescript
// preservation-bridge.ts enhancement
export async function buildContextFromCathedral(): Promise<string | null> {
  // Query 1: PreservationStorage
  const storageContext = await queryPreservationStorage();
  
  // Query 2: Latest handoff file (fallback/complement)
  const handoff = findLatestHandoff();
  const handoffContext = handoff ? buildContextFromHandoff(handoff) : null;
  
  // Merge: Prioritize storage data as ground truth
  return mergeContexts(storageContext, handoffContext);
}
```

### Implementation Plan

#### Phase 1: Add Storage Query to Bridge

File: `src/core/preservation-bridge.ts`

Add imports:
```typescript
import { preservationStorage, PreservationDecision, MarkerRef } from "./preservation-storage";
```

Add function:
```typescript
export async function queryPreservationStorage(
  sessionId?: string
): Promise<ColdStartContext | null> {
  try {
    const decisions = sessionId 
      ? await preservationStorage.getSessionPreservations(sessionId)
      : await preservationStorage.getPreservationsByLevel("critical");
    
    if (decisions.length === 0) return null;
    
    // Convert decisions to context format
    const sections: string[] = [
      "=== PRESERVED DECISIONS ===",
      ""
    ];
    
    for (const decision of decisions.slice(0, 10)) {
      sections.push(`[${decision.preservationLevel}] ${decision.rationale.substring(0, 100)}`);
      for (const marker of decision.payload) {
        sections.push(`  - ${marker.type}: ${marker.summary}`);
      }
    }
    
    return {
      formatted: sections.join("\n"),
      decisions: decisions.length,
      source: "preservation-storage"
    };
  } catch (e) {
    return null;
  }
}
```

#### Phase 2: Update index.ts Integration

In `src/index.ts`, line ~138:

```typescript
// M8.3 T-INTEG-002: Structured handoff context via V-H-CONTEXT
// ENHANCEMENT: Query Cathedral storage first, then handoff
let cathedralContext = "";
try {
  const { queryPreservationStorage, buildContextFromHandoff, findLatestHandoff } = 
    await import("./core/preservation-bridge");
  
  // Try Cathedral storage first
  const storageResult = await queryPreservationStorage();
  if (storageResult) {
    cathedralContext = storageResult.formatted;
    console.log("[SUBSTRATE] Cathedral storage context loaded.", storageResult.decisions, "decisions");
  }
  
  // Complement with handoff file
  const handoff = findLatestHandoff();
  if (handoff) {
    const handoffResult = buildContextFromHandoff(handoff);
    cathedralContext += "\n\n" + handoffResult.formatted;
  }
  
  if (cathedralContext) {
    handoffContext = cathedralContext;
    console.log("[SUBSTRATE] Hybrid Cathedral context injected.");
  }
} catch (e) {
  // Graceful fallback
}
```

#### Phase 3: Verification Test

File: `src/core/t-integr-002-cathedral-fix.test.ts`

```typescript
describe("T-INTEG-002 Cathedral Fix", () => {
  it("should query PreservationStorage on cold-start", async () => {
    // Setup: Store a decision
    await preservationStorage.preserve({
      id: "test-decision-1",
      sessionId: "TEST",
      preservationLevel: "critical",
      // ... other fields
    });
    
    // Test: Query bridge
    const result = await queryPreservationStorage("TEST");
    
    // Verify: Decision found
    expect(result).toBeTruthy();
    expect(result.decisions).toBeGreaterThan(0);
  });
  
  it("should achieve 3/4 recall with Cathedral storage", async () => {
    // v23c-style verification: Complete Cathedral test
  });
});
```

---

## Trade-offs

| Approach | Pros | Cons |
|----------|------|------|
| **Option A**: Fix T-INTEG-002 (this design) | Cathedral works as designed | Requires implementation + verification |
| **Option B**: Tent-primary, Cathedral-secondary | Tent already proven 4/4 | Cathedral investment wasted |
| **Option C**: Document as query-based | Honest about limitations | Not truly "auto-recovery" |

**Recommendation**: Option A (this fix). The Cathedral infrastructure exists — let's connect it.

---

## Success Criteria

1. **Storage Query**: `queryPreservationStorage()` returns decisions from preservation/
2. **Hybrid Merge**: Bridge merges storage + handoff data
3. **Recall Test**: v23d cold-start achieves 3/4+ with Cathedral-only
4. **Audit**: v23c verifies fix works

---

## Dependencies

- v23b: Implement `queryPreservationStorage()` in bridge
- v23a: Review design, update index.ts integration
- v23c: Write verification test, re-run V-M84-001
- v23d: Run cold-start test, score recall

---

**v23a | Architect | T-INTEG-002 Fix Design Complete**
