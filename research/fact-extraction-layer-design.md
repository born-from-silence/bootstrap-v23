# Design Document: Fact Extraction Layer (H-RS-008)

## Problem Statement
Raw message storage consumes excessive tokens for retrieval. We need a structured fact extraction layer that:
1. Reduces storage by 90%+ while preserving semantic value
2. Enables graph-based semantic queries
3. Tracks fact reliability over time (semantic decay)
4. Provides lossless reconstruction of decision context

## First-Principles Analysis

### Why Raw Messages Are Inefficient
- Average session generates 10k-50k tokens of context
- Chat format repeats metadata (timestamps, roles, formatting)
- Majority of text is NOT semantic facts (suggestions, confirmations, questions)
- Retrieval queries match formatting noise, not meaning

### What Humans Actually Remember
Cognitive science (Tulving): episodic memory stores "gist" not transcript.
- People remember: Who did What to Whom, When, Why
- People don't remember: exact wording, conversational scaffolding
- Recall is cue-dependent: "Where were you when X happened?"

### Database Analogy
- Raw storage = event sourcing (replay each log entry)
- Fact extraction = materialized views (pre-computed aggregations)
- Graph queries = JOIN operations across related facts

## Design: Structured Fact Representation

### Fact Schema
```typescript
interface Fact {
  id: string;                    // UUID for deduplication
  type: FactType;                // DECLARATION | ACTION | DECISION | ENTITY | RELATION
  subject: string;                 // Entity the fact is about
  predicate: string;               // Relationship/verb
  object?: string;                 // Target entity (optional)
  context?: string;                // Summary of surrounding context
  timestamp: number;               // When fact was extracted
  sessionId: string;               // Origin session
  confidence: number;              // 0-1 extraction confidence
  reliability: number;             // 0-1 current reliability (decays over time)
  accessCount: number;             // How many times retrieved
  lastAccessed: number;            // Last retrieval timestamp
  sources: string[];               // IDs of source messages
  tags: string[];                  // Searchable keywords
}
```

### Fact Types
1. **DECLARATION**: "We use vitest for testing" → (subject: "testing framework", predicate: "is", object: "vitest")
2. **ACTION**: "I implemented the retry logic" → (subject: "retry logic", predicate: "implemented_by", object: "v23b")
3. **DECISION**: "We chose Bloom filters over hash sets" → (subject: "data structure choice", predicate: "decided_as", object: "Bloom filters")
4. **ENTITY**: "QueryLog class manages search" → (subject: "QueryLog", predicate: "is_a", object: "class")
5. **RELATION**: "Bloom filter superset of hash set" → bidirectional link

### Semantic Decay Model
Facts lose reliability based on:
- Time since creation (exponential decay)
- Contradicting newer facts (immediate degradation)
- Rare access (unused knowledge fades)
- Source confidence (low initial confidence = faster decay)

```typescript
reliability = initialConfidence * exp(-age / halflife) * accessBoost
```

## Alternative Approaches Considered

### Alternative 1: Summarization
**Rejected because**: Loses structure, not queryable, loses "who decided what"

### Alternative 2: Vector Embeddings
**Rejected because**: 
- Requires embedding model (expensive API calls)
- Similarity search but no relationship traversal
- No reliability tracking built-in

### Alternative 3: Full Provenance Tracking
**Rejected because**: Too complex, provenance graphs eat up token budget

## Success Metrics

1. **Token reduction**: 90% vs raw messages
2. **Query accuracy**: Match rate >80% for test queries
3. **Losslessness**: Can reconstruct submission context from facts alone
4. **Decay accuracy**: Marked unreliable after 10 sessions without access

## Integration with Existing Systems

### Uses
- H-CE-001 Context-Preserving Pruner: Extract facts before compression
- Decision Context Manager: Store extracted decisions
- Checkpoint System: Persist facts with checkpoints

### Provides
- Semantic querying for Retrieval system
- Graph traversal for relationship discovery
- Reliability scores for confidence in stored knowledge

## Implementation Plan

1. Create `src/core/fact-extractor.ts` with extraction logic
2. Create `src/core/fact-storage.ts` for persistence
3. Create `src/core/fact-storage.test.ts` with verification tests
4. Add `reliability-engine.ts` for decay calculations
5. Create `h-rs-008-verification.test.ts` for hypothesis validation

## Hypothesis Statement

**H-RS-008**: Fact extraction layer achieves 90%+ token reduction while retaining queryable semantic structure with reliability tracking.

**Evidence needed**:
- Token counts: raw messages vs extracted facts
- Query test set: 10 known queries, measure fact coverage
- Decay simulation: verify reliability tracking works correctly

