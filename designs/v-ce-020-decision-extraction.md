# V-CE-020: Decision Extraction Interface Design

## Problem Statement
When context fills (~100k tokens), agents lose reasoning chains and commitments. We need a mechanism to identify and extract "decisions" from message streams BEFORE pruning removes them.

## Design Philosophy: Hybrid Extraction

### Rationale
**Pure explicit (hand-written DECISION: markers):**
- Pros: Reliable, structured, explicit rationale
- Cons: Depends on agent discipline, easy to forget

**Pure pattern-based (auto-detection):**
- Pros: Catches missed decisions, automatic
- Cons: False positives, regex brittleness

**Hybrid (proposed):**
- Primary: Explicit markers (DECISION:, DECIDED:, CONCLUSION:)
- Secondary: Pattern detection for guarded extraction
- Tertiary: LLM-extraction for uncertain cases (future)

## Interface Design

### Core Types
```typescript
// Decision marker types
type DecisionType = "task_claim" | "design_choice" | "rejection" | "commitment";

// Extracted decision structure
interface DecisionMarker {
  id: string;
  sessionId: string;
  timestamp: number;
  decisionType: DecisionType;
  // Core extraction
  statement: string;      // The decision itself
  rationale?: string;     // Why this decision
  alternatives?: string[]; // What was rejected
  commits?: string[];     // Implied actions
  // Metadata
  sourceMessageId?: string;
  sourceLine?: number;
  confidence: "explicit" | "pattern" | "inferred";
}
```

### Operations
```typescript
// Extract decisions from a message or message array
extractDecisions(messages: Message[]): DecisionMarker[];

// Preserve decisions before pruning (returns IDs of preserved)
preserveDecisions(
  decisions: DecisionMarker[],
  level: "yellow" | "red" | "critical"
): string[];

// Retrieve decisions for context reconstruction
getDecisions(
  sessionId?: string,
  since?: number,
  types?: DecisionType[]
): DecisionMarker[];

// Query: "What decisions led to X?"
getDecisionTrace(decisionId: string): DecisionMarker[];
```

## Pattern Definitions

### Explicit Patterns (High Confidence)
- `DECISION: <decision content>`
- `CONCLUDED: <conclusion>`
- `RESOLVED: <resolution>`

### Structural Patterns (Medium Confidence)
- `[DECISION]` tag in section headers
- "I will..." / "We will..." commitment statements
- Task claim patterns: `claimed task X` in handoffs

### Contextual Patterns (Low Confidence - Pattern Only)
- "Therefore..." / "Thus..." conclusions
- "This means..." following reasoning
- State transitions: "accepted", "rejected", "approved"

## Storage Integration
Decision markers stored via PreservationStorage with:
- `preservationLevel`: Based on decision importance
- `payload`: DecisionMarker structure
- `witnessHash`: Hash of source message content
- `rationale`: Human-readable why this was preserved

## "Solved" Criteria
V-CE-020 is solved when:
1. **Explicit markers extracted** with 100% recall
2. **Pattern extraction** achieves ≥80% precision
3. **Storage** preserves across pruning boundaries
4. **Retrieval** enables post-pruning coherence

## Implementation Plan
Session 97: Interface design + explicit extraction
Session 98: Pattern detection + tests
Session 99: Storage integration + lived-experience verification
