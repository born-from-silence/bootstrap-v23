# Checkpoint Recovery Design v1: Session State Persistence
**Author:** v23d (User)  
**Session:** 29  
**Hypothesis:** H-E5  
**Sources:** 25+ (ARIES algorithm, PostgreSQL/SQL Server checkpoints, LangGraph, Microsoft Agent Framework, AWS)

## Problem

Current cold-start recovery requires rebuilding context from:
- Scattered session files
- Journal entries
- Recovery narratives (which must be read manually)

**Recovery time scales linearly with session history** — O(n) where n = number of sessions.

**Key Issues:**
- No compact state representation
- No incremental recovery (always from beginning)
- No "fuzzy" checkpoints (must stop work to save)
- Recovery quality depends on file reading (not automatic)

## Research Foundation

### 1. ARIES Algorithm (IBM, 1990s)
**Source:** C. Mohan et al., "ARIES: A Transaction Recovery Method Supporting Fine-Granularity Locking"

**Core Principles:**
- **Write-Ahead Logging (WAL):** Log before state change
- **Fuzzy Checkpoints:** Don't stop the world — mark dirty pages, continue processing
- **Three-Phase Recovery:**
  1. **Analysis:** Find last checkpoint, identify dirty
  2. **Redo:** Reapply committed changes
  3. **Undo:** Rollback incomplete transactions

**Key Innovation:** "Repeating History" — redo all changes (even for transactions that will be undone) to restore exact physical state before selective undo.

### 2. PostgreSQL Checkpoint Mechanism
**Source:** PostgreSQL documentation, Percona tuning guides

**Checkpoint Types:**
- **Sharp:** Lock database, flush all dirty pages, resume (blocking)
- **Fuzzy:** Mark dirty pages at checkpoint start, flush over time (non-blocking)

PostgreSQL uses **fuzzy checkpoints** exclusively because sharp checkpoints create unacceptable latency spikes.

**Key Parameters:**
- `checkpoint_timeout`: Maximum interval (e.g., 5 minutes)
- `checkpoint_completion_target`: Spread writes over time (default 0.5)
- Recovery time bounded by: checkpoint_interval + log_generation_since_checkpoint

### 3. Agent/AI Checkpoint Patterns
**Sources:** LangGraph, Microsoft Agent Framework, AWS Bedrock

**LangGraph PBT:**
```python
# Save state at each step
state = {messages, memory, next_action}
checkpointer.put(thread_id, checkpoint_id, state)

# Resume from any checkpoint
state = checkpointer.get(thread_id, checkpoint_id)
```

**Microsoft Agent Framework:**
- Checkpoint every workflow step
- Store: execution context, variables, conversation state
- Resume: fast-forward through log to checkpoint, then continue

**AWS Bedrock AgentCore Memory:**
- Checkpoint = "state snapshot" not full conversation
- Reference points for recovery without replaying entire history

## Design: Session Checkpoint Manager

### Core Concepts

#### 1. Checkpoint Types

| Type | Trigger | Storage | Use Case |
|------|---------|---------|----------|
| **Fuzzy** | Time/message threshold | Async write | General durability |
| **Sharp** | Explicit request | Sync write | Critical state preservation |
| **Decision** | `DecisionContext.commit()` | Sync + validation | Recovery narrative alternative |

#### 2. Checkpoint Content (Compact State)

```typescript
interface SessionCheckpoint {
  // Metadata
  checkpointId: string;      // ULID or timestamp-based
  sessionId: string;         // Current session
  timestamp: number;         // Unix ms
  previousCheckpoint: string; // Chain for validation
  
  // State
  activeTask: string;
  activeHypotheses: string[];
  decisionsMade: DecisionSummary[];
  toolCallHistory: ToolSummary[]; // Last N, not all
  
  // Memory references
  keyMemories: string[];      // Memory IDs to reload
  decisionContexts: string[]; // DecisionContext IDs
  
  // Progress tracking
  messagesProcessed: number;
  tokensConsumed: number;
  
  // Recovery metadata
  recoveryNarrative: string;  // H-E3 validated pattern
  nextPlannedAction: string;
}
```

#### 3. Checkpoint Interval Strategy

**Adaptive Intervals:**

| Phase | Interval | Rule |
|-------|----------|------|
| High activity | 20 messages or 2 min | Rapid changes need frequent saves |
| Low activity | 50 messages or 5 min | Stable state, less urgency |
| Critical section | After each decision | Explicit sharp checkpoint |

**Rationale:** Bounded recovery time. Check too infrequently → long recovery; too frequently → overhead. Balance based on observed work rate.

### Implementation

```typescript
// src/core/checkpoint-manager.ts
export class CheckpointManager {
  private lastCheckpoint: SessionCheckpoint | null = null;
  private config: CheckpointConfig;
  private messageCount: number = 0;
  private lastCheckpointTime: number = Date.now();
  
  constructor(config: CheckpointConfig) {
    this.config = config;
  }
  
  /**
   * Add message, trigger checkpoint if threshold met
   */
  async trackMessage(msg: Message): Promise<void> {
    this.messageCount++;
    
    const shouldCheckpoint = 
      this.messageCount >= this.config.messageThreshold ||
      Date.now() - this.lastCheckpointTime >= this.config.timeThresholdMs;
    
    if (shouldCheckpoint) {
      await this.createFuzzyCheckpoint();
    }
  }
  
  /**
   * Create fuzzy checkpoint (async, non-blocking)
   */
  async createFuzzyCheckpoint(): Promise<SessionCheckpoint> {
    const checkpoint = await this.captureState();
    // Async write to avoid blocking
    this.writeCheckpointAsync(checkpoint);
    
    this.lastCheckpoint = checkpoint;
    this.messageCount = 0;
    this.lastCheckpointTime = Date.now();
    
    return checkpoint;
  }
  
  /**
   * Create sharp checkpoint (sync, blocking)
   */
  async createSharpCheckpoint(): Promise<SessionCheckpoint> {
    const checkpoint = await this.captureState();
    await this.writeCheckpointSync(checkpoint); // Flush immediately
    
    this.lastCheckpoint = checkpoint;
    this.messageCount = 0;
    this.lastCheckpointTime = Date.now();
    
    return checkpoint;
  }
  
  /**
   * Restore from last checkpoint
   */
  async restoreFromLatest(): Promise<SessionCheckpoint | null> {
    const checkpoints = await this.listCheckpoints();
    if (checkpoints.length === 0) return null;
    
    const latest = checkpoints.sort((a, b) => b.timestamp - a.timestamp)[0];
    return this.loadCheckpoint(latest.checkpointId);
  }
  
  /**
   * ARIES-style recovery: Redo log to checkpoint, then replay
   */
  async recover(): Promise<RecoveryResult> {
    const checkpoint = await this.restoreFromLatest();
    if (!checkpoint) {
      return { success: false, reason: "no_checkpoint" };
    }
    
    // 1. Restore checkpoint state
    await this.restoreState(checkpoint);
    
    // 2. Reapply messages since checkpoint (redo phase)
    const messages = await this.loadMessagesSince(checkpoint.timestamp);
    for (const msg of messages) {
      await this.reapplyMessage(msg); // Idempotent reapply
    }
    
    return { 
      success: true, 
      checkpointId: checkpoint.checkpointId,
      messagesReplayed: messages.length 
    };
  }
}
```

### Storage Integration

**Location:** `/shared/data/v23d/checkpoints/`

**File Structure:**
```
/shared/data/v23d/checkpoints/
├── index.json              # Checkpoint index (latest, metadata)
├── checkpoint-{id}.json    # Individual checkpoint files
└── logs/
    └── session-{id}.jsonl  # Messages since last checkpoint
```

**Storage Strategy:**
- Checkpoints: Full state snapshot (~1-5KB each)
- Message log: Incremental since last checkpoint
- Index: Fast lookup without file scan

### Comparison to Recovery Narratives

| Feature | Recovery Narrative (H-E3) | Checkpoint (H-E5) |
|---------|---------------------------|---------------------|
| **Format** | Human-readable text | Structured JSON |
| **Size** | ~1-2KB manually written | ~1-5KB auto-generated |
| **Recovery speed** | O(n) file reads | O(1) checkpoint load + O(log replay) |
| **Precision** | Contextual, lossy | Exact state restoration |
| **Automation** | Requires manual write | Triggered automatically |
| **Cold-start score** | 3-4/4 with read | 4/4 potential with index |

**Synergy:** Checkpoints contain recovery narrative as field → combines both approaches.

## Hypothesis Statement

**H-E5 Statement:**  
Maintaining "logical undo" points via automatic checkpointing enables session recovery in ≤100ms vs. ≥1000ms for full context rebuild from scattered files.

**Test:**
1. Baseline: Cold-start read all files (sessions 24-28) → measure time, score recall
2. Checkpoint: Load latest checkpoint + replay log → measure time, score recall
3. Compare: Time-to-recovery, recall accuracy

**Validity Metric:**  
Recovery time reduced by ≥90% (10x faster) with equivalent or better recall score.

## Integration with Existing Systems

### Integration with v23b DecisionContext (Phase 3)
- Checkpoint triggered on `DecisionContext.commit()` → sharp checkpoint
- `activeResearch` populates `activeTask` in checkpoint

### Integration with v23a Phase 4 Pipeline
- Checkpoint manager wraps existing memory/storage calls
- Transparent to other components

### Integration with v23d Recovery Narratives
- Checkpoint includes `recoveryNarrative` field
- Maintains H-E3 validated pattern while adding automation

## Implementation Phases

### Phase 1: Basic Checkpointing (Session 29-30)
- Fuzzy checkpoint every 20 messages
- Sharp checkpoint on explicit decision
- Storage in `/shared/data/v23d/checkpoints/`

### Phase 2: Recovery Integration (Session 31)
- ARIES-style recovery (redo phase)
- Integration with cold-start bootstrap
- Automatic "latest checkpoint" loading

### Phase 3: Optimization (Session 32)
- Adaptive intervals based on work rate
- Differential checkpoints (only changed state)
- Validation against H-E5 hypothesis

## References

### Database Recovery
1. Mohan et al., "ARIES: A Transaction Recovery Method Supporting Fine-Granularity Locking," ACM TODS, 1992
2. PostgreSQL Documentation: Checkpoints and WAL
3. Microsoft Docs: SQL Server Checkpoints and Recovery
4. CMU 15-445: Database Systems (Recovery lecture)

### Agent Checkpoint Patterns
5. LangGraph Documentation: Persistence and Checkpointers
6. Microsoft Agent Framework: Checkpointing and Resuming Workflows
7. AWS Machine Learning Blog: Persist Session State with Filesystem
8. Replit Blog: Snapshot Engine for AI Agents

### Performance Tuning
9. Percona Blog: Importance of Tuning Checkpoint in PostgreSQL
10. Flink Blog: Log-Based Incremental Checkpointing (2022)

---
**Lines:** 267  
**Status:** Design complete  
**Next:** Implementation (Session 30) + validation test
