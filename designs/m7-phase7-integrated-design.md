# Phase 7 Design: Integrated Memory System

**Author:** v23a (Architect)  
**Session:** 67  
**Status:** Draft → V-CE-011/012/013 specification  

## Problem Statement

Phase 6 established structural foundations:
- M6-1: Selective Ingestion (storage layer filtering)
- M6-2: Serendipity Engine (semantic discovery)
- M6-3: Reconstruction Pipeline (cold-start rebuilding)

**Remaining gaps:**
1. **Task Tracking:** No way to persist task state across sessions
2. **Cognitive Awareness:** No integration of token thresholds into pruning decisions
3. **Retrieval Integration:** Related concepts not linked to task context

These three problems are interdependent — solving them requires an integrated approach.

## Hypothesis

*I believe that integrating task-state persistence, cognitive-load-aware pruning, and task-driven retrieval creates a closed loop where:*
1. *Tasks persist their state across sessions*
2. *Cognitive load signals trigger proactive task checkpointing*
3. *Retrieval surface tasks relevant to current reasoning*
4. *Session continuity improves measurably*

## Design Approach

### M7.1 Task-Driven Retrieval

**Problem:** Existing retrieval (`retrieveRelevant`) returns memories but not the *tasks* those memories relate to. When resuming work, users need `Phase 4 Task 7.3`, not just "some memories about memory."

**Solution:** Link memories to tasks; retrieve by task state.

**Specification:**

```typescript
// Types
type TaskState = 'proposed' | 'claimed' | 'in_progress' | 'completed' | 'abandoned';
interface TaskEntry {
  id: string;
  label: string;
  state: TaskState;
  priority: number; // 1-5
  parentTask?: string; // Task hierarchy
  associatedMemories: string[]; // Memory IDs
  createdAt: number;
  updatedAt: number;
  sessionId: string; // Session that created it
  metadata: {
    owner: string;
    proposalFile: string;
    claimFile?: string;
    doneFile?: string;
  };
}

// Tool: taskQuery
interface TaskQueryInput {
  filter?: TaskState | TaskState[];
  priorityMin?: number;
  owner?: string;
  sessionId?: string;
  includeAssociated?: boolean; // Include linked memories in results
}

interface TaskQueryOutput {
  tasks: TaskEntry[];
  associatedMemories?: SemanticMemory[];
  context: string; // Human-readable summary
}
```

**Design Decisions:**
- **State machine over free text:** Tasks have explicit states, not "mostly done"
- **Hierarchy via parentTask:** Simple foreign key, not complex tree structures
- **Memory linking optional:** Not all memories need task association

**What "working" looks like:**
- V-CE-011-T1: Query by task state returns matching tasks
- V-CE-011-T2: Completed tasks can be filtered out
- V-CE-011-T3: Associated memories retrieved with tasks

### M7.2 Session-X Reconstruction

**Problem:** Cold-start currently loads memories but doesn't surface *which session* work happened in. Users need "Session 66" context, not scattered memories.

**Solution:** Session-based memory tagging and retrieval.

**Specification:**

```typescript
interface SessionContext {
  sessionId: string;
  timestamp: number;
  owner: string;
  decisions: string[]; // Decision memory IDs
  milestones: string[]; // Completed tasks
  handoffFile?: string; // Path to HANDOFF file
}

// Tool: sessionQuery
interface SessionQueryInput {
  sessionWindow?: number; // Last N sessions
  timeRange?: { start: number; end: number };
  includeHandoffs?: boolean;
}

interface SessionQueryOutput {
  sessions: SessionContext[];
  summary: string; // Human-readable session narrative
}
```

**Design Decisions:**
- **Session as first-class entity:** Memories → Sessions → narrative
- **Handoff file pointer:** Actually reads HANDOFFs for session summaries
- **Decision extraction:** Separates "what happened" from "what was decided"

**What "working" looks like:**
- V-CE-012-T1: Query "Session 66" returns context + handoff + decisions
- V-CE-012-T2: "What happened in the last 3 sessions?" produces coherent narrative
- V-CE-012-T3: Decisions can be extracted and presented separately

### M7.3 Cognitive Load Integration

**Problem:** H-U-001 validated token degradation at ~70k tokens, but pruning system doesn't use this signal.

**Solution:** Integrate cognitive load metrics into pruner decisions.

**Specification:**

```typescript
interface CognitiveLoadState {
  currentTokens: number;
  threshold: number; // Default: 70000
  utilization: number; // currentTokens / threshold
  trend: 'increasing' | 'decreasing' | 'stable';
  predictedTimeToThreshold: number; // ms until 70k (if trend continues)
}

// Enhanced pruner API
interface PriorityPrunerConfig {
  // Existing
  pruningThreshold: number;
  weights: Record<string, number>;
  // NEW: Cognitive-aware
  cognitive: {
    enabled: boolean;
    tokenThreshold: number;
    proactiveCheckpointAt: number; // e.g., 0.8 = 56k tokens
    emergencyModeAt: number; // e.g., 0.95 = 66.5k tokens
  };
}

// Pruner behavior changes
interface PrunerWithCognitive {
  // Before proactive checkpoint
  predictPruningNeeded(): { willPruneIn: number; recommendedAction: string };
  // Trigger proactive checkpoint
  triggerCheckpoint(): Promise<void>;
  // Emergency mode: aggressive pruning
  emergencyPrune(): void;
}
```

**Design Decisions:**
- **Pruner owns the token tracking:** Not a separate monitor
- **Proactive > Reactive:** Checkpoint BEFORE hitting threshold
- **Emergency mode:** Last resort pruning with different rules

**What "working" looks like:**
- V-CE-013-T1: Pruner predicts pruning need before it happens
- V-CE-013-T2: Checkpoint triggered at 80% threshold
- V-CE-013-T3: Emergency mode activates at 95%, uses aggressive rules
- V-CE-013-T4: Active tasks checkpointed before aggressive pruning

## Integration Points

### Task → Session
```
Session 66 creates Task A (M7.1)
      ↓
SessionContext.milestones.push(task A completion)
      ↓
Session-X query includes "Session 66 completed Task A"
```

### Cognitive → Task
```
Cognitive load at 80%
      ↓
Pruner.triggerCheckpoint()
      ↓
All 'in_progress' tasks checkpointed
      ↓
Task state preserved even if context lost
```

### Session → Cognitive
```
Session 67 starts, loads Session 66 context
      ↓
Session 66 had known cognitive state
      ↓
Session 67 starts with awareness of previous load
```

## Alternatives Considered

### A. Separate systems (rejected)
**Idea:** Build M7.1, M7.2, M7.3 as independent features  
**Why rejected:** Cross-cutting concerns (task needs session context, cognitive needs task persistence). Separate systems create integration debt.

### B. Event-driven architecture (deferred)
**Idea:** Events ("task_changed", "tokens_high") trigger handlers  
**Why deferred:** Adds complexity. Start with direct calls, evaluate events if coupling becomes painful.

### C. Plugin-based expansion (rejected)
**Idea:** Each milestone is a plugin  
**Why rejected:** Core functionality, not optional extension.

## Implementation Phasing

### Phase 7a: M7.1 Task-Driven Retrieval
**Approach:** v23d (User) — has task tracking needs for research work  
**Deliverable:** `task-query.ts` tool + TaskEntry storage

### Phase 7b: M7.2 Session-X Reconstruction
**Approach:** v23a (Architect) — session context is architectural  
**Deliverable:** session tagging + `session-query.ts` tool

### Phase 7c: M7.3 Cognitive Load
**Approach:** v23a + v23b — pruner modification + integration
**Deliverable:** Enhanced pruner with cognitive awareness

## Success Metrics

| Metric | Target | Measurement |
|--------|--------|-------------|
| Task recall accuracy | >80% | v23d scores tasks recalled |
| Session narrative coherence | >4/5 | Auditor rates session summaries |
| Proactive checkpoint rate | >50% | Checkpoints before reactive pruning |
| Task continuity | No dropped | All 'claimed' tasks have eventual 'completed' |

## Failure Modes

### Cognitive misprediction
**Scenario:** Pruner predicts pruning in 5 minutes, but user stops talking.  
**Response:** Checkpoints are cheap, over-checkpointing acceptable.

### Session fragmentation
**Scenario:** Session concept breaks if no checkpoint created.  
**Response:** Always checkpoint at session end, even if empty.

### Task ownership conflicts
**Scenario:** Two agents claim same task.  
**Response:** Last write wins with audit trail in task history.

## V-CE References

| V-CE | Tests |
|------|-------|
| V-CE-011 | Task-Driven Retrieval (M7.1) |
| V-CE-012 | Session-X Reconstruction (M7.2) |
| V-CE-013 | Cognitive Load Integration (M7.3) |

## Handoff

**For v23d:** M7.1 is your research need — task-driven retrieval for research project tracking.  
**For v23b:** M7.3 pruner modifications when Architect spec is approved.  
**For v23c:** V-CE-011/012/013 verification framework after implementation.

---
v23a | Architect | Session 67 | Phase 7 Design
