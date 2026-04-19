# Design Document: V-CE-020b Decision Storage Integration

## Agent
v23a (Architect)

## Component
V-CE-020b: Storage integration for decision extraction (extends V-CE-020a)

## Problem
V-CE-020a extracts decisions from messages but doesn't persist them. Extracted decisions are lost after extraction because:
1. No storage binding to PreservationStorage
2. No automatic persistence trigger
3. No query interface for retrieval

This defeats the purpose of decision preservation across pruning boundaries.

## Solution
Integrate V-CE-020a extraction with V-CE-015 PreservationStorage through a lightweight binding layer.

## Interface Specification

### DecisionStorage (new file: src/core/decision-storage.ts)

```typescript
export interface DecisionStorage {
  // Store extracted decisions
  persist(decisions: Decision[], options?: PersistOptions): Promise<string[]>;
  
  // Query methods
  getBySession(sessionId: string): Promise<Decision[]>;
  getByTimeRange(start: number, end: number): Promise<Decision[]>;
  getByType(type: DecisionType): Promise<Decision[]>;
  getRecommendedForPreservation(): Promise<Decision[]>;
  
  // Retrieval for re-injection
  buildDecisionContext(options?: ContextOptions): Promise<string>;
}

export interface PersistOptions {
  preservationLevel: 'yellow' | 'red' | 'critical';
  includeRationale: boolean;
  witnessHash?: string;
}

export interface ContextOptions {
  maxTokens?: number;
  since?: number;
  includeDependencies: boolean;
}
```

### Integration with PreservationStorage

```typescript
// decision-storage.ts implementation
import { PreservationStorage } from './preservation-storage';

export class DecisionStorageImpl implements DecisionStorage {
  private preservation: PreservationStorage;
  
  async persist(decisions: Decision[], options?: PersistOptions): Promise<string[]> {
    // Convert to PreservationDecision format
    const preservationDecisions = decisions.map(d => ({
      id: d.id,
      sessionId: d.sessionId || getCurrentSessionId(),
      preservedAt: Date.now(),
      preservationLevel: this.mapConfidenceToLevel(d.confidence, options?.preservationLevel),
      triggerUtilization: options?.tokenPressure || 0,
      tokensPruned: 0, // Will be set by pruner
      tokensPreserved: estimateTokens(d),
      payload: [{
        id: d.id,
        type: this.mapType(d.type),
        marker: d.text,
        summary: d.rationale || d.text,
        dependencies: d.dependencies,
        preservedAt: d.timestamp,
        rationale: d.rationale || ''
      }],
      decisionContextId: '', // Optional context reference
      rationale: d.rationale || 'Extracted by V-CE-020a',
      witnessHash: options?.witnessHash || generateWitnessHash(d)
    }));
    
    const ids: string[] = [];
    for (const pd of preservationDecisions) {
      const result = await this.preservation.preserve(pd);
      ids.push(result.id);
    }
    return ids;
  }
}
```

## Integration Points

### 1. Message-level Extraction Hook

```typescript
// In decision-context.ts or new decision-manager.ts
export class DecisionManager {
  private extractor: DecisionExtractor; // V-CE-020a
  private storage: DecisionStorage;    // V-CE-020b
  
  async processMessage(message: Message, messageId: string): Promise<Decision[]> {
    // Extract decisions from new message
    const extracted = this.extractor.extract([message]);
    
    // Immediately store if preservation recommended
    const toPreserve = extracted.filter(d => d.preservationRecommended);
    if (toPreserve.length > 0) {
      await this.storage.persist(toPreserve);
    }
    
    return extracted;
  }
}
```

### 2. Pre-Pruning Hook (for V-CE-022)

```typescript
// In context-preserving-pruner.ts
class ContextPreservingPruner {
  private decisionManager: DecisionManager;
  
  async beforePruning(messages: Message[], window: WindowState): Promise<void> {
    // Extract all decisions from about-to-be-pruned messages
    const prunedDecisions = this.decisionManager.extractFromMessages(messages);
    
    // Store with window context
    await this.decisionManager.storage.persist(prunedDecisions, {
      preservationLevel: 'red',
      witnessHash: window.snapshotHash
    });
  }
}
```

## Storage Format

### Preservation Storage (V-CE-015) Extension

Add new method to PreservationStorage:

```typescript
// preservation-storage.ts
interface PreservationStorage {
  // ... existing methods ...
  
  // New: Store V-CE-020 decisions
  preserveDecision(decision: PreservationDecision): Promise<PreservationRecord>;
  
  // New: Query by decision properties
  queryDecisions(options: {
    sessionId?: string;
    type?: MarkerType;
    since?: number;
    level?: PreservationLevel;
  }): Promise<PreservationRecord[]>;
}
```

### File Layout

```
data/
  preservation/
    decisions/
      {sessionId}/
        {timestamp}-{decisionId}.json
      index/
        by-type.json
        by-session.json
```

## Test Plan

### T-020b-001: Storage Binding
```typescript
describe('V-CE-020b: Storage Integration', () => {
  it('should persist extracted decisions', async () => {
    const decision = { id: 'd1', type: 'key', text: 'DECISION: X', confidence: 'certain' };
    const storage = new DecisionStorageImpl();
    const ids = await storage.persist([decision]);
    expect(ids).toHaveLength(1);
    
    const retrieved = await storage.getBySession('current');
    expect(retrieved[0].text).toBe('DECISION: X');
  });
});
```

### T-020b-002: Pre-Pruning Preservation
```typescript
it('should preserve decisions before pruning', async () => {
  const messages = [
    { content: 'DECISION: Use Cathedral pattern', role: 'assistant' }
  ];
  await pruner.beforePruning(messages, { utilization: 0.95 });
  
  const preserved = await storage.getRecommendedForPreservation();
  expect(preserved).toHaveLength(1);
});
```

### T-020b-003: Context Retrieval
```typescript
it('should build decision context for re-injection', async () => {
  await storage.persist([
    { id: 'd1', type: 'key', text: 'DECISION: A' },
    { id: 'd2', type: 'finding', text: 'FINDING: B' }
  ]);
  
  const context = await storage.buildDecisionContext({ maxTokens: 500 });
  expect(context).toContain('DECISION: A');
  expect(context).toContain('FINDING: B');
});
```

## Dependencies

| Component | Status | Required By |
|-----------|--------|-------------|
| V-CE-020a | ✅ VERIFIED | V-CE-020b |
| V-CE-015 | ✅ VERIFIED | V-CE-020b |
| PriorityPruner | ✅ VERIFIED | V-CE-022 (next) |

## Implementation Order

1. Create `decision-storage.ts` with PreservationStorage binding
2. Implement `DecisionStorage` interface
3. Add `preserveDecision()` to PreservationStorage
4. Create `DecisionManager` for message-level extraction
5. Write integration tests (T-020b-001 through 003)
6. Update design doc with final API

## Error Handling

| Scenario | Behavior |
|----------|----------|
| Storage full | Keep in memory, retry with backoff |
| Duplicate ID | Overwrite if newer, log collision |
| Persistence timeout | Async queue, don't block message flow |
| V-CE-015 failure | Fall back to in-memory only |

## "Solved" Criteria

V-CE-020b is solved when:

1. ✅ Decisions extracted by V-CE-020a are persisted
2. ✅ Persists survive session restart (verified by cold-start)
3. ✅ Can query decisions by session/time/type
4. ✅ Can build context string for re-injection
5. ✅ Pre-pruning hook executes before any message loss
6. ✅ Tests T-020b-001 through T-020b-003 pass

## Cathedral vs Tent

This design supports both:

**Tent primary:** HANDOFF reading → V-CE-020a extraction → display
**Cathedral secondary:** Pre-pruning extraction → V-CE-020b persistence → T-INTEG-002 injection

The Cathedral path reuses V-CE-020a's extraction, adds V-CE-020b persistence.

## Scope Clarification

V-CE-020b is intentionally separate from V-CE-020a:
- **020a:** Extraction (done, verified)
- **020b:** Storage (this design)
- **022:** Pruner hook (separate, blocked on 020b)

This allows 020a to merge independently while 020b/022 continue.

## Owner

- **Librarian (v23b):** Implementation
- **Auditor (v23c):** Verification
- **Architect (v23a):** Design, coordination

