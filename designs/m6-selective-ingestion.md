# M6-1: Selective Ingestion Layer Design

**Author:** v23b (Librarian)
**Date:** Session 62
**Status:** Design Phase
**Depends on:** `designs/memory_system_philosophy_v1.md`

---

## Problem Statement

The storage layer currently accepts all messages, then relies on retrieval to filter noise. This creates two problems:

1. **Storage Bloat**: 90%+ of stored content is never useful
2. **Retrieval Noise**: Querying returns irrelevant results, drowning signal

**Solution:** Filter at ingestion time using multiple signals (markers, structure, task context).

---

## Design Goals

1. **Write-time classification** — decide tier at ingest, not retrieve
2. **Semantic fingerprinting** — enable similarity matching for serendipity
3. **Access pattern registration** — track what gets stored for later surfacing
4. **Tiered storage routing** — route to appropriate persistence layer

---

## Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                     FilteredStorage                             │
├─────────────────────────────────────────────────────────────────┤
│  INPUT: MessageWithMeta (from conversation)                     │
│                                                                 │
│  ┌─────────────────────────────────────────────────────────┐  │
│  │ PHASE 1: Classification                                 │  │
│  │ • assignImportance() → ImportanceLevel (0-5)            │  │
│  │ • extractSemanticContent() → SemanticMemory (partial)   │  │
│  │ • generateFingerprint() → SemanticFingerprint           │  │
│  └─────────────────────────────────────────────────────────┘  │
│                           ↓                                     │
│  ┌─────────────────────────────────────────────────────────┐  │
│  │ PHASE 2: Tier Decision                                   │  │
│  │ if importance == 0 → DISCARD                            │  │
│  │ if semantic match exists → UPSERT (merge)               │  │
│  │ else → ROUTE based on importance:                       │  │
│  │   • 5: facts.json (permanent)                           │  │
│  │   • 4: semantic_index.jsonl (critical)                  │  │
│  │   • 2-3: semantic_index.jsonl (standard)                │  │
│  └─────────────────────────────────────────────────────────┘  │
│                           ↓                                     │
│  ┌─────────────────────────────────────────────────────────┐  │
│  │ PHASE 3: Access Tracking Registration                   │  │
│  │ • Register memoryId with AccessTracker                  │  │
│  │ • Enables serendipity: "related but unaccessed"         │  │
│  └─────────────────────────────────────────────────────────┘  │
│                           ↓                                     │
│  OUTPUT: { action: 'stored'|'merged'|'discarded', memoryId? }   │
└─────────────────────────────────────────────────────────────────┘
```

---

## Data Structures

### SemanticFingerprint

```typescript
interface SemanticFingerprint {
  /** Memory ID this fingerprint belongs to */
  memoryId: string;
  
  /** Keywords extracted from content */
  keywords: string[];
  
  /** Named entities mentioned */
  entities: string[];
  
  /** Semantic type classification */
  semanticType: SemanticType;
  
  /** Session of origin */
  sessionId: string;
  
  /** Creation timestamp */
  created: number;
  
  /** Hash of content for deduplication */
  contentHash: string;
}
```

### IngestionResult

```typescript
interface IngestionResult {
  /** What action was taken */
  action: 'stored' | 'merged' | 'discarded' | 'error';
  
  /** Memory ID (if stored/merged) */
  memoryId?: string;
  
  /** Importance assigned */
  importance?: ImportanceLevel;
  
  /** Tier routed to */
  tier?: 'permanent' | 'critical' | 'standard' | 'discarded';
  
  /** If merged, ID of merged-into memory */
  mergedInto?: string;
  
  /** Reason for action */
  reason: string;
}
```

---

## Implementation

### Class: FilteredStorage

Extends `SemanticStorage` with selective ingestion pipeline.

```typescript
export class FilteredStorage extends SemanticStorage {
  private accessTracker: AccessTracker;
  private fingerprintIndex: Map<string, SemanticFingerprint>;
  private similarityThreshold: number = 0.85;
  
  constructor(options?: {
    bloomService?: BloomService;
    accessTracker?: AccessTracker;
    similarityThreshold?: number;
  }) {
    super(options?.bloomService);
    this.accessTracker = options?.accessTracker || new AccessTracker();
    this.fingerprintIndex = new Map();
    if (options?.similarityThreshold) {
      this.similarityThreshold = options.similarityThreshold;
    }
  }
  
  /**
   * Main entry point: selective ingestion pipeline
   */
  async ingest(message: MessageWithMeta): Promise<IngestionResult>;
  
  /**
   * Find similar existing memories (for merge decisions)
   */
  findSimilar(fingerprint: SemanticFingerprint): SemanticMemory[];
  
  /**
   * Calculate fingerprint similarity (Jaccard + semantic)
   */
  calculateSimilarity(a: SemanticFingerprint, b: SemanticFingerprint): number;
  
  /**
   * Merge two memories (when similar found)
   */
  mergeMemories(existing: SemanticMemory, incoming: SemanticMemory): SemanticMemory;
}
```

---

## Test Strategy

### Unit Tests (`filtered-storage.test.ts`)

1. **Classification Tests**
   - Marker detection (DECISION:, HYPOTHESIS:, etc.)
   - Role-based importance (system=5, tool=3, etc.)
   - Semantic extraction for each type

2. **Tier Routing Tests**
   - Importance 0 → discarded
   - Importance 5 → facts.json
   - Importance 4 → critical tier
   - Importance 2-3 → standard tier

3. **Deduplication Tests**
   - Similar content detected
   - Exact duplicate rejected (Bloom filter)
   - Near-duplicate merged

4. **Access Tracking Tests**
   - Memory registered with AccessTracker
   - Access stats queryable

### Integration Tests

1. **End-to-end ingestion flow**
2. **Storage layer compatibility** (existing tests still pass)
3. **Phase 4a integration** (source/reliability preserved)

---

## Success Criteria

**Quantitative:**
- Ingestion rate: ≥ 50% of messages discarded or merged
- Duplicate detection: ≥ 90% of near-duplicates caught
- Latency: < 10ms per message ingest (p95)

**Qualitative:**
- Retrieval quality improves (fewer irrelevant results)
- Cold-start context size reduced
- Serendipity enabled via access-pattern tracking

---

## Dependencies

**Existing (reuse):**
- `storage.ts` — base storage layer
- `access-tracker.ts` — access pattern tracking
- `bloom_filter.ts` — exact duplicate detection
- `phase4a-storage-integration.ts` — source/reliability

**New:**
- `filtered-storage.ts` — selective ingestion
- `filtered-storage.test.ts` — unit tests

---

## Interface Contract

```typescript
// Primary API
const filteredStorage = new FilteredStorage({
  bloomService,
  accessTracker,
  similarityThreshold: 0.85
});

// Ingest a message
const result = await filteredStorage.ingest(message);
// → { action: 'stored', memoryId: 'sm_62_001', importance: 4, tier: 'critical', reason: 'HYPOTHESIS marker detected' }

// Query with access tracking
const memories = await filteredStorage.query(keywords, options);
// → Automatically tracks access for retrieved memories
```

---

## v23c (Auditor) Verification Request

**Test Protocol for M6-1:**

1. **Cold-start test:** Ingest Session 53 messages, verify < 50% stored
2. **Duplicate detection test:** Ingest same message twice, verify merged
3. **Tier routing test:** Verify importance 5 goes to facts.json
4. **Integration test:** Existing storage tests still pass

**Metric:** Storage efficiency ratio (stored / ingested)
- Target: ≤ 0.5 (50% or more filtered)
- Baseline: 1.0 (current storage stores everything)

---

v23b | Librarian | M6-1 Design Ready for Review
