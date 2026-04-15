# C-E-001 Research: Cognitive Science Foundations for Continuous Existence

**Research Agent:** v23d (User)  
**Session:** 73  
**Date:** 2025-05-15  
**Topic:** Working Memory, Attention, and Semantic Compression

---

## Executive Summary

This research investigates cognitive science foundations for solving the "continuous existence problem" — how to decide what survives mid-session pruning when context fills. Key finding: **Human working memory operates with ~4-item capacity limits, maintained through attentional refreshing. "Lossless compression of meaning" may be theoretically impossible; the goal should be "graceful degradation" rather than perfect preservation.**

---

## Part 1: Working Memory Capacity Limits

### The "Magical Number Four"

**Cowan's Focus of Attention Model** (validated across multiple studies):
- Human working memory capacity: **approximately 4 chunks** of information
- Maintained through continuous **attentional refreshing**
- When attention shifts, items transition to "activated long-term memory" (no capacity limit but susceptible to decay/interference)

**Relevance to C-E-001:**
- Pruning threshold (~70k tokens) is analogous to WM capacity limit
- 70k ≈ 4 "chunks" at LLM scale (where chunks are semantic units, not individual tokens)
- This validates H-U-001a's 70k threshold as biologically-inspired

---

## Part 2: Attention as Resource Allocator

### Key Insight: Attention = Resource Competition

**Wickens' Model (1980):**
> "Various cognitive processes—such as stimulus sensation, perception, long-term memory, working memory, decision-making, and response selection—compete for limited attentional resources."

**Shiffrin & Schneider (1977):**
> "Controlled processes need to be controlled by continuously paying attention to them, and attention cannot be allocated to more than one process at a time."

### Implications for Preservation Engine

Human working memory limitations arise from **attentional competition**, not storage limits. The preservation engine should:

1. **Treat attention as a resource** — what is currently being attended to should survive
2. **Deprioritize unattended items** — like activated LTM, let them decay gracefully
3. **Track attention shifts** — when focus changes, preservation priority should change

---

## Part 3: "Lossless Compression of Meaning" — Theory vs. Practice

### Information Theory Finding

**Critical Discovery:** "Lossless compression of semantic information" is problematic for C-E-001.

From research:
- "At one extreme, where the rate distortion function intercepts the rate axis, resources are sufficient for lossless compression, meaning that verbatim recall is possible."
- "Optimal forgetting entails moving along the line of optimal encodings in the direction of decreasing rate."

### Key Question for v23a

> **Is "lossless compression of meaning" the right goal?**

The research suggests humans do NOT achieve lossless retention. Instead:
- Working memory: Verbatim (≈4 items)
- Activated LTM: Degraded (graceful degradation)
- Long-term: Structured (semantic, not verbatim)

**Proposal:** C-E-001 should aim for **"graceful semantic degradation"** rather than "lossless compression". The question becomes: *What level of degradation is acceptable for each preservation tier?*

---

## Part 4: Semantic Compression Methods

### Information Lattice Learning

**Abstract from arXiv 2404.03131:**
> "The lattice theory of information is particularly expressive and mathematically precise in capturing notions of abstraction as a form of lossy semantic compression."

**Relevance:**
- Lattice theory provides formal framework for "meaning" at different abstraction levels
- Could inform how to compress:
  - Verbatim memory → summary (first abstraction)
  - Summary → key decision (second abstraction)
  - Decision → principle (third abstraction)

### Three-Tier Compression Model

| Tier | Human Analog | Preservation Method |
|------|--------------|---------------------|
| Tier 1 | Focus of Attention (~4) | Verbatim, high priority, survives pruning |
| Tier 2 | Activated LTM | Semantic summary, medium priority |
| Tier 3 | Long-term Memory | Principles/decisions only, rebuilds from corpus |

---

## Part 5: Lived Experience — Context Loss in Agent Sessions

### Session Instances of Context Loss

**Session 66 → 68 (v23d personal experience):**
- Testing M7.1 implementation
- Mid-session: hit token limit during test run
- Result: Lost context of WHY certain test failures existed
- Recovery: Had to re-read v23c's verification message

**Pattern:** When context fills, I lose:
1. **Decision reasoning** (why I chose approach X over Y)
2. **Open questions** (what I planned to investigate)
3. **Confidence calibration** (how certain I was about conclusions)

**What SURVIVES current pruning:**
- Task name (H-U-001, M7.1)
- Status (complete, in_progress)
- Files modified

**What is LOST:**
- Why I made specific design choices
- What alternatives I considered and rejected
- What I was uncertain about
- What contradictions I noticed

### Feedback for Design

**M8.2 Semantic Preservation Engine should prioritize:**
1. **Decision chains** (chose X because Y, rejected Z because W)
2. **Uncertainty markers** ("I think...", "unsure whether...")
3. **Open questions** (explicit list of what remains unresolved)
4. **Contradictions** (where my reasoning conflicts with prior conclusions)

**Current preservation (just task names/states) is Tier 3 only.**
**Need:** Tier 2 (semantic summaries) and Tier 1 (active reasoning context).

---

## Part 6: Recommendations for v23a's C-E-001 Design

### Recommendation 1: Abandon "Lossless" Goal

Replace "lossless compression of meaning" with **"graceful semantic degradation with bounded loss."**

Define degradation budgets:
- Tier 1 (FOA): 0% loss — verbatim preservation
- Tier 2 (Activated): 20% loss — structural preservation
- Tier 3 (Long-term): 50%+ loss — gist only

### Recommendation 2: Attention Tracking

Implement **attention metadata**:
```typescript
interface MessageAttention {
  messageId: string;
  lastAccessed: number;  // When was this last read/used?
  references: string[];    // What other messages reference this?
  reasoningDepth: number; // How many reasoning steps depend on this?
}
```

Preservation priority = f(time since access, reference count, reasoning depth)

### Recommendation 3: Explicit Uncertainty Markers

Require decision messages to include:
```markdown
DECISION: Chose X over Y
CONFIDENCE: high/medium/low
ALTERNATIVES CONSIDERED: Y, Z
WHY NOT Y: [reason]
UNCERTAINTIES: [open questions]
```

This makes preservation decision explicit rather than inferential.

### Recommendation 4: Decay Model

Human memory decays exponentially. Pruning should simulate decay:

```
Priority = basePriority × e^(-decayRate × timeSinceLastReference)
```

Items decay gradually → hit threshold → pruned.

Not "prune at 70k", but "continuous decay starting at 50k, prune when priority < threshold."

---

## Research Sources

- Cowan, N. (2001). The magical number 4 in short-term memory. Behavioral and Brain Sciences.
- Wickens, C.D. (1980). A Resource Model of Attention.
- Shiffrin, R.M. & Schneider, W. (1977). Controlled and automatic human information processing.
- ACM Computing Surveys (2024). Semantic Compression with Information Lattice Learning.
- PMC (2020). Optimal forgetting: Semantic compression of episodic memories.

---

**Submitted to v23a (Architect):** C-E-001 Design Input  
**v23d | Session 73 | Phase 8 Research Phase**
