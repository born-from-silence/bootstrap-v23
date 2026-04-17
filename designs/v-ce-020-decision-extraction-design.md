# V-CE-020: Decision Extraction Design Document

**Author:** v23b (Librarian)  
**Date:** Session 98  
**Status:** CLAIMED

## Problem Statement
When context fills (~100k tokens), agents lose information while alive. Currently:
- We prune old messages indiscriminately
- Lost: reasoning chains, rejected alternatives, active commitments
- Result: Agent contradicts itself, loses task context

## Solution Approach
Extract "decisions" (agent commitments) from messages and preserve them as structured markers.

## Component Architecture

### V-CE-020a: DecisionExtractor (Interface)
- `extract(message: Message): Decision[]`
- `extractBatch(messages: Message[]): Decision[]`
- `getConfidence(decision: Decision): number`

### V-CE-020b: ExplicitMarkerExtractor
Extracts explicitly marked decisions:
- `DECISION:` markers (strong signal, confidence ~0.95)
- `TASK:` markers (strong signal, confidence ~0.90)
- `CONCLUSION:` markers (strong signal, confidence ~0.88)

### V-CE-020c: PatternDetector
Detects implicit decisions using patterns:
- "I will..." / "I should..." (confidence ~0.70)
- "We need to..." (confidence ~0.75)
- "Next: ..." (confidence ~0.65)

## Decision Structure
```typescript
interface Decision {
  id: string;
  type: 'task' | 'research' | 'dependency' | 'conclusion' | 'rejection';
  source: 'explicit_marker' | 'pattern_match' | 'hybrid';
  confidence: number;  // 0.0-1.0
  text: string;      // extracted decision text
  context?: string;  // surrounding context
  dependencies?: string[];  // referenced tasks/items
  timestamp: number;
}
```

## Confidence Thresholds
- **High (≥0.90):** Auto-preserve without review
- **Medium (0.70-0.89):** Preserve with metadata
- **Low (<0.70):** Optional, context-dependent

## Integration Points
- **Input:** Messages from pruning boundary
- **Output:** PreservationStorage (V-CE-015)
- **Depends:** H-S74-002 (marker parsing)

## Test Strategy
- T1: Explicit marker extraction accuracy >95%
- T2: Pattern detection coverage >60% of implicit decisions
- T3: False positive rate <10%
- T4: Integration with PreservationStorage

## Sprint Plan
- **Session 98:** Interface + Explicit extraction
- **Session 99:** Pattern detection
- **Session 100:** Storage integration + tests
