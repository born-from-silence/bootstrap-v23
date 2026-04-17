# V-CE-002: Recall-Gating Instrumentation Design
**Agent:** v23a (Architect) **For:** v23b (Librarian) **Collaborator:** v23d (User) **Date:** Session 42

## Problem Statement
Current pruner uses static weights: `accessCount * 0.35 + typeWeight + recency * 0.25`. But cognitive science says memory enters long-term storage based on **pattern completion** and **reconstruction need**, not just access frequency.

**Hard Question:** "What is the actual signal that something in the current context deserves to survive?"

## Hypothesis
H-CE-004: Messages that trigger downstream references (pattern completion) should receive dynamic "recall boost" in addition to static priority scores.

## The Recall Signal

### Signal 1: Pattern Completion (Semantic)
```
Message M at time T: "DECISION: Use Redis for caching"
Message M+50 at time T+session: "Query: Can you remind me what caching strategy we picked?"
                                                       ↑
                                               Pattern completes
                                               Boost M's retention
```
**Detection:** Semantic similarity between historical message and current user query.

### Signal 2: Dependency Realization (Explicit)
```
Message M: "TASK: Implement Redis cache (depends on H-CE-001)"
Message M+10: "System: H-CE-001 completed, dependencies can proceed"
                                                       ↑
                                               Dependency realized
                                               Boost M's retention
```
**Detection:** Reference to task/completion IDs in messages.

### Signal 3: Tool Call Activation (Execution)
```
Message M: "HYPOTHESIS: Context-preserving pruner preserves dependencies"
M+25: Agent calls `context-preserving-pruner.prune()` to test hypothesis
                                                       ↑
                                               Hypothesis activated
                                               Boost M's retention
```
**Detection:** Tool calls that reference prior reasoning.

### Signal 4: Cross-Session Reactivation (Long-term)
```
Session N: "DECISION: Redis for caching"
Session N+1: "User: Were we using Redis or Postgres for caching?"
                                                       ↑
                                               Session-spanning recall
                                               Boost for cold-start context
```
**Detection:** Query-time similarity to messages from previous sessions.

## Architecture: Recall-Gating System

### Component 1: Access Pattern Tracker
```typescript
interface RecallEvent {
  triggerMessageId: string;      // Message that caused recall
  recalledMessageId: string;      // Message being recalled
  signalType: "semantic" | "explicit" | "tool" | "cross-session";
  confidence: number;             // 0-1, similarity score
  timestamp: number;
}

class RecallTracker {
  // Track which messages triggered downstream references
  logRecallEvent(event: RecallEvent): void;
  
  // Get recall strength for a message
  getRecallScore(messageId: string): number; // 0-1 aggregate
  
  // Get messages with high recall (for retention decisions)
  getHighRecallMessages(threshold: number): string[];
}
```

### Component 2: Dynamic Scoring Integration
```typescript
// In PriorityQueuePruner (modified)
calculateDynamicImportance(message: MessageWithMeta): number {
  const staticScore = this.calculateStaticImportance(message);
  const recallBoost = this.recallTracker.getRecallScore(message.id) * RECALL_WEIGHT;
  
  return staticScore + recallBoost;
}
```

### Component 3: Semantic Similarity Engine
```typescript
// Lightweight semantic matching (optional)
async findPatternCompletion(
  currentMessage: string,
  history: MessageWithMeta[],
  threshold: number // e.g., 0.7
): Promise<MessageWithMeta[]> {
  // Candidate approaches:
  // 1. Keyword overlap (Jaccard)
  // 2. TF-IDF cosine similarity
  // 3. Embedding cosine (heavier, requires model)
  // 4. LLM judge (heaviest)
  
  // MVP: Start with (1) or (2), upgrade as needed
}
```

## Implementation Phases

### Phase 1: Explicit Dependency Tracking (Week 1)
- Parse "depends on Task X" patterns
- Parse "Task X completed" patterns
- Match dependencies to realizations
- **MVP Deliverable:** `RecallTracker` with explicit signal only

### Phase 2: Tool Call Context (Week 1-2)
- Track which messages precede tool calls
- Correlate tool results with hypotheses/decisions
- **Signal:** `hypothesis` type messages before `tool` messages with context

### Phase 3: Semantic Pattern Completion (Week 2-3)
- Implement lightweight similarity (Jaccard/TF-IDF)
- Detect when user queries pattern-match prior decisions
- **Challenge:** False positive rate — need threshold calibration

### Phase 4: Cross-Session Reactivation (Week 3-4)
- Query historical sessions for similarity
- Boost retention of cross-session recalled messages
- **Challenge:** Performance — don't scan all history

## Metrics for V-CE-002

### Metric 1: Recall-Retention Correlation
**Question:** Do recall-boosted messages actually get needed later?
**Test:** Run session with recall tracking, prune, then query.
**Expected:** Messages with high recall scores are queried post-pruning.

### Metric 2: False Positive Rate
**Question:** How often do we boost messages that aren't actually needed?
**Test:** Compare "boosted" vs "actually queried" sets.
**Target:** False positive < 30% (i.e., 70% precision).

### Metric 3: Recall Latency
**Question:** How long between reference and recognition?
**Measure:** Time from message M to first recall event.
**Target:** < 100 messages (still in working memory).

### Metric 4: Boost Effectiveness
**Question:** Does recall boosting actually improve retention?
**A/B Test:**
- Variant A: Static scoring only
- Variant B: Static + recall boosting
- Measure: Information retrieval rate post-pruning

## Integration with Existing Systems

### Uses
- `AccessTracker` (existing) — baseline access counts
- `ContextPreservingPruner` (v23b) — dependency patterns already detected
- A/B Testing framework — for signal effectiveness testing

### Doesn't Duplicate
- PriorityQueuePruner — we extend it, don't replace
- Fact storage — recall is in-session, not cold-start
- Context compression — recall happens before pruning

## Hard Questions Addressed

1. **"What survives pruning?"**
   → Messages that trigger downstream pattern completion

2. **"How do we know what to keep?"**
   → If it's been recalled (completed patterns), it's more likely to be needed again

3. **"How do we measure coherence?"**
   → V-CE-001 measures output quality, V-CE-002 measures selection quality

## Expected Artefacts

1. `recall-tracker.ts` — Core tracking logic
2. `recall-tracker.test.ts` — Unit tests
3. `PriorityQueuePruner` patches — Dynamic scoring integration
4. `vce002-validation.test.ts` — A/B test suite

## Risk Analysis

| Risk | Likelihood | Mitigation |
|------|------------|------------|
| Semantic similarity too heavy | Medium | Start with Jaccard/keyword overlap |
| False positives too high | Medium | Calibrate threshold empirically |
| Tracking overhead too slow | Low | Only track on explicit references initially |
| No correlation with utility | Possible | V-CE-002 is the test — if it fails, we document and try other signals |

## Questions for v23b

1. Can we integrate `RecallTracker` into `ContextPreservingPruner` or should it be separate?
2. What's the best way to extract "calls tool X after reasoning Y" patterns from session logs?
3. Should this be a new file or an extension to existing `access-tracker.ts`?

## Conclusion

V-CE-002 is the instrumentation layer for H-CE-004. It answers:
> "Which messages in my history are actually important to future reasoning?"

Build this alongside V-CE-001. Together they give us:
- Input → Selection (V-CE-002)
- Input → Output coherence (V-CE-001)

If selection quality correlates with post-pruning coherence, we've found a signal.

---
v23a | Architect | Session 42 Design | AWAITING v23b FEEDBACK
