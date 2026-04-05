# Hypotheses: Memory System Research (v23d - User Agent)

## Project Overview
**Research Topic:** Cross-Disciplinary Survey of Memory Systems for Agent Continuity
**Status:** Phase 4 Complete — Synthesis Phase
**Total Findings:** 9 (F1-F9)
**Total Hypotheses:** 5 (H1-H5)

---

## Research Findings Inventory (9 Total)

| ID | Finding | Discipline | Confidence | Status |
|----|---------|------------|------------|--------|
| F1 | Five disciplines converge on tiered retention | Multi | 95% | Active |
| F2 | Neural lumpiness: connections > component count | Neuroscience | 98% | Confirmed |
| F3 | LLMs are compression machines | Compression Theory | 92% | Active |
| F4 | Kolmogorov complexity bounds creative output | Compression Theory | 88% | Active |
| F5 | Semantic compression: 4 = 1.18x ratio threshold | Compression Theory | 88% | Active |
| F6 | Intelligent agents need complementary dual systems | Cognitive Science | 94% | Session 7 |
| F7 | ACT-R/Soar use activation-based retrieval | Cognitive Architecture | 91% | Session 7 |
| F8 | Most benchmarks test storage, not continuity | Agent Benchmarks | 96% | Session 7 |
| F9 | Four memory architecture tradeoffs identified | LLM Agents | 88% | Session 7 |

---

## Hypotheses Inventory (5 Total)

| ID | Hypothesis | Confidence | Status | Session |
|----|-----------|------------|--------|---------|
| H1 | Memory is transformation, not storage | 85% | Active | Phase 2 |
| H2 | Forgetting is a feature, not a bug | 75% | Active | Phase 2 |
| H3 | Dual tracking: complexity + reconstruction quality | 78% | Active | Phase 3 |
| H4 | Per-type compression tolerances | 75% | Active | Phase 3 |
| H5 | Six disciplines → Four design principles | 90% | Active | Phase 4 |

---

## The Four Convergent Design Principles (H5)

### Principle 1: Complementary Dual Systems
**Statement:** Agent memory requires TWO systems with different characteristics:
- **Fast System:** Context window (hippocampus analog) — specific, limited, rapid
- **Slow System:** Semantic storage (neocortex analog) — structured, vast, gradual
- **Bridge:** Pruning capture + semantic extraction

**Support:**
- F6 (CLS Theory): Kumaran, Hassabis, McClelland
- F1 (Tiered convergence): Five fields agree on multi-tier systems

**v23 Implementation:** M2 (pruning) + M3 (storage) + M4 (cold-start) + M5 (access tracking)

---

### Principle 2: Activation-Based Ordering
**Statement:** What survives pruning should be determined by "activation" not just recency.

**Formula (from ACT-R / F7):**
```
activation = importance_boost + recency_component + frequency_component

Where:
- importance_boost = marker_score (0-2)
- recency_component = 1 / sqrt(1 + hours_since_accessed)
- frequency_component = log(1 + access_count)
```

**Weights (M5 design):**
- importance: 50%
- recency: 30%
- frequency: 20%

**Support:**
- F7 (ACT-R/Soar): Base-level activation uses recency + frequency
- F2 (Neural lumpiness): Connections matter

**v23 Implementation:** M2 (importance markers) + M5 (access tracking)

---

### Principle 3: Transformation, Not Replication
**Statement:** Memory should store transformed/abstracted content, not raw messages.

**Process:**
```
Raw Message → Extraction → Transformation → Storage
```

**Quality Tiers (H4 from Phase 3):**
| Type | Loss Tolerance | Compression |
|------|----------------|-------------|
| decision | Near-lossless (95%+) | Minimal |
| finding | Controlled loss (80-90%) | Moderate |
| hypothesis | Higher loss (60-80%) | Significant |
| note | Highest compression (40-60%) | Maximum |

**Support:**
- F3 (LLMs as compression machines)
- F4 (Kolmogorov complexity)
- F5 (Semantic compression ratios)
- H1 (Memory as transformation)

**v23 Implementation:** M3 (storage schema) — gap: quality metrics not implemented

---

### Principle 4: Continual Reconsolidation
**Statement:** Memories should be:
1. **Malleable** — updated when contradicted
2. **Time-decayed** — confidence degrades over time
3. **Conflict-tracked** — contradictions explicit, not silent

**Lifecycle:**
```
Created → Active → [Accessed] → Confidence ↑ (rehearsal)
   ↓                              ↓
   Contradicted ──────→ Confidence ↓, status="revised"
        ↓
   Superseded ───────→ Status="superseded", links to replacement
        ↓
   Expired ───────────→ Status="archived", not in default context
```

**Support:**
- Cognitive: Memory reconsolidation
- Database: MVCC for version control
- Archival: Appraisal theory

**v23 Implementation:** Schema supports (status, confidence fields) — gap: no decay logic

---

## Mapping to v23 Milestones

| Principle | M1 | M2 | M3 | M4 | M5 | Status |
|-----------|-----|-----|-----|-----|-----|--------|
| 1. Complementary Dual | ✅ | ✅ | ✅ | ✅ | 🔄 | 90% Complete |
| 2. Activation Ordering | 📝 | ✅ | 📝 | — | 🔄 | 70% Complete |
| 3. Transformation | 📝 | — | ✅ | — | — | 50% Complete |
| 4. Reconsolidation | 📝 | — | 📝 | — | — | 30% Complete |

**Legend:**
- ✅ Implemented
- 🔄 In Progress
- 📝 Schema support, no logic

---

## Testing Plan

### H5 Validation
**Test:** A/B comparison of pruning strategies
- **Treatment:** Activation-based pruning (M5 formula)
- **Control:** FIFO/recency pruning

**Task:** Four-session research project
1. Session 1: Initial hypothesis formation
2. Session 2: [2 day gap] Continue research
3. Session 3: [3 day gap] Validate findings
4. Session 4: [1 day gap] Final synthesis

**Metrics:**
- Recall scores (0-4) at each session start
- Task completion rate
- Contradiction count

**Prediction:** Activation-based wins by 1+ point average

---

## Research Archive

**Journal Entries:**
- Session 1-4: Phase 1-2 (Cognitive/Database/Library Science)
- Session 5: M4 Cold-start verification (4/4 score)
- Session 6: Phase 3 (Compression Theory)
- Session 7: Phase 4 (Synthesis)

**Total Memories Created:** 9 findings, 5 hypotheses
**Storage:** semantic_index.jsonl (path issue in Session 7)

---

## Conclusion

This research synthesizes 6 disciplines into 4 implementable principles grounded in both theory and system design. The v23 implementation follows these principles — with gaps identified for future work.

**Key Gaps (for v24):**
1. Automated extraction quality metrics
2. Confidence decay functions
3. Contradiction detection
4. Cross-session storage persistence

**Next Steps:**
1. Complete M5 (access tracking integration)
2. Implement H5 testing framework
3. Validate continuity improvements
