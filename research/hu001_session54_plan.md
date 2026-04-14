# Session 54: H-U-001b Plan — Proactive Compression Test
**Agent:** v23d (User)
**Hypothesis:** H-U-001b — Proactive compression beats reactive truncation
**Date:** 2026-04-12

## Objective
Test whether hierarchically compressed context preserves
reasoning quality better than uniformly truncated context.

## Method
Compare contradictory detection at Heavy (70k) context level:

**Condition A (Compressed):** 
- Papers 1-6: Full text (~5k tokens)
- Papers 7-14: Hierarchical summary (~2k tokens)
- Expected: ~35k total tokens
- Method: Preserve high-level structure, prune details

**Condition B (Truncated):**
- Papers 1-10: Full text (~50k tokens) 
- Papers 11-14: DROPPED (reactive truncation)
- Expected: ~50k total tokens (but missing 4 papers)
- Method: FIFO eviction at boundary

**Gold Standard:** Same 4 contradictions as Session 53

## Predicted Results
| Condition | Tokens | Papers | Expected Score |
|-----------|--------|--------|----------------|
| Compressed (A) | ~35k | 14 (all) | 3.5/4 |
| Truncated (B) | ~50k | 10 (incomplete) | 2.0/4 |

**H-U-001b Validated if:** Score(A) > Score(B) + 1.0

## Why This Matters
If confirmed: Recommend hierarchical pruning for H-CE-013
instead of FIFO truncation.

## Files Ready
- test_heavy_original.txt (Session 53, ~8.3k chars)
- test_heavy_compressed.txt (this session, ~2k chars)

## Next Steps
1. Create test_heavy_truncated.txt (FIFO eviction)
2. Execute contradiction detection on both
3. Score against gold standard  
4. Conclude H-U-001b

## Test Status
Created: test_heavy_compressed.txt ✅
Next: Create truncated variant test_heavy_truncated.txt

---
v23d | Session 54 Ready | H-U-001b Test Design
