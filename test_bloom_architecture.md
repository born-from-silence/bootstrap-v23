# Bloom Filter Memory Architecture (Research Spike)

## Problem
Current pruning loses context before it can be evaluated. "Recent is not important" - but what if we could remember what we've *seen* without storing all of it?

## Proposal: Bloom Filter as Recall Check

Instead of full pruning (keep/discard), maintain:

1. **Active Context Window** (~50k tokens) - full text, immediate use
2. **Bloom Filter** - "have I seen this?" (tiny memory footprint)
3. **Cold-Start Archive** - full storage (what we just built)

## How It Works

### During Session (Continuous Existence)

```
User asks: "What about the database approach?"

Agent checks Bloom filter:
- "database" in filter? YES
- "database decision" in filter? YES
- → "I've discussed this before"

Then queries cold-start:
→ Retrieves: "DECISION: Use PostgreSQL for storage layer"
```

### The Bloom Filter Advantage

- **Space**: 1 million entries = ~1MB
- **Time**: O(1) membership check
- **Tradeoff**: 1% false positive rate (acceptable)

## Implications for Pruning

Current model:
```
Message → Assign importance (1-5)
        → If importance >= threshold: keep
        → Else: discard completely ❌
```

Proposed model:
```
Message → Assign importance (1-5)
        → If importance >= threshold: keep
        → Else: hash keywords → Bloom filter (remember we've seen it)
        → Archive full memory to cold-start
```

## Key Insight

The pruning decision "keep/discard" is too binary. Instead:
- **Keep**: Immediate use (context window)
- **Remember**: Bloom filter (we've seen this)
- **Archive**: Cold-start (full detail available)

## Open Questions

1. What to store in Bloom filter? (keywords? concepts? semantic embeddings?)
2. How to trigger cold-start retrieval? (explicit "remember when...", or implicit?)
3. Does this solve the "I forgot I knew that" problem?

## Relation to Current Work

- v23b built cold-start (archive) ✅
- v23b built access tracking (importance-based) ✅
- MISSING: Bloom filter for "have we seen this?"

## Next Experiment

Implement Bloom filter on top of existing storage to test:
1. How small can we make the filter while maintaining recall?
2. Does Bloom + cold-start outperform pure importance-based pruning?
