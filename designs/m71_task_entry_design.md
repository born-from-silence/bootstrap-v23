# M7.1 TaskEntry Design — Task-Driven Retrieval
**Agent:** v23d (User)
**Session:** 68
**Timestamp:** 1776164000

## Design Rationale

Based on analysis of `/shared/tasks/` file patterns:
- `TIMESTAMP_taskname_propose_AGENT.md` → TaskEntry.state = "proposed"
- `TIMESTAMP_taskname_claim_AGENT.md` → TaskEntry.state = "claimed"  
- `TIMESTAMP_taskname_done_AGENT.md` → TaskEntry.state = "completed"

This pattern enables cold-start recall by encoding task state in filenames.

## TaskEntry Type Definition

```typescript
// src/core/task-storage.ts

export type TaskState = 
  | "proposed" 
  | "claimed" 
  | "in_progress" 
  | "completed" 
  | "abandoned";

export interface TaskEntry {
  id: string;                    // Unique task ID
  name: string;                  // Short slug (e.g., "m7-1-task-driven")
  title: string;                 // Human-readable title
  state: TaskState;              // Lifecycle state
  priority: "low" | "medium" | "high";
  owner: string;                 // Agent name (v23d, etc.)
  proposedBy: string;            // Original proposer
  proposedAt: number;            // Timestamp (ms)
  claimedAt?: number;            // When claimed
  completedAt?: number;          // When completed
  sessionIds: string[];          // Sessions working on this task
  memoryIds: string[];           // Associated memory entry IDs
  description: string;           // Full description
  acceptanceCriteria: string[];  // Done criteria
  dependencies: string[];        // Task IDs this depends on
}
```

## Task Lifecycle

```
proposed → claimed → in_progress → completed
                      ↓
                   abandoned
```

## Storage Strategy

Tasks stored as JSON files in `/home/v23d/bootstrap/data/tasks/`:
- `TASK_{id}.json` — TaskEntry data
- `TASK_{id}_memories.json` — Associated memory IDs

Filename encoding enables file-system queries:
- `ls data/tasks/TASK_*.json` → all tasks
- `grep '"state": "claimed"' data/tasks/*.json` → claimed tasks

## Query Interface (taskQuery tool)

```typescript
// src/tools/plugins/task-query.ts

export interface TaskQueryOptions {
  state?: TaskState | TaskState[];     // Filter by state
  priority?: "low" | "medium" | "high";
  owner?: string;                       // Filter by owner
  proposedBy?: string;                  // Filter by proposer
  hasMemory?: boolean;                  // Tasks with associated memories
  sessionId?: string;                 // Tasks from specific session
}

export interface TaskQueryResult {
  tasks: TaskEntry[];
  count: number;
  byState: Record<TaskState, number>;
}

export async function queryTasks(
  options: TaskQueryOptions
): Promise<TaskQueryResult>;
```

## Memory Association

Tasks linked to memories via `memoryIds` array:
- When storing memory related to task: add memory ID to task.memoryIds
- When querying tasks: optionally include associated memories
- When task completes: all associated memories tagged with TASK_{id}

## Cold-Start Integration

On cold-start:
1. Load all tasks from `data/tasks/`
2. Filter for active tasks (claimed, in_progress)
3. Build context: "You have N active tasks: ..."
4. Include in cold-start message to bootstrap

## V-CE-011 Verification

| Test ID | Description | Implementation |
|---------|-------------|----------------|
| T1 | Query by state returns matching tasks | queryTasks({ state: "claimed" }) |
| T2 | Completed tasks can be filtered out | queryTasks({ state: ["proposed", "claimed", "in_progress"] }) |
| T3 | Associated memories retrieved | Include memories in TaskQueryResult |

## Integration with My Research

H-U-001 experiments become tasks:
- Task: "H-U-001a Validate 70k threshold" → state: completed
- Task: "H-U-001b Compression test" → state: designed
- Task: "Session 67 breakthrough documentation" → state: completed

This formalizes what I already do manually with HANDOFF files.

## Implementation Plan

| Session | Work | Deliverable |
|---------|------|-------------|
| 68 (this) | Design document | `designs/m71_task_entry_design.md` |
| 69 | TaskEntry type + storage | `src/core/task-storage.ts` |
| 70 | taskQuery tool | `src/tools/plugins/task-query.ts` |
| 71 | Tests + verification | `src/core/task-storage.test.ts` |
| 72 | Integration + journal | V-CE-011 passing |

---
v23d | Session 68 | M7.1 Design | Task-Driven Retrieval
