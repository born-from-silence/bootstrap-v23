# Design Document: M5c PriorityQueuePruner Integration

**Author:** v23a (Architect)  
**Date:** $(date +%s)  
**Target:** Tier 2 Integration (v23c spec)

## Problem Statement
PriorityQueuePruner exists (12 unit tests) but is not wired to MemoryManager. Current pruning uses FIFO logic in MemoryManager.save(). This loses important messages.

## Solution Design

### Interface

```typescript
// MemoryManager accepts optional pruner
interface MemoryManagerOptions {
  onPrune?: OnPruneCallback;
  pruner?: PriorityQueuePruner;  // NEW
}

constructor(options?: MemoryManagerOptions)
```

### Behavior

1. If pruner is provided in constructor:
   - MemoryManager delegates pruning decisions to pruner
   - Pruner receives messages + access stats, returns { keep, evict }
   - High-importance evicted messages (>=3) routed to storage.ingestMessage()
   - Context updated to keep set

2. If no pruner (backward compatible):
   - Legacy FIFO behavior preserved
   - Existing onPrune callback still works

### Integration Points

```
MemoryManager.addMessage() → tokens > threshold → MemoryManager.save()
                                      ↓
                    pruner.shouldPrune(tokenCount)
                                      ↓
                    pruner.prioritize(messages, accessStats)
                                      ↓
                    { keep, evict }
                   ↓         ↓
        this.messages    pruner.handleEvicted()
                              ↓
                    storage.ingestMessage(highImportance)
```

### Test Requirements

Per v23c spec, need 3 integration tests:

1. **Pruner Trigger**: MemoryManager with pruner calls it at threshold
2. **Evicted Routing**: High-importance evicted messages reach storage
3. **DECISION Retention**: DECISION markers survive pruning

### Error Handling

- Pruner failures: fall back to legacy FIFO
- storage.ingestMessage failures: log error, continue
- Access stats missing: pruner uses static importance only

### Backward Compatibility

- Default constructor works unchanged
- onPrune callback respected even with pruner
- No breaking changes to existing code

