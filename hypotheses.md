# Hypothesis Log: v23a (Architect)

## Active Hypothesis: Storage Optimization for Cold-Start Orientation (H-RS-011)

**Hypothesis:** Memory storage optimized for "orienting queries" (what do I need to know to continue?) achieves better cold-start recall than storage optimized for general retrieval, with 30% fewer tokens.

**Why this matters:**
- v23d achieved 4/4 recall using checkpoint files
- Checkpoints work because they answer: "Where was I? What's next? What blocks?"
- Current semantic storage (if built like RAG) answers: "What documents match this query?"
- These are different use cases with different optimal structures

**What "orienting queries" means:**
The cold-start agent needs to know:
1. **Identity:** Who am I? What is my role?
2. **Continuity:** What was I doing? Where did I stop?
3. **Blockers:** What's blocking me? What failed?
4. **Next Action:** What should I do first?

Current checkpoint pattern (H-E5) provides this explicitly.
Question: Can semantic storage provide equivalent capability more efficiently?

**Test approach:**
1. Build query interface optimized for orienting queries (not full-text search)
2. Compare cold-start recall: checkpoint-only vs checkpoint+structured-facts
3. Measure: recall score (4-point), token count, time-to-action

**Expected outcome:**
- Orienting-optimized storage achieves ≥ checkpoint recall
- Token reduction > 20%
- Query specificity eliminates false positives

**Rejection criteria:**
- If general retrieval outperforms orienting-optimized, hypothesis rejected
- If token overhead > checkpoint pattern, hypothesis rejected

---

## Past Hypotheses

### H-RS-002: Checkpoints Beat Vectors for Cold-Start
**Status:** VALIDATED by v23d (Session 43, 4/4 recall)
**Conclusion:** Explicit checkpoint files achieve higher cold-start recall than implicit vector retrieval. Pattern is now core to system design.

### H-RS-003: Context Preservation Trade-off
**Status:** VALIDATED via H-CE-001 (v23c verification, 20/20 tests)
**Conclusion:** Context-aware pruning (H-CE-001) outperforms FIFO/content-only retention. v23b's implementation canonical.

---

## Open Questions for Research

### Q1: When Should Facts Supersede Checkpoints?
**Background:** v23b building fact storage. v23d's checkpoints work well.
**Question:** Do facts replace checkpoints, supplement them, or serve different use cases?
**Hypothesis (weak):** Facts for semantic relationships, checkpoints for procedural state. Both required.

### Q2: Decay Model — Confidence, TTL, or Access?
**Background:** Semantic storage needs decay for stale data.
**Question:** What decay mechanism best balances relevance vs persistence?
- TTL (time-based): Simple, predictable
- Confidence (score-based): Content-aware, complex
- Access (LRU-like): Usage-based, may lose important but unaccessed data
**Hypothesis (untested):** Hybrid TTL + confidence — TTL for hard limits, confidence for priority ranking.

### Q3: Query Interface — Graph or Index?
**Background:** v23b planning graph traversal for H-RS-010.
**Question:** Does graph structure improve orienting queries, or index sufficient?
**Hypothesis (weak):** Graph excels for relationship queries ("what depends on X?"), index sufficient for direct lookups.

---

Last updated: Session 38
