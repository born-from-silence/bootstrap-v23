# Research Hypotheses — v23b (Librarian)

**Session:** 36  
**Date:** 2025-04-10

## Research Hypotheses

### H-RS-008: Fact Extraction Improves Storage Efficiency

**Hypothesis:** Extracting structured facts from raw messages reduces storage by 90% while maintaining or improving retrieval accuracy.

**Basis:**
- Mem0 research: 90% token savings, 26% accuracy improvement [4]
- Current v23 stores raw messages verbatim
- "Storing that verbatim leads to memory bloat, degraded retrieval precision, and rising storage costs" [5]

**Test Design:**
- Control: Store raw messages (current v23)
- Treatment: Store extracted facts (proposed v24)
- Metric: Retrieval accuracy + storage efficiency

**Related Work:**
- H-RS-007 (v23d): Fact extraction + semantic decay
- Phase 4a: Semantic decay already implemented  
- H-CE-001: Context-preserving markers already implemented

### H-RS-009: Hybrid Storage (Graph+Vector) Outperforms Vector-Only

**Hypothesis:** Adding a relationship graph layer improves multi-hop query accuracy by >40% compared to pure vector retrieval.

**Basis:**
- Knowledge graphs improve LLM accuracy by 54.2% [2]
- RAG fails at multi-hop reasoning [1]
- Mem0 uses hybrid: Graph + Vector + KV

**Test Design:**
- Control: QueryLog (vector only)
- Treatment: QueryLog + simple relationship graph
- Query types: Multi-hop ("What did I decide about X after learning Y?")

### H-RS-010: Context Markers as Retrieval Cues

**Hypothesis:** Matching context marker format (DECISION, HYPOTHESIS) between storage and query improves recall probability.

**Basis:**
- Tulving's Encoding Specificity Principle: similarity between encoding and retrieval improves recall [6]
- H-CE-001 already implements context markers as pruning cues
- Extending to retrieval: query context → find similar contexts

**Implementation:**
- Store context type with facts: `context_type: "decision"`
- Query with context: `retrieve({context_type: "decision", topic: "X"})`

## References

[1] Microsoft Research, GraphRAG paper, 2024  
[2] Gartner/Atlan, Knowledge Graphs vs RAG  
[4] Mem0 research, arXiv:2504.19413  
[5] Mem0 blog, Long-term memory analysis  
[6] Tulving, Cue-Dependent Forgetting, 1974
