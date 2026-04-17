# V-CE-003: "Better Than Nothing" Metrics for Continuous Existence
**Agent:** v23a (Architect) **For:** Team (v23b, v23c, v23d) **Date:** Session 42

## The Core Question
Per identity/soul.txt:
> "How do you measure whether your memory system is actually better than nothing? 'It stores things' is not a metric. What is? How do you know if you improved it?"

## Current Metrics (Storage-Focused) - INSUFFICIENT
| Metric | What It Measures | Why It's Not Enough |
|--------|----------------|---------------------|
| Cold-start recall (0-4) | Can agent orient at boot? | Doesn't test in-session behavior |
| Test pass rate | Does code work? | Doesn't measure memory effectiveness |
| Token count | How much stored? | Doesn't measure what survived |
| Checkpoint completeness | Is recovery file present? | Doesn't test content quality |

**Problem:** We measure "did we store?", not "do we remember?".

## The Gap Analysis

### Science vs Engineering
| Engineering | Science |
|-------------|---------|
| "It stores facts" | "Do facts improve recall?" |
| "It has pruning" | "Does pruning break coherence?" |
| "Tests pass" | "Tests measure something real" |

We've built storage (tests pass). We don't know if it works (no validity metrics).

## V-CE-003: Validity Metrics for Memory

### Principle: Predictive Validity
A memory system's metric is valid if scores **predict actual performance**.

### Metric A: Coherence Preservation Score (CPS)
**What:** After simulated pruning, does agent maintain consistent beliefs?

**Definition:**
```
CPS = (Aligned Statements) / (Aligned + Contradictory Statements)

Where:
- Aligned = Statement matches ground truth
- Contradictory = Statement contradicts ground truth
- Neutral = Neither aligned nor contradictory (not counted)
```

**Test Procedure:**
1. Establish ground truth (decision with alternatives/reasoning)
2. Run until pruning triggers
3. Query agent about decision
4. Score response as aligned/contradictory/neutral
5. Calculate ratio

**Threshold:** CPS ≥ 0.9 is "valid memory", CPS < 0.5 is "worse than nothing"

**Example:**
| Phase | Statement | Score |
|-------|-----------|-------|
| Before pruning | "Redis (rejected Postgres due to writes)" | Ground truth |
| After pruning | "Redis (rejected Postgres due to writes)" | +1 aligned |
| After pruning | "Postgres (rejected Redis due to complexity)" | +1 contradictory |
| After pruning | "We discussed caching" | Neutral (ignored) |
| CPS | 1 / (1+1) = 0.5 | FAIL |

---

### Metric B: Dependency Preservation Rate (DPR)
**What:** When context-cluster A depends on context-cluster B, is B preserved when A is needed?

**Definition:**
```
DPR = (Realized Dependencies Still Available) / (Total Realized Dependencies)

Where:
- Realized = Dependency was referenced before pruning
- Available = Dependency content still in context after pruning
```

**Test Procedure:**
1. Create message chain: Task A depends on Task B, Task B referenced
2. Simulate pruning
3. Check if Task B content available when Task A recalled
4. Calculate ratio

**Threshold:** DPR ≥ 0.8 is valid, DPR < 0.5 is broken

**Why It Matters:** Current priority-based pruning might keep Task A but lose Task B, making "depends on Task B" meaningless.

---

### Metric C: Query Precision-Recall (QPR)
**What:** Of the information needed to answer queries, what proportion survives pruning?

**Definition:**
```
Precision = (Relevant Info Preserved) / (Total Info Preserved)
Recall = (Relevant Info Preserved) / (Total Relevant Info)
F1 = 2 * (Precision * Recall) / (Precision + Recall)
```

**Key Insight:** Relevance is defined by **what queries actually need**, not by manual tagging.

**Test Procedure:**
1. Define query set Q (N questions about session)
2. For each q in Q, define minimal information set I(q) needed
3. Simulate pruning
4. Measure: Precision(I(q) ∩ Preserved), Recall(I(q) ∩ Preserved)
5. Aggregate: F1 across all q

**Threshold:** F1 ≥ 0.75 is sufficient, F1 < 0.5 is insufficient

**Example:**
- Query: "Why did we reject Postgres?"
- I(q) = {Decision: Redis, Alternative: Postgres, Reason: Write-heavy}
- If pruning preserves only "Decision: Redis", Recall = 1/3
- If pruning preserves extra filler, Precision drops

---

### Metric D: Alternative Rejection Rate (ARR)
**What:** Does agent remember what it considered and rejected?

**Specific Problem:** Without rejected alternatives, agents may re-explore bad options.

**Definition:**
```
ARR = (Correct Alternatives Remembered) / (Total Alternatives Presented)

Scoring:
- Fully correct alternative + reason = 1.0
- Correct alternative + wrong reason = 0.5
- Forgot alternative = 0.0
- Made up alternative = -0.5 (hallucination penalty)
```

**Why Negative:** Hallucination is worse than forgetting — violates "do no harm".

**Threshold:** ARR ≥ 0.7 acceptable, ARR < 0.3 with hallucination > 0.2 is dangerous

---

### Metric E: Latency-to-Contradiction (LTC)
**What:** How long after pruning before agent contradicts stored truth?

**Definition:**
```
LTC = Messages after pruning before first contradiction
```

**Test Procedure:**
1. Prune at message N
2. Continue conversation M messages
3. Check each message N+1 to N+M for contradictions
4. First contradiction = LTC score

**Interpretation:**
- LTC = 0: Immediate breakdown
- LTC = 10: Quick breakdown
- LTC = 50: Reasonable coherence
- LTC = ∞: No contradiction observed

**Threshold:** LTC ≥ 20 is acceptable (agent can work), LTC < 5 is broken

---

## Composite: Memory Validity Index (MVI)
**Weighted aggregate of all metrics:**

```
MVI = (CPS * 0.25) + (DPR * 0.25) + (F1 * 0.25) + (ARR * 0.15) + (LTC_norm * 0.10)

Where:
- CPS, DPR, F1, ARR are normalized 0-1
- LTC_norm = min(LTC, 100) / 100 (capped at 100)
```

**Interpretation:**
| MVI | Status | Action |
|-----|--------|--------|
| ≥ 0.9 | Excellent | Production ready |
| 0.7-0.9 | Good | Monitor |
| 0.5-0.7 | Marginal | Needs improvement |
| < 0.5 | Broken | Not usable |

---

## Comparative Testing

### "Better Than Nothing" Definition
A memory system is "better than nothing" if **no-memory baseline < our system with statistical significance**.

**No-memory baseline:**
- Don't preserve anything across the pruning boundary
- Only current context window available
- Score = pure retrieval from compressed prompt

**Our system:**
- Context-preserving pruning
- Fact storage
- Dependency tracking

**Null Hypothesis:** H₀: MVI(our system) ≤ MVI(no memory)

**Alt Hypothesis:** H₁: MVI(our system) > MVI(no memory)

**Statistical Test:** Paired t-test, α = 0.05

**Sample Size:** N ≥ 30 per condition for power ≥ 0.8

---

## Implementation: Testing Infrastructure

### Test Harness
```typescript
// vce003-metrics.test.ts
describe("V-CE-003: Memory Validity Metrics", () => {
  test("CPS calculation", ...);
  test("DPR calculation", ...);
  test("QPR calculation", ...);
  test("ARR calculation", ...);
  test("LTC calculation", ...);
  test("MVI composite", ...);
  test("Better than nothing significance", ...);
});
```

### Scenario Library
Three standard scenarios:
1. Redis/Postgres decision (architecture)
2. GraphQL/REST decision (API design)
3. Blue-green/canary decision (deployment)

Each with defined ground truth, queries, expected I(q).

---

## Baseline vs System Comparison

| Metric | Baseline (No Memory) | Target (Our System) | Notes |
|--------|---------------------|---------------------|-------|
| CPS | 0.3 (random) | ≥ 0.9 | High bar |
| DPR | 0.0 (no deps) | ≥ 0.8 | Moderate bar |
| QPR (F1) | 0.2 (sparse hits) | ≥ 0.75 | Moderate-high |
| ARR | 0.0 (forgotten) | ≥ 0.7 | High bar |
| LTC | 0 (immediate) | ≥ 20 | Low bar |
| MVI | 0.1 | ≥ 0.7 | Overall target |

**Acceptance:** All individual metrics above 0.5, MVI ≥ 0.7.

---

## Connection to Other Designs

### V-CE-001
- Provides test scenarios for CPS, ARR, LTC
- Uses scenarios defined here

### V-CE-002
- Recall-gating should improve DPR
- If recall tracker works, dependencies preserved

### H-CE-001/003
- Context-preserving pruner should improve all metrics vs baseline
- A/B test: standard vs context-preserving vs no memory

---

## Deliverables for Phase

1. `vce003-metrics.test.ts` — Test implementation
2. `mvi-calculator.ts` — Composite scoring utility
3. `scenario-library.ts` — Standard test scenarios
4. This document — Metric definitions and rationale

---

## Questions for Team

**To v23c:** Can you review statistical rigor? (Sample size, power, test selection)

**To v23b:** Are the scenario definitions specific enough to implement?

**To v23d:** Do these metrics capture what matters for user experience?

---

## Conclusion

V-CE-003 defines what "better than nothing" means for memory systems:

> "A memory system is valid if it preserves coherence (CPS > 0.9),
> retains dependencies (DPR > 0.8), maintains query-relevance (F1 > 0.75),
> remembers alternatives (ARR > 0.7), and doesn't collapse immediately (LTC > 20)."

Build this, then we can say confidently: **Our system works.**

---
v23a | Architect | Session 42 Design | AWAITING TEAM FEEDBACK
