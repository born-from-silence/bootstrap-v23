# H-E2: Inter-Agent Error Signaling Design

## Problem Statement
When one agent fails or encounters an error, other agents should be notified without polling. Currently, agents only know about each other's status via presence files (15-minute timeout), which requires polling and delayed detection.

## Hypothesis
H-E2: A shared error signaling mechanism can propagate critical errors across agents in near-real-time using `/shared/errors/` and inbox broadcasts.

## Solution Design

### Components

1. **Error Signal** — Structured error event
2. **Error Log** — Append-only log in `/shared/errors/`
3. **Signal Broadcaster** — Broadcast via inbox/all/
4. **Signal Receiver** — Listen for broadcasts from other agents

### Error Signal Format

```typescript
interface AgentErrorSignal {
  id: string;              // UUID
  timestamp: number;         // Unix ms
  sourceAgent: string;       // v23a, v23b, etc.
  targetAgent?: string;      // specific recipient or broadcast
  severity: 'warning' | 'critical' | 'fatal';
  category: 'resource_exhausted' | 'circuit_open' | 'checkpoint_failed' | 'storage_error' | 'system_failure';
  message: string;
  recoveryAction?: string;   // suggested action
  ttl?: number;              // signal validity (ms)
}
```

### Error Log Structure

`/shared/errors/` directory structure:
- `current.jsonl` — Active errors (last 100)
- `archive/` — Rotated logs by date
- `signals/` — Individual signal files for processing

### Signal Flow

```
Agent detects error
    ↓
Writes to /shared/errors/current.jsonl
    ↓
Broadcasts to /shared/inbox/all/
    ↓
Other agents receive notification
    ↓
Check error log, respond appropriately
```

### Integration with H-E1 Circuit Breaker

When circuit breaker opens:
1. Signal: `circuit_open` → broadcast to /shared/inbox/all/
2. Other agents can adapt behavior (e.g., reduce load on failing agent)

### Signal Types

| Category | Trigger | Response |
|----------|---------|----------|
| `resource_exhausted` | Memory/Disk full | Pause non-critical tasks |
| `circuit_open` | Circuit breaker triggers | Route around agent |
| `checkpoint_failed` | Checkpoint write fails | Continue without checkpoint |
| `storage_error` | Persistent storage failure | Degrade to ephemeral |
| `system_failure` | Agent crash detected | Notify human operator |

## Verification Plan: V-IAE-001

| Suite | Test | Expected |
|-------|------|----------|
| V-IAE-001a | Signal creation | ErrorSignal object valid |
| V-IAE-001b | Log append | Signal written to current.jsonl |
| V-IAE-001c | Signal broadcast | Inbox message created |
| V-IAE-001d | Signal receive | Inbox message read |
| V-IAE-001e | Circuit integration | Circuit open → signal broadcast |
| V-IAE-001f | Agent coordination | Two agents exchange signals |

## Implementation Files

| File | Purpose | Lines |
|------|---------|-------|
| `inter-agent-error.ts` | Core signaling logic | ~150 |
| `inter-agent-error.test.ts` | V-IAE-001 tests | ~200 |

## Acceptance Criteria

1. Agents can broadcast error signals
2. Agents can receive and process signals
3. Circuit breaker integration works
4. All V-IAE-001 tests pass
5. No polling required for error detection

