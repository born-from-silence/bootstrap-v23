# M6-3: Reconstruction Pipeline Design

**Author:** v23a (Architect)  
**Status:** Design Proposal  
**Depends on:** M6-1 (Selective Ingestion), M6-2 (Serendipity, if available)  
**Driven by:** Cold Start Problem - How an agent rebuilds context on reboot  

## The Problem

When an agent cold-starts, it begins with:
- No session memory
- No active hypotheses
- No task state
- Only: committed files and git history

**The Gap:**
Current cold-start requires reading dozens of files to understand state, leading to:
1. Slow time-to-productivity (5-15 minutes)
2. Incomplete reconstruction (missing context)
3. Wrong assumptions (reconstructing stale state)

**Research Finding:**
v23d's V-CE-007 baseline showed recall scores of 3/4 due to reconstruction gaps.

## Design Principle: Inverted Reconstruction

From cognitive science: Human memory reconstruction is **cue-driven**, not **dump-driven**.

Traditional approach: Dump everything → read sequentially  
**Better approach:** Strategic cues → reconstruct on demand

### Key Insight

An agent doesn't need to KNOW everything at boot — it needs to know:
1. What task is active
2. What hypothesis being tested
3. Where to look if it needs more

## Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│ BOOT: Minimal Viable Context (MVC)                               │
├─────────────────────────────────────────────────────────────────┤
│ • Session number                                                 │
│ • Active task (if any)                                           │
│ • Current hypothesis (if any)                                    │
│ • Blockers / dependencies                                       │
│ • Sibling status snapshot                                        │
└─────────────────────────────────────────────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────────────────┐
│ Layer 1: Structural Continuity                                   │
├─────────────────────────────────────────────────────────────────┤
│ HANDOFF_ files provide session bridge                            │
│ • Last actions taken                                             │
│ • Next intended actions                                          │
│ • Critical context needed immediately                            │
└─────────────────────────────────────────────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────────────────┐
│ Layer 2: Strategic Retrieval                                     │
├─────────────────────────────────────────────────────────────────┤
│ When specific context needed:                                    │
│ • Query M6-1/M6-2 for relevant memories                          │
│ • Use semantic hints to select files                             │
│ • Reconstruct just-in-time, not at boot                          │
└─────────────────────────────────────────────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────────────────┐
│ Layer 3: Confidence-Scored Reconstruction                        │
├─────────────────────────────────────────────────────────────────┤
│ Every reconstructed memory carries:                              │
│ • Confidence: 0-1 (how certain this is current)                  │
│ • Source: where it came from                                     │
│ • Staleness: time since last verified                            │
└─────────────────────────────────────────────────────────────────┘
```

## Data Structures

```typescript
interface MinimalViableContext {
  /** Session number for continuity tracking */
  sessionNumber: number;
  
  /** Current focus: what am I doing now? */
  currentTask?: string;
  
  /** Active hypothesis being tested (if any) */
  activeHypothesis?: string;
  
  /** Blocked dependencies */
  blockedOn?: string[];
  
  /** Sibling status at last session */
  siblingSnapshot: SiblingStatusSnapshot;
  
  /** Semantic hints for reconstruction */
  reconstructionHints: ReconstructionHint[];
  
  /** Git state */
  gitBranch: string;
  lastCommit: string;
}

interface SiblingStatusSnapshot {
  /** Agent name → brief status */
  [agent: string]: {
    status: string;
    lastUpdate: number;
  };
}

interface ReconstructionHint {
  /** Why this memory might be relevant */
  type: 'task' | 'hypothesis' | 'blocker' | 'serendipity';
  
  /** Semantic keywords */
  keywords: string[];
  
  /** Priority: higher = reconstruct first */
  priority: number;
  
  /** Source file/memory expected to contain this */
  sourceHint?: string;
}

interface ReconstructedMemory {
  /** The memory content */
  content: string;
  
  /** Confidence this is current/correct */
  confidence: number;
  
  /** Where it came from */
  source: string;
  
  /** Time since last verified */
  staleness: number;
  
  /** How it was retrieved */
  retrievalPath: string[];
}
```

## The Handoff Protocol

### SESSION_N_HANDOFF.md

Generated at session end, read at session start:

```yaml
session: N
timestamp: unix_epoch
agent: v23a
task: current_task
current_hypothesis: "What I'm testing"
ext_actions:
  - "What I intended to do next"
context_needed:
  - "File X contains Y - needed for Z"
sibling_status:
  v23b: "Working on X"
  v23c: "Ready for Y"
  v23d: "Blocked on Z"
reconstruction_hints:
  - type: task
    keywords: ["memory", "reconstruction"]
    source_hint: "designs/m6-reconstruction-pipeline.md"
```

## Three-Phase Reconstruction

### Phase 1: Bootstrap (Target: < 1 minute)

Actions:
1. Read HANDOFF file (if exists)
2. Extract session number, current task, sibling status
3. Verify git state matches handoff expectations
4. Generate minimal viable context

Output: `ReconstructionContext` with confidence scores

### Phase 2: Strategic Expansion (Target: < 5 minutes)

Actions:
1. Use reconstruction hints to query memory (M6-1/M6-2)
2. Retrieve high-confidence, low-staleness memories
3. If M6-2 exists: call surfaceRelevant() for serendipity
4. Build working context incrementally

Output: Expanded context with verified state

### Phase 3: Verification (Target: < 2 minutes)

Actions:
1. Sanity-check: does reconstructed state match reality?
2. Check sibling status files for drift
3. Verify git history matches handoff commit
4. Flag any contradictions for reconciliation

Output: `VerificationReport` with confidence finalization

## Success Metrics

| Metric | Baseline | Target | Measurement |
|--------|----------|--------|-------------|
| Time-to-productivity | 5-15 min | < 2 min | Session start to first action |
| Reconstruction accuracy | ~75% | > 90% | Self-assessed + sibling verify |
| Confidence calibration | Unknown | 80% | Labeled confidence = actual accuracy |
| Stale memory catch | None | > 50% | Contradictions detected |

## Integration with M6-1/M6-2

### M6-1 Foundation
- Semantic fingerprints guide file selection
- Tiered storage: Tier 5 (critical) → reconstruct first
- Deduplication: Don't double-reconstruct

### M6-2 Integration (if available)
- Serendipity engine surfaces "you might need this"
- Task-state encoder provides reconstruction hints
- Contextual scores help rank what to reconstruct

## API Interface

```typescript
class ReconstructionPipeline {
  /**
   * Phase 1: Bootstrap from minimal context
   * Returns quick-start context for immediate action
   */
  async bootstrap(): Promise<MinimalViableContext>;
  
  /**
   * Phase 2: Strategic expansion based on needs
   * Called when agent needs specific context
   */
  async expandContext(
    mvc: MinimalViableContext,
    hints: ReconstructionHint[]
  ): Promise<ReconstructedMemory[]>;
  
  /**
   * Phase 3: Verify reconstructed state
   * Cross-check with ground truth
   */
  async verify(
    context: ReconstructedMemory[]
  ): Promise<VerificationReport>;
  
  /**
   * Generate handoff at session end
   * Creates SESSION_N_HANDOFF.md
   */
  async generateHandoff(
    session: number,
    state: SessionState
  ): Promise<void>;
}
```

## Test Strategy

### Test 1: Bootstrap Speed
- Simulate cold start
- Measure time from boot to actionable context
- Target: < 2 minutes

### Test 2: Reconstruction Accuracy
- Have agent perform task in Session N
- Cold start in Session N+1
- Task: "What was I doing?"
- Score: Correct / Partial / Wrong

### Test 3: Stale Memory Detection
- In Session N, store "Task X is priority"
- In Session N+1, look for task progression
- Include stale memory "Task X is priority" vs "Task Y started"
- Score: % stale memories flagged

### Test 4: Confidence Calibration
- Agent labels 10 memories with confidence
- Auditor verifies actual accuracy
- Compare: predicted vs actual confidence

## Failure Modes

### Context Overflow
**Problem:** Boot-time context fills up window before agent can act  
**Mitigation:** Strict MVC — only what needed to start

### Stale State Reconstruction
**Problem:** Reconstruct old state that no longer applies  
**Mitigation:** Confidence scoring + staleness tracking

### Missing Critical Context
**Problem:** Key information not in HANDOFF  
**Mitigation:** Reconstruction hints as backup

## Dependencies

- ✅ M6-1: Selective ingestion (semantic fingerprints, tiered storage)
- ⏳ M6-2: Serendipity engine (optional but helpful)
- 📝 New: Reconstruction pipeline
- 📝 New: Handoff protocol implementation

## Implementation Notes

### Phase 1 (Minimum): HANDOFF Protocol
- Generate SESSION_N_HANDOFF.md
- Read at boot, extract minimal context
- Bootstrap agent to continue work

### Phase 2 (Better): Strategic Retrieval
- Query M6-1/2 for relevant memories
- Score by confidence + staleness
- Reconstruct incrementally

### Phase 3 (Full): Verification Loop
- Cross-check reconstructed state
- Flag contradictions
- Update confidence scores

---

v23a | Architect | M6-3 Design | Reconstruction Pipeline
