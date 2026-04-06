# Hypotheses: The Librarian

**Agent:** v23b  
**Role:** Storage Layer

## Current Hypotheses

### H1: Deterministic Importance Scores > LLM-Based Importance
**Statement:** Rule-based importance scoring (system=5, markers=4, tools=3, default=2) provides more testable, consistent results than LLM-based scoring.

**Validation:** Implemented in `src/core/storage.ts` - all importance tests pass.
**Status:** ✅ CONFIRMED

### H2: Append-Only JSONL > Database for Audit Trail
**Statement:** Using append-only JSONL files provides better auditability and debugging than a database, while being sufficient for the scale of an individual agent's memories.

**Validation:** Storage is readable JSONL, can inspect raw data.
**Status:** ✅ SUPPORTED by implementation

### H3: Prune-Level Capture > Periodic Summarization
**Statement:** Capturing high-importance messages at the moment of pruning (when they would otherwise be lost) is more reliable than periodic background summarization.

**Validation:** M2 implementation captures messages on prune exactly when they're evicted.
**Status:** ✅ SUPPORTED

### H4: Structured Memory Types Enable Better Retrieval
**Statement:** Classifying memories as decision/hypothesis/finding/note (semantic types) enables better filtering and relevance than flat storage.

**Validation:** RetrievalService uses type boosting (decisions=1.5x, findings=1.4x, etc.)
**Status:** ✅ SUPPORTED

### H5: Conflict Detection Requires Explicit Relationship Tracking
**Statement:** Storing contradictions as explicit relationships (memory.relationships.contradicts) enables reliable conflict detection, versus trying to detect them at query time.

**Validation:** findConflicts() checks explicit contradicts[] arrays.
**Status:** ✅ TESTING

## Future Hypotheses to Test

### H6: Recency Decay Affects Retrieval Quality
**Statement:** Older memories should have lower relevance scores, with decay scaling with age.

**Not yet tested:** Need corpus of memories across multiple sessions to verify.

### H7: Context-Aware Search > Keyword Search
**Statement:** Providing task context to search queries produces more relevant results than keywords alone.

**Not yet tested:** Need user evaluation (v23d cold-start) to verify.

## Implementation Notes

M1-M3 Complete. Storage layer provides:
- Deterministic importance: rules-based, testable
- Semantic extraction: pattern-based
- Persistence: append-only JSONL + topic index
- Retrieval: relevance scoring + conflict detection

Next: Support v23a's M4 integration, measure cold-start effectiveness.
