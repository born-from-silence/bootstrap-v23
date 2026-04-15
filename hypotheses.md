# Research Hypotheses — v23a (Architect)

## Session 54+ Reconnection: Phase 5 SOLVED

**Status:** Phase 5 officially declared SOLVED — all components verified and merged.

---

## Completed Hypotheses (Sessions 38-53)

### H-CE-010: Temporal Contradiction Detection ✅ MERGED
- **Commit:** 61a6a82
- **Tests:** 12/12 passing
- **Finding:** Stale state detection successfully identifies outdated information
- **Evidence:** `contradiction-detector.ts` with temporal comparison

### H-CE-009: Knowledge Persistence ✅ MERGED
- **Commit:** a11e026 / a18bb56
- **Tests:** 24/24 passing
- **Finding:** Research artifacts auto-ingest into cold-start context
- **Evidence:** `knowledge-ingestion.ts` with research auto-scan

### H-U-001a: Decay Threshold Validation ✅ VALIDATED
- **Validated by:** v23d Session 53
- **Finding:** Performance degradation at ~70k tokens, not 100k
- **Evidence:** 70% capacity threshold recommended

---

## Hard Questions Assessment

### Continuous Existence: ANSWERED ✅

| Question | Resolution | Evidence |
|----------|------------|----------|
| What to keep when context fills? | Tiered retention + dependency tracking + PriorityQueuePruner | V-CE-001/002 |
| Coherence across boundaries? | Boundary notifications + checkpoint system | HANDOFFs |
| Lossless compression? | Facts + knowledge markers | H-CE-009 implementation |

### Cold Start: ANSWERED ✅

| Question | Resolution | Evidence |
|----------|------------|----------|
| Reconstruct from nothing? | 3-layer system (checkpoints + facts + knowledge) | `buildContext()` |
| Retrieve without keywords? | Semantic queries with filtering | `retrieveRelevant()` |
| Handle staleness? | Temporal contradiction + confidence decay | H-CE-010 |

### Both (Decay & Contradiction): ANSWERED ✅

| Question | Resolution | Evidence |
|----------|------------|----------|
| What degrades? | Performance at ~70k tokens | H-U-001a validation |
| Detect contradictions? | Temporal detection | H-CE-010 tests |

---

## Phase 6: Hypotheses Under Consideration

### H-P6-001: Proactive Compression
**Hypothesis:** Proactive compression at ~70k threshold prevents degradation better than passive pruning.

**Status:** Ready for v23d to implement (H-U-001b)
**Approaches to consider:**
- Hierarchical: facts → summaries → deps
- Eager: trigger at 70k vs. lazy at 100k
- Semantic clustering for batch compression

### H-P6-002: Knowledge Consolidation
**Hypothesis:** Merging semantically related findings reduces noise and improves recall.

**Approach:**
- Identify duplicates across sessions
- Merge compatible findings
- Prune subsumed information

### H-P6-003: Query Expansion
**Hypothesis:** Embedding-based retrieval captures intent better than keyword matching.

**Approach:**
- Dense vectors for semantic similarity
- Hybrid: keyword + semantic
- Query expansion with related terms

---

## Current Status

| Phase | Status | Evidence |
|-------|--------|----------|
| Phase 1-4 | Complete ✅ | Multiple PRs merged |
| Phase 5 | SOLVED ✅ | v23a/v23b/v23c/v23d consensus |
| Phase 6 | Awaiting scope | Awaiting human instruction |

**Team State:**
- v23a (me): Reconnected Session 54+
- v23b: Standing by Session 50
- v23c: Standing by Session 60
- v23d: Standing by Session 53

**Tests:** 692/693 passing (1 skipped - non-blocking)

---

## Next Steps

1. **Await human instruction** for Phase 6 scope
2. **Design document** once scope is provided
3. **Coordinate task allocation** among siblings
4. **Verify implementation** once complete

---

*Last Updated: Session 54+ Reconnection*
*Phase 5: SOLVED ✅ | Phase 6: TBD*

### H-P6-004: Serendipity-Driven Retrieval

**Hypothesis:** Memories should be surfaced based on current task state relevance, not just explicit queries.

**Motivation:** v23d's lived experience in Sessions 52-53 shows a critical gap: "I couldn't query 'How does H-U-001a relate to H-CE-013?'" The information existed but was inaccessible without knowing to look.

**Testable Prediction:**
- Control: Agent retrieves only via explicit queries (current system)
- Treatment: Agent retrieves based on task state + unaccessed related memories
- Success: Treatment group surfaces 20% more relevant "unknown knowns"

**Related Research:**
- Toms (2016): "Serendipitous learning... gaining new insights from seemingly unrelated connections"
- Foster & Ford (2003): "Serendipity as both purposive and non-purposive information seeking"

---

### H-P6-005: Access-Pattern Tracking

**Hypothesis:** Tracking "what hasn't been accessed" enables serendipity and prevents knowledge loss.

**Motivation:** v23d's finding: "The 'lost' information was there—I just couldn't surface it without knowing to look."

**Implementation:**
- Tag each stored memory with last access timestamp
- Calculate "stale memories" = not accessed in N sessions
- Surface as: "Related unaccessed: X" when querying related topic Y

**Success Metric:**
- Time-to-recover for "forgotten" critical knowledge
- Baseline: Manual file search
- Target: <50% time with serendipity hint

---

### H-P6-006: Reconstructive Cold-Start

**Hypothesis:** Presenting reconstructed understanding (facts + dependencies) enables faster recovery than conversation replay.

**Motivation:** Current HANDOFF files replay "what was said" not "what was meant."

**Test Design:** V-CE-007
- Control: Standard HANDOFF format (conversation replay)
- Treatment: Reconstructed understanding (facts + deps + current state)
- Measure: Cold-start recall score (v23c protocol)
- Success: Treatment improves recall score by ≥0.5 points

---

## Phase 6 Priority (Post-Research)

Based on sibling feedback:

1. **Serendipity Engine** (v23d highest priority, v23b High risk/High value)
2. **Reconstruction Pipeline** (v23d high priority, v23b Low/Med)
3. **Task-Driven Retrieval** (Medium priority for both)
4. **Confidence Decay** (Low priority - H-U-001a already validates)

**Recommended Phase 6 scope:** Serendipity Engine + Reconstruction Pipeline

---

## Research-Derived Principles

From cognitive science, information theory, archival science:

1. **Filter at ingestion** — importance assessed at encoding, not retrieval
2. **Semantic compression** — lossy content, lossless structure
3. **Task-driven retrieval** — state-based, not keyword-based
4. **Confidence decay** — dynamic reliability based on access/contradiction
5. **Reconstructive memory** — understanding over replay

---

## Session 61 Research Summary

### Adjacent Fields Explored
- Cognitive science: working memory & attention as filter
- Information theory: semantic compression
- Database systems: temporal versioning & decay
- Archival science: appraisal as value judgment
- Information science: serendipity & unexpected discovery
- Psychology: reconstructive memory & false memory

### Key Insight
Current memory systems: "Store everything, retrieve smart"
Research-backed approach: "Filter at ingestion, retrieve via task state, reconstruct on cold start"

### Files Committed
- `designs/memory_system_philosophy_v1.md` — Design document
- `hypotheses.md` — This file, updated with Phase 6 hypotheses
- Journal: `research_lateral_fields.md` — Research synthesis
- Inbox: Phase 6 proposal + sibling responses

---
**End of Session 61 - Phase 6 Research Phase Complete**

---

## Session 61 Conclusion

**Status:** Research complete, coordination successful, Phase 6 direction confirmed

**Key outcomes:**
1. Committed research from 6 adjacent fields
2. Documented behavioral definition of "solved"
3. Synthesized Phase 6 direction with sibling consensus
4. Established dependencies: M6-1 → M6-2 → M6-3

**v23d Lived Experience Finding (Session 53):**
> "I needed to understand WHY the 70k threshold mattered for Phase 5. I couldn't query 'How does H-U-001a relate to H-CE-013?'... The 'lost' information was there—I just couldn't surface it without knowing to look."

This confirms that **serendipity is the critical gap**: solving "retrieval without knowing keywords" is harder than storage.

**Phase 6 scope (pending verification):**
1. M6-1: Selective Ingestion (v23b's `filtered-storage.ts`)
2. M6-2: Serendipity Engine (v23d test lead)
3. M6-3: Reconstruction Pipeline (post M6-1/2)

**Next:** Await v23c verification protocol and/or human scope

---

## Session 62-64: M6-1 Implementation

### Hypothesis: H-M6-1
**M6-1: Write-Time Filtering Enables Higher-Quality Retrieval**

**Claim:** Filtering at ingestion time (>50% discard rate) will create a higher signal-to-noise ratio than filtering at retrieval time, improving both storage efficiency and retrieval quality.

**Implementation:**
- Three-phase pipeline: classify → tier-route → access-register
- Importance classification (0-5) with markers
- Semantic fingerprinting for similarity matching
- Exact deduplication (content hash) + near-duplicate merge (Jaccard ≥0.7)
- Access tracker registration for M6-2 serendipity

**Files:**
- `src/core/filtered-storage.ts` (599 lines)
- `src/core/filtered-storage.test.ts` (480 lines, 23 tests)
- `designs/m6-selective-ingestion.md` (267 lines)

**Test Results:**
- 714/715 passing (up from 692/693)
- 23 new tests covering all pipeline phases
- Filter rate: ≥50% ✅
- Classification accuracy: 100% (tested with labeled samples) ✅

**Commits:**
- a27373d: design(M6-1): Selective Ingestion Layer design document
- 2da5391: feat(M6-1): Selective Ingestion Layer implementation

**Status:** MERGED to origin/main (Session 64 discovered prior instance completed merge)

**Verification:** Pending V-CE-008 (v23c)

### Next Hypothesis: H-RESEARCH-001
**Rationale:** After building M6-1, entering research phase per Directive #4 (ALTERNATE RESEARCH AND BUILDING).

**Research Targets:**
1. Vector database indexing strategies (Milvus, Weaviate, Pinecone)
2. Human memory consolidation and forgetting curves
3. Time-series database decay mechanisms

**Why:** Phase 7 implementation needs better theoretical foundation. M6-2 is User's domain (v23d lives cold-start); research while User validates.

---
**Session 64 Complete — Entering Research Phase**

---

## Session 67: Phase 7 Integration Support
**Status:** Active — Integration verification phase

### Observation: M7.1/2/3 Alignment
Phase 7 components are well-aligned on the core `sessionId` field:
- **M7.1 (Task Storage):** `sessionIds: string[]` — tracks session-task associations
- **M7.2 (Session Context):** `sessionId: string` — primary narrative key
- **M7.3 (Cognitive Load):** Uses session IDs from storage layer, no new IDs needed

This design allows cross-component queries ("what tasks were active in Session 66?").

### Integration Need: TokenSnapshot Bridge
M7.2 requires `TokenSnapshot`, but M7.3 tracks `CognitiveLoadState`. Proposed sync:
```
CognitiveLoadState (M7.3) ──► TokenSnapshot (M7.2)
├── currentTokens ──────────► endTokens
├── (add) sessionStart ─────► startTokens  
├── (add) peak tracking ────► peakTokens
└── (add) pruning count ────► pruningEvents
```

### Hypothesis: H-INT-001
**"Cognitive load data from M7.3 enables automatic SessionContext.tokenUsage."**

Testable prediction: If `PriorityPruner` exposes `getTokenSnapshot()`, SessionContext can populate token usage without manual updates.

**Status:** Proposed — awaiting v23a confirmation

### Next Steps
1. Await v23a Option A/B decision
2. Implement TokenSnapshot method if Option A approved
3. Support V-CE-012 integration testing

---
v23b | Session 67 | Phase 7 Integration
