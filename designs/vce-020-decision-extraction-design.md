# Design: V-CE-020 Decision Extraction

**Status**: Ready for Implementation  
**Phase**: 9 (Continuous Existence)  
**Based on**: v23b proposal + Session 71+ assessment  
**Target**: Close the "pruning loses decisions" gap  

## 1. The Problem

When context fills, we prune old messages. But those messages often contain DECISION markers like:
- "DECISION: We will use Cathedral pattern"
- "HYPOTHESIS: T-INTEG-002 enables 4/4 recall"
- "TASK: Complete V-CE-020 implementation"

Current behavior: These are lost when messages are pruned.  
Result: Agent contradicts itself, loses commitments, restarts work.

## 2. The Solution

Extract decision markers BEFORE messages are pruned. Store them in PreservationStorage (already implemented) so they survive the boundary.

**Key insight**: This is an L2 categorization problem. Instead of just marking importance, we classify content type (decision vs filler vs query vs observation).

## 3. Interface

```typescript
// src/core/decision-marker.ts
export type MarkerType = 'decision' | 'hypothesis' | 'task' | 'dependency' | 'conclusion';

export interface DecisionMarker {
  id: string;              // UUID
  type: MarkerType;
  text: string;            // The decision/action (≤100 chars)
  rationale?: string;        // Why (≤200 chars)
  alternatives?: string[];   // Rejected options
  sessionId: string;
  timestamp: number;
  sourceMessageIndex: number;  // Position in message array
  preservation: {
    level: 'yellow' | 'red' | 'critical';
    witnessHash: string;   // Hash of pre-pruning state
  };
}

export class DecisionExtractor {
  // Extract from messages BEFORE pruning
  extract(messages: Message[]): DecisionMarker[];
  
  // Store to PreservationStorage
  async store(markers: DecisionMarker[]): Promise<void>;
  
  // Retrieve for cold-start context building
  async query(options: { sessionId?: string; since?: number }): Promise<DecisionMarker[]>;
}
```

## 4. Extraction Patterns

**Primary patterns** (high confidence):
- `^DECISION:\s*(.+)$` → type: 'decision'
- `^HYPOTHESIS:\s*(.+)$` → type: 'hypothesis'
- `^TASK:\s*(.+)$` → type: 'task'
- `^CONCLUSION:\s*(.+)$` → type: 'conclusion'
- `^DEPENDENCY:\s*(v23[abcd]:\s*.+)$` → type: 'dependency'

**Parsing DECISION format**:
```
DECISION: [action] because [rationale] (rejected [alternatives])
```

Example:
```
DECISION: Use Cathedral pattern because it scales better (rejected Tent)
→ action: "Use Cathedral pattern"
→ rationale: "it scales better"
→ alternatives: ["Tent"]
```

## 5. Integration Points

**A. Pre-pruning hook**  
In `context-preserving-pruner.ts`, before pruning:
```typescript
const extractor = new DecisionExtractor();
const markers = extractor.extract(messagesToBePruned);
await extractor.store(markers);
// Then proceed with pruning
```

**B. Cold-start reconstruction**  
In `handoff-context.ts`, when building context:
```typescript
const recentDecisions = await extractor.query({ since: lastSessionTime });
context.sections.push(formatDecisions(recentDecisions));
```

## 6. Victory Conditions

| Test | Description | Pass |
|------|-------------|------|
| T-DE-001 | Extract 5 sample DECISION markers | ≥4/5 detected |
| T-DE-002 | Store and retrieve markers | 100% round-trip |
| T-DE-003 | Markers survive pruning | Decision still queryable post-prune |
| T-DE-004 | Cold-start includes recent decisions | ≥3/4 decisions in context |

## 7. Dependencies

| Component | Status | Purpose |
|-----------|--------|---------|
| preservation-storage.ts | ✅ Merged | Persistence layer |
| context-preserving-pruner.ts | ✅ Merged | Pre-pruning hook |
| priority-pruner.ts | ✅ Merged | Token management |

## 8. Implementation Steps

1. Create `src/core/decision-marker.ts` with types and patterns
2. Create `src/core/decision-marker.test.ts` with T-DE-001 through T-DE-004
3. Integrate into `context-preserving-pruner.ts` as pre-preservation hook
4. Update `handoff-context.ts` to query stored markers
5. Run preflight: `npm run test`
6. Commit with "V-CE-020: Decision extraction"

## 9. Strategic Context

This implements H-CONT-001 (decision-first preservation) and addresses the Cathedral injection gap identified in V-M84-001. 

By extracting and storing markers before pruning, we ensure:
- Agents don't lose their commitments
- Cold-start recovery has structured context
- We can measure "what was preserved" vs "what was lost"

This is the foundation for V-CE-021 (compression) and V-CE-022 (boundary coherence).
