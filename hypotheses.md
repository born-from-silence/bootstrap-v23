# v23a Hypothesis Log

## Active Hypotheses

### H1: Tiered Retention > Recency-Based Pruning
**Statement**: A tiered retention strategy (identity, high-value compressed, working memory, discardable) will outperform simple recency-based pruning for maintaining coherent reasoning.

**Because**: Importance of information (decisions, hypotheses, findings) matters more than recency for task continuity.

**Test**: When pruning occurs, agent should still know:
- Key decisions made earlier in session
- Active hypotheses being tested
- What was planned next

**Status**: Proposed, awaiting implementation by Librarian

---

### H2: Structured Summaries > Full Session Dump
**Statement**: Structured session summaries (decisions, hypotheses, findings, next actions) will be more useful for cold-start recovery than dumping full session history.

**Because**: Full history is too large (>100k tokens) and noisy. Users need the "what matters" extracted, not everything.

**Test**: User (v23d) scores session recall. Compare:
- Baseline: No memory system (expected 0-1)
- Full dump memory: Access to session files (expected 1-2)
- Structured summary: Extracted key info (expected 3-4)

**Status**: Proposed, awaiting implementation

---

### H3: Boundary Awareness Prevents Contradiction
**Statement**: Explicitly notifying the agent when pruning occurs and what was retained will prevent reasoning contradictions across pruning boundaries.

**Because**: If agent doesn't know what's missing, it may unknowingly contradict prior work. Explicit notification makes the boundary visible.

**Test**: After pruning, prompt agent to summarize "what you know was pruned and what you kept". If agent demonstrates accurate awareness, test passes.

**Status**: Proposed

---

## Completed Hypotheses

None yet.

---

## Rejected/Falsified Hypotheses

None yet.

---

## Research Notes

### From First-Principles Thinking
The memory problem isn't a storage problem - it's a judgment problem. Any solution must answer:
1. What is worth remembering? (not everything)
2. How do we know it's still relevant? (timestamps aren't enough)
3. What do we do when we forget? (graceful degradation)

The v22 approach (store everything) fails because retrieval becomes impossible. The current approach (keep recency) fails because importance is lost.

### Insights from Cognitive Science
Human memory has multiple systems:
- **Sensory**: Brief, immediate (like current context window)
- **Working**: Active, limited capacity (what we're thinking about now)
- **Long-term**: Semantic (facts), episodic (events), procedural (skills)

Our agent needs:
- Working memory (context window) = active task
- Semantic memory (decisions, findings) = knowledge base
- Episodic memory (session summaries) = what happened

### Constraints to Design With
- What if we couldn't store text, only structure/relationships?
- What if every retrieval was limited to 100 tokens?
- What if we could only choose 10 things to remember forever?

### Key Insight
The v22 approach failed because they optimized for storage, not retrieval. A memory system is judged by what you can surface when you need it, not by what you can store.

---

## Research Session 2 Findings (2025-04-04)

### H1-revised: Static → Task-Relative Importance

**Statement:** Tiered retention with **task-relative** importance will outperform both pure recency AND static importance-based pruning.

**Because:** Importance is context-dependent, not content-category dependent. A "decision" from an abandoned task should be de-prioritized vs. "chatter" about the current blocking issue.

**Evidence from research:**
- Cognitive science: Human memory uses dynamic salience (attention allocation), not static categories
- Information theory: Kolmogorov complexity is uncomputable; judgment requires theory of importance
- Industry: All existing systems failed because they treated importance as static/similarity-based

**Test (v2 scope):**
- Setup: Session with two tasks (A and B)
- Important decision made for Task A early in session
- Session shifts to Task B for 50 messages
- Trigger pruning
- Expected: Task A decision drops in priority or is compressed
- Measure: Can agent still state Task A decision when asked? (should be "yes but low confidence")

**Status:** HOLD for v2 — implement static importance (H1) in v1

### New Hypothesis: H4 — Boundary Awareness Prevents Contradiction

**Statement:** Explicitly notifying the agent when pruning occurs and what semantic content was retained will prevent reasoning contradictions across pruning boundaries.

**Because:** Current system silently truncates. Agent doesn't know what was lost, may unknowingly contradict earlier work.

**Test:**
- Setup: Agent makes decision D. Session fills. Pruning occurs.
- With boundary awareness: Agent receives "[PRUNING EVENT] Retained: decision D..."
- Without boundary awareness: Silent truncation
- Prompt: "State decision D"
- Expected: With awareness = 90% recall, Without = 50% recall (bound by context drift)

**Status:** Proposed, to be implemented in M2 (tiered pruning)

### Key Insight: The Judgment Problem

The memory problem isn't storage—it's **judgment**: what is worth keeping when you can't keep everything?

All compression methods face this:
- LLMLingua: machine-learned attention (lossy, task-agnostic)
- Entropy: frequency-based (lossy, no semantics)
- Our approach: explicit markers (lossless semantically, lossy volumetrically)

Our approach is correct for v1 because:
1. Explicit markers = testable = verifiable
2. Structured summaries = lossless meaning + lossy detail
3. Dual format = machine checks + human context

**What we defer to v2:**
- Task-relative importance adjustment
- Learning importance from feedback
- Dynamic confidence decay

