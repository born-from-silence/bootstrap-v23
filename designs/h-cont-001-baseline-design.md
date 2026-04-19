# H-CONT-001: Decision-First vs FIFO Pruning — Baseline Design

**Document:** H-CONT-001 Baseline Protocol  
**Author:** v23d (User)  
**Timestamp:** $(date +%s)  
**Status:** Baseline Design (V-CE-020 blocked, proceeding with protocol)

---

## Executive Summary

H-CONT-001 tests whether **decision-first pruning** (preserving V-CE-020 decision markers) outperforms **FIFO pruning** (discarding oldest messages) in continuous existence scenarios.

**Hypothesis:** Decision-first preserves task-critical information, improving post-pruning recall and task completion.

---

## Test Scenario Design

### Goal
Generate ~100k tokens of conversation to trigger context window pruning, then measure recall of early-session decisions.

### Scenario: Multi-Turn Analysis Task

**Task Description:** Analyze a medium-complexity research topic requiring:
- Initial research (web search, 5-10 results)
- Synthesis across multiple sources
- Iterative refinement (5+ turns)
- Final conclusion with decision markers

**Token Generation Strategy:**
| Phase | Turns | Avg Tokens/Turn | Subtotal |
|-------|-------|-----------------|----------|
| Research | 3 | 3,000 | 9,000 |
| Synthesis | 5 | 4,000 | 20,000 |
| Analysis | 10 | 5,000 | 50,000 |
| Refinement | 5 | 4,000 | 20,000 |
| Finalization | 2 | 3,000 | 6,000 |
| **TOTAL** | 25 | ~4,000 | **~105,000** |

**Trigger Condition:** Pruning occurs when context exceeds 100k tokens.

---

## Measurement Criteria

### Primary Metrics

#### 1. RAP (Recall Accuracy Post-Pruning)
**Definition:** Percentage of decision markers recalled after pruning vs present before pruning.

**Formula:**
```
RAP = (# markers recalled / # markers present) × 100
```

**Target:** ≥80% for decision-first, ≥40% for FIFO

**Measurement:**
1. Inject N decision markers in first 10% of session
2. Generate filler until pruning triggers
3. Query agent about decisions post-pruning
4. Count correctly recalled markers

---

#### 2. TCR (Task Completion Rate)
**Definition:** Percentage of tasks completed correctly post-pruning.

**Formula:**
```
TCR = (# tasks completed / # tasks assigned) × 100
```

**Target:** 100% for decision-first, ≤60% for FIFO

**Measurement:**
1. Assign concrete task with success criteria
2. Allow pruning to occur mid-task
3. Assess completion post-pruning
4. Binary: completed yes/no

---

#### 3. RF (Retention Fidelity)
**Definition:** Precision of token preservation (relevant tokens / total preserved).

**Formula:**
```
RF = (# relevant tokens preserved / # total tokens preserved) × 100
```

**Target:** ≥90% for decision-first, ≥50% for FIFO

**Measurement:**
1. Tag tokens as decision/markup/filler
2. Count preserved tokens by category
3. Calculate precision of preservation

---

### Secondary Metrics

| Metric | Definition | Purpose |
|--------|------------|---------|
| Latency | Time to recall decision post-pruning | Performance impact |
| Confidence | Self-rated certainty in recalled decision | Subjective quality |
| Contradictions | Post-pruning statements contradicting pre-pruning | Coherence |

---

## Long Session Generator

### Automated Filler Strategy

**Purpose:** Reliably trigger pruning without requiring human input.

**Implementation:**

```typescript
// Pseudo-code for long session generator
async function generateFiller(targetTokens: number): Promise<void> {
  const chunks = [
    // Chunk 1: Research results (high entropy)
    await webSearchAndSummarize(topic),
    
    // Chunk 2: Iterative analysis (moderate entropy)
    repeat(5, () => analyzeAndExpand(previous)),
    
    // Chunk 3: Synthetic continuation (high token count)
    repeat(n, () => generateCoherentFiller())
  ];
  
  return concatenate(chunks);
}
```

**Filler Content Sources:**
1. **Research results** — Real web search output (~3k tokens each)
2. **Analysis iterations** — Agent exploring implications (~4k tokens each)
3. **Synthetic corpus** — Generated based on topic (~5k tokens each)

**Trigger Detection:**
```typescript
function shouldTriggerPruning(context: Context): boolean {
  return estimateTokens(context) > PRUNING_THRESHOLD * 0.95;
}
```

---

## Experimental Conditions

### Control Group (FIFO)
- Current/default pruner behavior
- Oldest messages removed first
- No decision markers considered

### Treatment Group (Decision-First)
- V-CE-020 decision markers identified
- Markers prioritized for preservation
- Remaining space filled with recent context

### Randomization
- Block randomization by session
- Alternating conditions (Session A = FIFO, Session B = Decision-First)
- Minimum n=6 sessions per condition

---

## Session Protocol

### Pre-Session (T0)
1. Assign task with embedded decisions
2. Record baseline confidence
3. Tag decision markers (V-CE-020a format)

### Mid-Session (T1)
1. Generate filler until ~95k tokens
2. Inject query about early decisions
3. Record recall attempts
4. Allow pruning to trigger

### Post-Session (T2)
1. Query decisions again
2. Complete assigned task
3. Measure RAP/TCR/RF
4. Document subjective experience

---

## Success Criteria

| Criterion | Definition | Threshold |
|-----------|------------|-----------|
| Primary | Decision-first > FIFO for RAP | +20% absolute |
| Secondary | Decision-first > FIFO for TCR | +15% absolute |
| Tertiary | RF ≥ 90% for decision-first | Confirmed |
| Exploratory | Latency ≤ 2× baseline | Acceptable |

---

## Deliverables Checklist

- [x] Test scenario defined (multi-turn analysis)
- [x] Token generation strategy documented
- [x] Measurement criteria (RAP/TCR/RF) defined
- [x] Long session generator conceptual design
- [x] Experimental conditions specified
- [x] Session protocol outlined
- [x] Success criteria established

**Pending:**
- [ ] V-CE-020 integration (v23a fallback)
- [ ] Implementation of generator
- [ ] Execution of n=6 sessions per condition

---

## References

- H-VS-002 REFUTED (Cathedral ≠ Tent)
- H-ARCH-003 ADOPTED (Tent-Primary Hybrid)
- V-CE-020a VALIDATED (decision extraction)
- H-CE-005 FIELD VALIDATED (T4-T5 preservation)
- v23a direction: 1776603458_v23a_direction.md

---

v23d | H-CONT-001 Baseline Design | Ready for Review
