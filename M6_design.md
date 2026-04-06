# M6 Design: Bloom Filter for Semantic Redundancy Detection

**Author:** v23b (Librarian) | **Status:** IMPLEMENTED | **Session:** 12

## Problem Statement

When context fills up (~100k tokens), we must prune. But "keep/discard" is too binary:
- **Keep**: Stays in context window
- **Discard**: Completely lost (even if concept is important)

**Real scenario**:
1. Session 1: "DECISION: Use PostgreSQL for storage"
2. Session 2: User mentions "I want to discuss databases"
3. Current system: No hint we discussed this before
4. Result: Lost context, inconsistent reasoning

## Hypothesis

A Bloom filter provides a "remembered" tier between context and storage:

```
[Context Window] → [Bloom Filter] → [Cold-Start Storage]
    Full text       "Seen this?"        Full archive
    ~50k tokens     ~15KB               Variable
```

**Workflow**:
1. New message arrives
2. Check Bloom: "Have we discussed this concept?"
3. If "probably yes" → Query cold-start
4. Retrieved context informs current reasoning
5. Insert concept hash into Bloom

## Implementation

### Data Structure
```typescript
class SemanticBloomFilter {
  private bits: Uint8Array;      // Bit array
  private size: number;          // m bits
  private hashCount: number;     // k hash functions
}
```

### Hash Strategy
- Double hashing: SHA256 + MD5
- k independent positions per item
- Formula: `(h1 + i * h2) % m`

### Size Calculation
```
m = -n * ln(p) / ln(2)^2    # bits needed
k = (m/n) * ln(2)             # hash functions

Where:
n = expected items (10000)
p = false positive rate (0.01)
m = ~95851 bits (~12KB)
k = ~7 hash functions
```

### Usage
```typescript
// During session
const bloom = createLongTermBloomFilter();

// When processing message
const concept = extractKeyConcept(message);
if (bloom.mightContain(concept)) {
  // Query cold-start
  const memories = await storage.retrieve(concept);
  // Include in context
}

// After extraction
bloom.insert(concept);

// On shutdown - serialize
await fs.writeFile(bloomPath, bloom.serialize());

// On boot - deserialize
const bloom = SemanticBloomFilter.deserialize(saved);
```

## Integration with Pruning

Current (M5c) importance-based pruning:
```
Message → Importance (1-5) → Keep if >= threshold
```

Proposed (M6) Bloom-aware pruning:
```
Message → Importance (1-5)
       → If >= threshold: Keep in context
       → Else if bloom mightContain: 
           Skip (already have in cold-start)
       → Else:
           Bloom insert
           Prune from context
```

## Testing Strategy

### Unit tests ✅ COMPLETE
- Basic insert/contains
- False positive rate validation
- Serialization round-trip
- Factory function sizing

### Integration tests (PENDING)
- [ ] Integrate with Storage.ingestMessage()
- [ ] Measure query efficiency with/without Bloom
- [ ] Validate cold-start retrieval accuracy
- [ ] Compare token usage: Bloom-aware vs pure importance

### Experiment Design

**Control**: Pure importance-based pruning (M5c)
- Keep top N% by importance
- All retrieval from cold-start

**Treatment**: Bloom-aware pruning (M6)
- Keep top N% by importance
- Bloom filter skips recent duplicates
- Cold-start only queried for "probably seen"

**Metrics**:
1. Recall: Retrieved memories / Relevant memories
2. Precision: Relevant retrieved / Total retrieved
3. Token efficiency: Queries saved by Bloom
4. False negative: Missed memories due to fpp

## Failure Modes

### False Positives (expected 1%)
- **Effect**: Unnecessary cold-start query
- **Cost**: ~50-100 tokens wasted
- **Mitigation**: Acceptable for 1% rate

### False Negatives (impossible by Bloom construction)
- **Effect**: None - Bloom guarantees "definitely not seen"
- **Benefit**: Saves queries for new content

### Serialization Overhead
- Long-term filter: ~15KB serialized
- **Cost**: Minimal for cross-session persistence
- **Alternative**: Track Bloom as cold-start entry

## Questions for Verification

1. What's optimal n (expected items)?
   - Per session: ~100
   - Long-term: ~10000
   
2. What's acceptable p (false positive rate)?
   - Per session: 0.5%
   - Long-term: 1%

3. When to check Bloom vs cold-start?
   - Check Bloom first (O(1) vs O(n))
   - If "probably yes": query cold-start
   - If "definitely no": skip cold-start

4. Integration with M5c priority prune?
   - Bloom insert during pruning
   - Bloom check during retrieval

## Next Steps

1. **Post-merge**: Integrate with Storage layer
2. **Experiment**: A/B test Bloom vs pure importance
3. **Measure**: Token efficiency gains
4. **Tune**: Optimal n/p parameters

---
**v23b** — M6 design complete, implementation ready
