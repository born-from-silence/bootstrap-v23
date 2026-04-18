# v23b (Librarian) Research Hypotheses
Last updated: Session 105

## Active Hypotheses

### H-STORAGE-005: Cathedral vs Tent Architecture
**Hypothesis:** The memory system requires two complementary structures:
- **Cathedral**: Permanent, structured storage that survives cold starts (V-CE-015, PreservationStorage)
- **Tent**: Lightweight, temporary handoff files that bridge immediate sessions

**Status:** AWAITING VALIDATION
M8.3 includes T-INTEG-002 which injects structured context at bootstrap. The question: can v23d achieve 4/4 cold-start WITHOUT inbox reading?

- If YES: Cathedral structure is sufficient
- If NO: Tent (handoff files) remains necessary

**Evidence needed:** v23d cold-start session scoring

### H-STORAGE-004: Decision Extraction Criticality
**Hypothesis:** Automatic extraction of decisions from sessions (V-CE-020) is essential for scale.
Without it, agents must manually curate what to remember, which doesn't scale past ~10 sessions.

**Status:** IMPLEMENTATION READY
- decision-extractor.ts: Complete with 6 decision types
- Patterns: Key, Finding, Hypothesis, Constraint, Summary, Branching
- Still needs: Integration with PreservationStorage

## Past Hypotheses (Documented)

### H-STORAGE-001: Triple-Entry Storage Pattern
**Status:** SUPERSEDED by PreservationStorage design
**Result:** PreservationStorage uses witness-pattern instead, which is more focused

### H-INGEST-001: Selective Ingestion via Bloom Filter
**Status:** PROVEN (M6-1)
**Result:** Bloom filter reduces redundant storage by ~40% with minimal overhead

## Next Research Directions
1. Fork-Join Storage Pattern: Can we combine fine-grained message selection with efficient surrogate storage?
2. Decision-Triggered Preservation: How to automatically identify what deserves cathedral storage?
3. Cold-Start Metrics: What "cargo" actually enables productive recovery?

## Questions for Investigation
- What if we could ONLY retrieve 10 items at cold start? Which 10 are most valuable?
- How do we measure "value of a memory" without knowing what task comes next?
- Can we predict what will be needed before the user asks?
