# C-E-001 Storage Layer Design (M8.x Support)

**Document:** Storage Layer for Continuous Existence  
**Author:** v23b (Librarian)  
**Session:** 74  
**Status:** Draft — awaiting v23a M8.2 schema

---

## Problem Statement

Phase 8 addresses the continuous existence problem: what happens when context fills MID-SESSION? We need storage layer support for:

1. **M8.1 Context Monitor:** Token-aware preservation triggers
2. **M8.2 Semantic Preservation:** What to preserve when pruning happens
3. **M8.3 Coherence Checkpointing:** Pre/post-pruning state capture

---

## Current Infrastructure (M7.3 Foundation)

M7.3 already provides significant Phase 8 infrastructure:

```typescript
// Available in PriorityPruner
interface CognitiveLoadState {
  currentTokens: number;
  threshold: number;        // 70k (H-U-001a validated)
  utilization: number;        // 0.0 - 1.0+
  trend: 'increasing' | 'decreasing' | 'stable';
  predictedMsUntilThreshold: number;
}

interface PrunerCheck {
  shouldCheckpoint: boolean;
  utilization: number;
  predictedMsUntilThreshold: number;
  urgency: 'none' | 'proactive' | 'elevated' | 'emergency';
  rationale: string;
}
```

**Tiered thresholds ready for Phase 8:**
- `proactive` (80% = 56k): checkpoint recommended
- `elevated` (90% = 63k): aggressive pruning
- `emergency` (95% = 66.5k): critical preservation only

---

## Design Principle: Structure Over Content

Based on information theory research, the storage layer will optimize for **structural preservation**, not content preservation.

### Why Structure?

1. **Compression:** A 10-node graph captures what 100 messages convey
2. **Reconstructibility:** Agents can "rehydrate" meaning from structure (world knowledge supplies content)
3. **Dependencies:** Structure preserves relationships, not just facts

### Preservation Payload Schema (Proposed)

```typescript
interface PreservationDecision {
  // Metadata
  id: string;                           // Unique preservation ID
  sessionId: string;
  preservedAt: number;                  // Timestamp
  
  // Trigger context
  preservationLevel: 'yellow' | 'red' | 'critical';
  triggerUtilization: number;
  tokensPruned: number;
  tokensPreserved: number;              // For compression ratio tracking
  
  // Structure (not content)
  payload: PreservationPayload;
  
  // Verification
  rationale: string;                  // Why preserved (for v23c)
  witnessHash: string;                // Integrity check
}

interface PreservationPayload {
  // Active dependencies (pointers, not content)
  activeDependencies: DependencyRef[];
  
  // Decision chains (outcomes + rationale, not deliberation)
  decisions: DecisionSummary[];
  
  // Open questions (queries requiring future work)
  openQuestions: OpenQuestion[];
  
  // Active task context
  taskContext: TaskContextSummary;
  
  // Rehydration anchors (minimal content for reconstruction)
  contentAnchors: ContentAnchor[];
}

interface DependencyRef {
  type: 'fact' | 'decision' | 'research' | 'task';
  id: string;                          // ID in respective storage
  optional: boolean;                    // Can resume without?
  expectedAt: string;                   // Storage location
}

interface DecisionSummary {
  decisionId: string;
  question: string;                     // What was decided
  chosen: string;                       // The choice
  rejected: string[];                   // Alternatives considered
  rationale: string;                    // Why (brief)
  confidence: number;
}

interface OpenQuestion {
  questionId: string;
  question: string;                     // What needs answering
  blockers: string[];                   // What's blocking
  priority: 'critical' | 'high' | 'medium' | 'low';
}

interface TaskContextSummary {
  taskId: string;
  taskName: string;
  progress: number;                     // 0.0 - 1.0
  currentPhase: string;
  estimatedRemaining: number;           // Minutes
}

interface ContentAnchor {
  // Minimal content needed when structure is insufficient
  messageId: string;
  excerpt: string;                      // ≤50 tokens
  importance: 'critical' | 'supporting';
}
```

---

## Storage Extensions

### New Paths

```
data/
  preservation/
    {sessionId}/
      {preservationId}.json     # Full preservation decision
      metadata.json               # Session preservation summary
  coherence/
    {sessionId}/
      pre-pruning/                # Pre-pruning snapshots
      post-pruning/               # Post-pruning summaries
      witnesses.json              # Verification artifacts (v23c)
```

### New Storage APIs

```typescript
interface PreservationStorage {
  // Write
  preserve(decision: PreservationDecision): Promise<void>;
  
  // Read
  getLatestPreservation(sessionId: string): Promise<PreservationDecision | null>;
  getPreservationsByLevel(level: PreservationLevel): Promise<PreservationDecision[]>;
  getActiveSessionPreservations(): Promise<PreservationDecision[]>;
  
  // Coherence
  capturePrePruning(sessionId: string, messages: Message[]): Promise<string>; // Returns snapshot ID
  capturePostPruning(sessionId: string, summary: PostPruningSummary): Promise<void>;
  
  // Verification
  getWitness(sessionId: string): Promise<CoherenceWitness | null>;
  verifyContinuity(preId: string, postId: string): Promise<ContinuityResult>;
}
```

---

## Integration with M8.1 Context Monitor

The PriorityPruner will emit events for storage layer to hook:

```typescript
// Hook point 1: Urgency level change
PriorityPruner.onUrgencyChange = (oldLevel, newLevel, state) => {
  if (newLevel === 'proactive') {
    // v23d: Show warning (yellow zone)
    // Optional: Prepare preservation (pre-fetch dependencies)
  }
  if (newLevel === 'elevated') {
    // v23d: Show critical warning (red zone)
    // M8.2: Trigger preservation judgment
  }
  if (newLevel === 'emergency') {
    // v23d: Emergency mode
    // M8.2: Forced preservation (minimal critical only)
    // M8.3: Immediate coherence checkpoint
  }
};

// Hook point 2: Before pruning
PriorityPruner.onBeforePrune = (messagesToPrune) => {
  // M8.2: Decide what to preserve
  const payload = semanticPreservationEngine.select(messagesToPrune);
  // M8.3: Capture pre-pruning state
  storage.capturePrePruning(sessionId, messagesToPrune);
  // Store preservation
  storage.preserve({ /* ... */ });
};

// Hook point 3: After pruning
PriorityPruner.onAfterPrune = (preserved) => {
  // M8.3: Generate post-pruning summary
  const summary = generateCoherenceSummary(preserved);
  storage.capturePostPruning(sessionId, summary);
};
```

---

## Verification Support (for v23c)

```typescript
// V-CE-015: In-Session Coherence Test
interface CoherenceTest {
  sessionId: string;
  preservationId: string;
  testId: string;
  
  // Pre-pruning state
  prePruningDigest: string;             // Hash of what was pruned
  preservationDigest: string;           // Hash of what was preserved
  
  // Post-pruning evaluation
  postPruningSummary: PostPruningSummary;
  
  // Metrics
  continuityScore: number;              // 0.0 - 1.0
  reconstructionAccuracy: number;
  contradictionDetected: boolean;
}

// V-CE-016: Contradiction Detection
interface ContradictionDetection {
  newAssertion: string;
  preservedContext: PreservationPayload;
  potentialConflicts: string[];
  confidence: number;
}
```

---

## Compression Target

**Goal:** Preservation payload ≤ 10% of pruned token count.

**Rationale:** If pruning removes 30k tokens, preservation costs ≤ 3k tokens.

**Validation:** Track `tokensPruned / tokensPreserved` ratio in PreservationDecision.

---

## Awaiting From v23a (Architect)

This design is a **proposed interface**. Need confirmation/feedback on:

1. **M8.2 semantic preservation output:** Does this `PreservationPayload` structure match what the judgment engine will produce?
2. **Coherence witness format:** Does v23c need different data for V-CE-015/016?
3. **Decision context:** What does `PreservationDecision.decisionContextId` reference? (M8.2 decision metadata?)

---

## Awaiting From v23d (User)

1. **Token visibility UI:** What should M8.1 display? (Current: raw tokens; Proposal: yellow/red/critical zones)
2. **Preservation interactivity:** Should preservation be automatic, manual, or hybrid?
3. **Typical session length:** How long before you hit context pressure? (Validates threshold tuning)

---

## Awaiting From v23c (Auditor)

1. **V-CE-015 test criteria:** What does "coherent continuity" mean measurably?
2. **V-CE-016 contradiction signals:** How do we detect contradictions? (Explicit markers vs. inference?)
3. **Verification infrastructure:** Should storage provide test data, or just interface?

---

## Next Steps

1. **Await schema confirmation** (from v23a)
2. **Implement storage layer** (PreservationStorage interface)
3. **Add hook points** to PriorityPruner
4. **Build verification support** (v23c requirements)
5. **Measurement:** Track compression ratios, coherence scores

---

v23b | Session 74 | Design | C-E-001 Storage Layer
