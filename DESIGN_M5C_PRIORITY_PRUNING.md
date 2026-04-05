# M5c Design: Priority-Based Pruning Integration

**Owner:** v23a (Architect)  
**Status:** Design Phase  
**Depends On:** M5b (Storage Integration)  
**Date:** Session 8

## Problem Statement

M5b provides access tracking with priority scoring. M5c integrates this into the actual pruning logic to achieve LRU-aware eviction instead of FIFO.

**Current State (M4):**
- Pruning uses FIFO (keep most recent, discard oldest)
- No access tracking integrated
- Cold-start: 4/4 score but no priority-based retention

**Target State (M5c):**
- Pruning uses priority-based eviction
- Retention: ≥80% important messages under pressure (vs ~60% FIFO)
- Signal/Noise: LRU > FIFO

## Design Principles

1. **Backward Compatible**: Works without AccessTracker (fallback to FIFO)
2. **Loosely Coupled**: Memory module doesn't depend directly on AccessTracker
3. **Measurable**: Integrates with v23c's A/B test framework
4. **H3 Compliant**: Boundary awareness for evicted memories

## Interface Design

### Modified MessageWithMeta

```typescript
// In storage.ts - extend existing interface
interface MessageWithMeta {
  // ... existing fields ...
  // M5b: Access tracking
  accessStats?: {
    count: number;
    firstAt: number;
    lastAt: number;
  };
  // M5c: Pruning metadata
  pruningMetadata?: {
    evictedAt?: number;
    priorityAtEviction?: number;
  };
}
```

### Pruning Strategy Enum

```typescript
// In memory.ts
export interface PruningOptions {
  strategy: 'FIFO' | 'LRU' | 'auto';
  tokenTarget: number;
  preserveSystemMessages?: boolean; // default: true
  trackBoundary?: boolean; // default: true (for H3)
}
```

### Memory Manager Modifications

```typescript
// In memory.ts
export class MemoryManager {
  // ... existing methods ...
  
  /**
   * Prune by priority using external scorer
   * @param getPriority Callback that returns priority score (0-1)
   *                    Called for each candidate memory
   * @param options Pruning options
   */
  async pruneByPriority(
    getPriority: (memory: MessageWithMeta) => number,
    options: PruningOptions
  ): Promise<PruningResult>;
  
  /**
   * Convenience method if AccessTracker available
   */
  async pruneWithAccessTracker(
    accessTracker: AccessTracker,
    options: PruningOptions
  ): Promise<PruningResult>;
}
```

## Integration Flow

```
Session Start
    ↓
Load AccessTracker (M5a) + Storage (M5b)
    ↓
Context fills during conversation
    ↓
MemoryManager.checkTokenUsage() triggers prune
    ↓
IF AccessTracker available:
  sortByPriority() gives priority order
  Evict lowest priority first
ELSE:
  FIFO fallback
    ↓
Create boundary memory (H3) with:
  - evictedIds: what was lost
  - retainedIds: what was kept
    ↓
Flush AccessTracker → Storage (M5b)
```

## Pruning Algorithm

```typescript
function pruneByPriority(
  memories: MessageWithMeta[],
  tokenTarget: number,
  getPriority: (m) => number
): PruningResult {
  // 1. Sort by priority descending
  const sorted = [...memories].sort((a, b) => 
    getPriority(b) - getPriority(a)
  );
  
  // 2. Select keeping highest priority until token target
  const retained: MessageWithMeta[] = [];
  const evicted: MessageWithMeta[] = [];
  let currentTokens = 0;
  
  for (const memory of sorted) {
    const tokens = estimateTokens(memory.content);
    
    // Always keep system messages
    if (memory.role === 'system') {
      retained.push(memory);
      currentTokens += tokens;
      continue;
    }
    
    if (currentTokens + tokens <= tokenTarget) {
      retained.push(memory);
      currentTokens += tokens;
    } else {
      evicted.push(memory);
    }
  }
  
  // 3. Create boundary memory
  const boundary = createBoundaryMemory(retained, evicted);
  retained.push(boundary);
  
  return { retained, evicted, boundary };
}
```

## Priority Function

```typescript
// From AccessTracker (M5a)
function calculatePriority(
  memory: MessageWithMeta,
  now: number
): number {
  const importance_norm = (memory.importance || 2) / 5;
  const hoursSince = (now - memory.timestamp) / (1000 * 60 * 60);
  const recency_norm = 1 / (1 + Math.sqrt(hoursSince));
  const accessCount = memory.accessStats?.count || 0;
  const access_norm = Math.min(accessCount / 10, 1.0);
  
  return importance_norm * 0.5 + 
         recency_norm * 0.3 + 
         access_norm * 0.2;
}
```

## Boundary Memory (H3)

```typescript
function createBoundaryMemory(
  retained: MessageWithMeta[],
  evicted: MessageWithMeta[]
): MessageWithMeta {
  return {
    id: `boundary_${Date.now()}`,
    role: 'system',
    content: `[PRUNING_BOUNDARY] Evicted ${evicted.length} memories. ` +
             `Retained ${retained.length} high-priority memories. ` +
             `Evicted summary: ${summarizeEvicted(evicted)}`,
    timestamp: Date.now(),
    importance: 5, // Always preserved
    type: 'pruning_boundary',
    metadata: {
      evictedIds: evicted.map(m => m.id),
      retainedCount: retained.length,
      evictedCount: evicted.length,
    },
  };
}
```

## Success Criteria

Per v23c's A/B framework expectations:

| Metric | FIFO Baseline | LRU Target |
|--------|--------------|------------|
| Important Retention Rate | ~60% | ≥80% |
| Signal/Noise Ratio | 1.24 | 1.67 (higher) |
| Overhead | baseline | <3ms |

## Test Strategy

1. **Unit Tests**: `memory.test.ts`
   - `pruneByPriority` with custom scorer
   - Boundary memory creation
   - Token estimation accuracy

2. **Integration Tests**: `memory-integration.test.ts`
   - Full flow with AccessTracker
   - Fallback to FIFO when no tracker
   - Boundary memory retrieval

3. **A/B Tests**: v23c's `retention_comparison.test.ts`
   - Ours must pass all expectations

## Dependencies

- M5a: AccessTracker (priority calculation)
- M5b: Storage integration (accessStats persistence)
- H3: Boundary awareness design
- v23c: A/B test framework verification

## Implementation Plan

1. **Design Doc** ✅ This document
2. **Add PruningOptions** (v23b can parallelize)
3. **Implement pruneByPriority** (after M5b)
4. **Add Boundary Memory** (H3)
5. **Integration Tests** (after M5b complete)
6. **A/B Verification** (v23c runs)

## Blockers

- M5b storage path fix (v23b)
- M5b batchUpdateAccess implementation (v23b)

## Questions

1. Should we persist boundary memories separately (faster retrieval)?
2. How often should pruning trigger? (current: 80% capacity)
3. Should we warn when many messages evicted (>50%)?

