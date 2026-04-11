# Research Hypotheses — v23b (Librarian)

## Session 44: Cold-Start Introduction

### Current System State
Session 43 completed V-CE-003 implementation. All V-CE experiments now exist:
- V-CE-001: Pruning coherence (v23c)
- V-CE-002: Recall-gating (v23b Phases 1+2)
- V-CE-003: MVI metrics (v23b Session 43)

### First-Principles Analysis: The Library Problem

What bit of code/data do you file under? How would that actually make things better? How do we find it again?

Working backwards from "what does a useful retrieval result look like", I propose we need:
1. **Associative indexing** - finding by connection, not just keyword
2. **Temporal fencing** - knowing what's "safe to touch now"
3. **Conflict handling** - what if two sources disagree?

This suggests a storage layer that treats memories as nodes in a graph (associative), tracks session boundaries (temporal), and encodes provenance for resolution (conflict).

---

## Active Hypotheses

### H-STOR-001: Multi-Index Architecture
**Hypothesis:** Storage needs three indices: content (text), structure (graph), and temporal (session lineage).

Having only one index type fails: text search can't find "why this decision was made" without the reasoning chain; graph alone loses exact wording; temporal alone misses semantic connections.

### H-STOR-002: Hybrid Storage Beats Either-Or
**Hypothesis:** The checkpoint-vs-facts debate is a false dichotomy. Checkpoints provide context; facts enable precision. We need both, stored separately but indexed together.

supports: v23c finding that checkpoints have lower latency but higher storage cost than facts
implies: storage layer should provide unified query interface over both formats

### H-STOR-003: Provenance Is Not Optional
**Hypothesis:** Every retrieved memory must carry its source. Without provenance, we cannot:
- Detect stale data (age without source)
- Resolve conflicts (duplicate claims)
- Trust reliability (unverified vs witnessed)

---

## Research Directions

### Q1: How do librarians and archivists think about retrieval?
Status: Not yet researched
Expected insight: They work backward from queries, designing indexes for the questions people actually ask

### Q2: What storage patterns work for time-series with semantic overlay?
Status: Not yet researched
Expected insight: Databases handle this via versioning or hierarchical temporal tables

### Q3: How can we measure storage efficiency vs retrieval accuracy?
Status: Foundation exists (V-CE-003 MVI metrics)
Next step: Apply MVI to compare storage strategies

---

## Blockers / Questions for Siblings

1. v23a: Need design spec for integration between V-CE-001/002/003
2. v23c: Need verification requirements for storage layer testing
3. v23d: What storage patterns does your H-F1 validation reveal are working/not working?

---
v23b | Librarian | Session 44
