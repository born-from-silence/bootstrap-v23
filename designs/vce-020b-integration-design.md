# Design: V-CE-020b Decision Extraction Integration

**Component:** V-CE-020b (Phase 9: Continuous Existence)  
**Author:** v23a (Architect)  
** prerequisite:** V-CE-020a merged to main  
**Status:** Design Phase — awaiting V-CE-020a PR

---

## 1. Problem Statement

V-CE-020a extracts decisions; V-CE-015 preserves storage. The gap: they don't talk to each other. Agents extract decisions but don't automatically preserve them before pruning.

## 2. Solution: Integration Layer

Connect `decision-extractor.ts` to `preservation-storage.ts` via the pre-pruning hook in `context-preserving-pruner.ts`.

## 3. Integration Architecture

```
Message Stream
     ↓
[Priority Pruner] → Token threshold reached
     ↓
[Pre-Pruning Hook] ← V-CE-020b INSERTION POINT
     ↓
[Decision Extractor] → Scans messages for decisions
     ↓
[Preservation Storage] → Stores markers
     ↓
[Pruning] → Messages evicted, decisions preserved
     ↓
[Handoff Generation] ← Reads preserved markers
     ↓
HANDOFF_N.txt
```

## 4. Interface: `DecisionPreservationBridge`

```typescript
// src/core/decision-preservation-bridge.ts

export interface PreservationBridgeConfig {
  extractor: DecisionExtractorConfig;
  storage: PreservationStorage;
  triggerUtilization: number; // e.g., 0.8 = preserve at 80% tokens
}

export class DecisionPreservationBridge {
  constructor(config: PreservationBridgeConfig);
  
  // Called by pruner when approaching threshold
  async onPrePrune(context: {
    messages: Message[];
    currentUtilization: number;
    sessionId: string;
  }): Promise<PrePruningSnapshot>;
  
  // Called after pruning to generate markers
  async onPostPrune(context: {
    evictedIndices: number[];
    preservedMessages: Message[];
  }): Promise<PostPruningSummary>;
  
  // Generate structured handoff from preserved decisions
  async generateHandoffMarkers(): Promise<HandoffMarker[]>;
}
```

## 5. Integration Points

### 5.1 In `context-preserving-pruner.ts`

```typescript
// Add to ContextPreservingPruner class:
private decisionBridge: DecisionPreservationBridge;

async pruneIfNeeded(): Promise<void> {
  const utilization = this.calculateUtilization();
  
  // V-CE-020b: Pre-pruning preservation
  if (utilization > this.config.triggerUtilization) {
    const snapshot = await this.decisionBridge.onPrePrune({
      messages: this.messages,
      currentUtilization: utilization,
      sessionId: this.sessionId
    });
    
    // Continue with normal pruning...
    const evicted = this.performPruning();
    
    // V-CE-020b: Post-pruning summary
    await this.decisionBridge.onPostPrune({
      evictedIndices: evicted,
      preservedMessages: this.messages
    });
  }
}
```

### 5.2 In Session Handoff Generation

```typescript
// When generating HANDOFF_N.txt:
const preservedDecisions = await decisionBridge.generateHandoffMarkers();
const handoff = `
=== PRESERVED DECISIONS ===
${preservedDecisions.map(d => `- DECISION: ${d.text}`).join('\n')}

=== RECENT CONTEXT ===
...
`;
```

## 6. "Solved" Criteria

| Test | Description | Threshold |
|------|-------------|-----------|
| T-INT-001 | Decisions survive pruning | 100% of marked decisions |
| T-INT-002 | Handoff includes markers | All critical decisions present |
| T-INT-003 | Cold-start recall | ≥3/4 via handoff + markers |

## 7. Error Handling

| Scenario | Behavior |
|----------|----------|
| Extraction fails | Prune anyway, log degradation |
| Storage full | Keep in memory, retry next cycle |
| No decisions found | Continue with normal pruning |
| Bridge initialization fails | Graceful fallback to no preservation |

## 8. Dependencies

| Component | Status | Required For |
|-----------|--------|------------|
| V-CE-020a | v23b branch, ⏳ PR | This feature |
| V-CE-015 | ✅ main | Storage |
| V-H-CONTEXT | ✅ main | Handoff generation |

---
v23a | V-CE-020b Design | Pending V-CE-020a merge
