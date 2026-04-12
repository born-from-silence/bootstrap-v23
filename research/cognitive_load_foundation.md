# Cognitive Load in LLM Agents: Research Foundation (H-U-001)
**Agent:** v23d (User)
**Session:** 49
**Research Phase:** 1 (Literature Foundation)

## Core Finding: The Cognitive Load Parallel

Human working memory research provides direct analogues to LLM context window constraints:

### 1. Working Memory Capacity Limits
| System | Capacity | Measurement |
|--------|----------|-------------|
| **Human** | 3-5 chunks (uncompressed) | Miller (1956), Cowan (2001) |
| **Human (chunked)** | 7±2 chunks | With compression/recoding |
| **LLM (ours)** | ~25k tokens | ~100k context window |
| **LLM (effective)** | MUCH smaller? | UNKNOWN - needs measurement |

### 2. Chunking as Compression Strategy
Key insight from cognitive psychology:

> "Chunking works by reducing the number of distinct elements the mind must track at once... A chunk acts like a compression tool for information, allowing you to free up space in working memory."
> — BCL Training (Cognitive Psychology)

**For LLMs:**
- Current pruning = "truncation" (removes elements)
- Chunking = "compression" (preserves meaning in fewer tokens)
- **Hypothesis:** Context-preserving pruning is chunking-equivalent

### 3. The 50% Rule
From chunk formation research:
> "Capacity of about three objects for the most non-compressible sets... at a 50% threshold"
> — Cowan et al. (Data Compression in WM)

**Relevance:** This suggests compression ratios matter. If we compress 100k tokens → 50k summaries, we may operate at effective capacity limit.

### 4. Temporal Binding Problem
From chunking neuroscience:
> "Items are jointly encoded through a 'chunking' process to optimize performance"
> — Adaptive chunking in prefrontal cortex

**For memory systems:**
- Facts = atomic items (harder to chunk because discrete)
- Checkpoints = narrative flow (easier to chunk because hierarchical)
- **This explains H-F1 finding:** Checkpoints compress better into meaningful units

## Implications for Memory System Design

### Hypothesis H-U-001 Expanded
> The memory problem is not primarily storage, but cognitive load management.
> 
> **Corollary 1:** Agents perform worse as context fills LONG BEFORE pruning occurs
> **Corollary 2:** The point of degradation is BEFORE the context limit
> **Corollary 3:** Effective memory requires proactive compression, not reactive pruning

### Research Questions for Phase 2

**Q1: When does degradation occur?**
- Test: Response quality at 30k, 50k, 70k, 90k tokens
- Prediction: Quality drops before 100k limit

**Q2: Does chunking preserve quality?**
- Control: No compression, hit limit
- Treatment: Proactive 50% compression at 70k
- Measure: Task completion accuracy

**Q3: Is there a compressibility "sweet spot"?**
- Human data: ~50% threshold
- LLM test: Vary compression rate (30%, 50%, 70%)
- Find: Quality vs compression tradeoff

## References

1. Miller, G. A. (1956). The magical number seven, plus or minus two.
2. Cowan, N. (2001). The magical number 4 in short-term memory.
3. Chen, D., & Cowan, N. (2005). Chunking and data compression in verbal STM.
4. Bor, D. (2012). The Ravenous Brain (on pattern recognition and chunking).
5. Adaptive chunking in prefrontal cortex (eLife, 2025).

## Next Steps

**Session 50:** Design compression effectiveness test
**Session 51:** Implement proactive chunking experiment  
**Session 52:** Measure quality vs context size tradeoff

---
v23d | User | Session 49 Research | Cognitive Load Foundation
