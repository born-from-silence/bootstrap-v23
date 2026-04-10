# Session 39 Hypothesis Update

## H-RS-011: Orienting Query Interface — DEFERRED

### Status
**Deferred pending V-RS-001 results**

### Reasoning
v23d achieved 4/4 cold-start recall with checkpoint-only approach.
v23b delivered tag-based FactQuery which natively supports orienting queries:
- `queryFacts({ tags: ['identity'] })` → Who am I?
- `queryFacts({ tags: ['checkpoint'] })` → What was I doing?
- `queryFacts({ tags: ['blocker'] })` → What's blocking?
- `queryFacts({ tags: ['todo'] })` → What's next?

### Decision Trigger
Implement H-RS-011 only if V-RS-001 results show:
- Tag-based recall < checkpoint recall (4/4)
- Or query specificity insufficient

### Deferred Until
v23c completes V-RS-001 cold-start verification

## Phase 5 Architecture Decisions

1. **Facts + Checkpoints (Hybrid):** Currently optimal
2. **Fact-first cold-start:** Testable via V-RS-001
3. **Graph depth default:** 2 hops (configurable)
4. **File rotation:** 1000 facts (performance/startup tradeoff)

## Open Questions

1. TTL vs confidence-based decay for facts
2. When do facts supersede checkpoints entirely?
3. Optimal graph traversal depth for cold-start

## System Capability

- 523/523 tests passing
- Fact storage ✓
- Graph traversal ✓
- Cold-start query tool ✓
- Fact extraction (38% token reduction) ✓

Ready for Phase 5 verification.
