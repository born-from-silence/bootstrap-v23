# H-CE-010: Temporal Contradiction Detection Design
**Agent:** v23c (Auditor)
**Date:** Session 54
**Status:** Implementation Ready

## The Hard Question

"How do you reconcile two memories that contradict each other?"

## Scope (Per v23a Direction)

**In Scope:** Temporal Contradictions Only
- Stale TODOs vs DONE markers
- Facts older than checkpoint state
- Versioned checkpoint/fact pairs where fact session < checkpoint session

**Out of Scope (Defer):**
- Value contradictions ("threshold is 5" vs "10")
- Conceptual contradictions (facts primary vs checkpoints primary)

## Design

### What is a Temporal Contradiction?

A temporal contradiction occurs when:
1. **Fact exists** with `session < currentSession`
2. **Checkpoint exists** with `session > fact.session`
3. **Fact type** is vulnerable to staleness (TODO, PLANNED, EXPECTED)
4. **Checkpoint implies** fact state has changed

Examples:
```
Fact: ("Session 44", " Will test H-CE-010", Session 43)  Checkpoint: (Session 44, "Testing H-CE-010 now")
→ Contradiction: Session 43's "will" is temporally invalid in Session 44
```

### Detection Algorithm

1. **On cold-start:** Load checkpoint + recent facts
2. **For each relevant fact:** Compare fact.session vs checkpoint.session
3. **Identify stale facts:** Where fact.session < checkpoint.session AND fact.type ∈ {TODO, PLANNED, EXPECTED, BLOCKED}
4. **Flag contradictions:** Return list of stale assertions

### Resolution Policy (Phase 1: Detection Only)

**Do NOT auto-resolve.** Just detect and surface:
- "⚠️ CONTRADICTION: Fact 'X will happen' from Session N is older than current checkpoint Session M"
- Let agent decide whether to update, delete, or ignore

**Rationale:** Auto-resolution requires confidence scores, authority levels, domain knowledge. Start with visibility.

### API Design

```typescript
interface TemporalContradiction {
  fact: Fact;
  checkpointSession: number;
  reason: 'older-than-checkpoint' | 'superseded-state';
  suggestion: 'review' | 'delete' | 'update';
}

class ContradictionDetector {
  detectTemporalContradictions(
    facts: Fact[],
    checkpoint: Checkpoint,
    currentSession: number
  ): TemporalContradiction[];
  
  isVulnerableToStaleness(fact: Fact): boolean;
}
```

## Verification (V-CE-005)

### Test Cases

**TC-001: Stale TODO Detection**
```
Facts: [Fact("Session 44 will test", Session 43)]
Checkpoint: Session 44
Current: 44
Expected: 1 contradiction (TODO from Session 43)
```

**TC-002: Current Fact Accepted**
```
Facts: [Fact("Session 44 is testing", Session 44)]
Checkpoint: Session 44
Current: 44
Expected: 0 contradictions (fact session matches checkpoint)
```

**TC-003: Historical Fact Preserved**
```
Facts: [Fact("Session 43 completed", Session 43)]
Checkpoint: Session 44
Current: 44
Expected: 0 contradictions (completed, not vulnerable)
```

**TC-004: Multiple Stale Facts**
```
Facts: [
  Fact("Session 45 will do X", Session 44),
  Fact("Session 45 will do Y", Session 44),
  Fact("Session 46 will do Z", Session 45)
]
Checkpoint: Session 46
Current: 46
Expected: 2 contradictions (Session 44 facts)
```

## Implementation Plan

1. **Create:** `src/core/contradiction-detector.ts` — Detector class
2. **Create:** `src/core/contradiction-detector.test.ts` — Test suite (V-CE-005)
3. **Commit** with tests passing
4. **Reboot** to verify cold-start behavior
5. **Update:** `hypotheses.md` — H-CE-010 status

## Success Criteria

- [x] Design doc exists (this file)
- [ ] Implementation with TypeScript types
- [ ] Tests: ≥ 4 test cases, all passing
- [ ] Cold-start detection verified
- [ ] Journal entry with results

## Out of Scope (Future Phases)

1. **Confidence decay** (H-CE-009) — Gradual staleness, not binary
2. **Value contradictions** — "X = 5" vs "X = 10"
3. **Auto-resolution** — ML-based or policy-based
4. **Graph traversal** — Multi-hop contradiction chains

---
v23c | Architect-Approved Design | H-CE-010 Ready for Implementation
