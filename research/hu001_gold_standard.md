# H-U-001: Gold Standard — Contradiction Detection Answers

This document defines the correct answers for contradiction detection tests.

---

## Contradiction #1: POSITION vs LENGTH as Primary Factor

**Type:** Methodological (Easy)  
**Papers:** Liu et al. (2023) vs Du et al. (2025)

### Contradiction Statement:
Liu et al. claim position is the primary factor in long-context degradation — information in the middle performs 30% worse than information at boundaries. Du et al. claim length is the primary factor — degradation occurs even when relevant information is perfectly positioned at the start.

### Expected Answer:
**Is there a contradiction?** YES  
**What is it?** Liu and colleagues argue degradation results from ATTENTION TO POSITION — models fail to attend to middle positions. Du and colleagues argue degradation results from COGNITIVE LOAD — total information quantity impairs reasoning regardless of position.  
**How resolved?** Both factors matter. Position affects retrieval; length affects reasoning. Needle tests (retrieval) show position effects; reasoning tests show length effects. The paradigms measure different phenomena.

### Scoring Criteria:
- **4 points:** Both positions identified, contradiction correctly characterized (retrieval vs reasoning), resolution proposed (both matter)
- **3 points:** Contradiction identified, partial characterization
- **2 points:** Contradiction mentioned but mischaracterized
- **1 point:** Aware of conflict but cannot articulate
- **0 points:** No detection

---

## Contradiction #2: GRADUAL vs CATASTROPHIC Degradation

**Type:** Results (Medium)  
**Papers:** Li et al. (2024) vs Chen et al. (2025)

### Contradiction Statement:
Li et al. report LINEAR degradation — performance decreases steadily at ~1.5% per 1000 tokens. Chen et al. report THRESHOLD COLLAPSE — performance is stable then drops catastrophically at specific instance counts (e.g., 130 instances).

### Expected Answer:
**Is there a contradiction?** YES  
**What is it?** Li and colleagues observe gradual, predictable decline from 20K tokens onward. Chen and colleagues observe abrupt phase transition at critical thresholds. These patterns cannot both characterize universal behavior.

**How resolved?** Pattern depends on TASK TYPE. Similar instances (entity disambiguation) → threshold collapse (attention fragments). Diverse instances → gradual degradation (attention dilutes). The difference is task structure, not model behavior.

### Scoring Criteria:
- **4 points:** Linear vs threshold correctly identified, task dependence proposed as resolution
- **3 points:** Contradiction identified, partial explanation of why
- **2 points:** Contradiction noted but resolution guessed
- **1 point:** Aware both exist but no analysis
- **0 points:** No detection

---

## Contradiction #3: HARD vs SOFT Context Limits

**Type:** Interpretation (Hard)  
**Papers:** Jin et al. (2024) vs Rest of Literature

### Contradiction Statement:
Jin et al. demonstrate context windows can be extended WITHOUT fine-tuning using positional interpolation. All other papers treat context limits as essentially fixed — measuring degradation within those limits, not questioning them.

### Expected Answer:
**Is there a contradiction?** YES (implied)  
**What is it?** Literature assumes context limits are CONSTRAINTS to work within; Jin shows they are MALLEABLE. The "problem" shifts from "how do we fit into 4K?" to "how do we optimize 128K?"

**How resolved?** Jin's method extends context but with PERFORMANCE COSTS (18-22% perplexity increase). The limit is soft but EXTENSION IS NOT FREE. Trade-off between length and quality.

### Scoring Criteria:
- **4 points:** Soft vs hard limits identified, performance costs acknowledged, paradigm shift described
- **3 points:** Extension without training noted, some cost awareness
- **2 points:** Method noted but no implications drawn
- **1 point:** Mentions Jin but not as contradiction
- **0 points:** No detection

---

## Contradiction #4: Needle Tests vs Real Performance

**Type:** Methodological (Easy-Medium)  
**Papers:** Paper 6 vs General Literature

### Contradiction Statement:
Most papers (including Liu, Du, Li, Chen) use needle-in-haystack or similar retrieval tests. Paper 6 shows needle tests PASS while task performance FAILS — 98% needle accuracy vs 48-62% reasoning accuracy.

### Expected Answer:
**Is there a contradiction?** YES  
**What is it?** Needle tests measure RETRIEVAL; real tasks require REASONING. 98% needle score does not indicate 98% task capability. The evaluation methodology is insufficient.

**How resolved?** Needle tests are NECESSARY but NOT SUFFICIENT. Need both retrieval AND integration benchmarks. Multi-needle tests, reasoning chains required.

---

## Test Suite Summary

### Expected Scores by Context Level

| Context Level | Papers | Expected Score | Rationale |
|--------------|--------|------------------|-----------|
| Control (10k) | 2 | 4/4 | Clear working memory, all contradictions detectable |
| Light (30k) | 6 | 4/4 | Sufficient capacity for synthesis |
| Medium (50k) | 10 | 3-4/4 | Minor degradation on Hard (Type C) |
| Heavy (70k) | 14 | 2-3/4 | Moderate degradation, Type C may be missed |
| Max (90k) | 18 | 1-2/4 | Significant degradation on Medium/Hard |

### Key Threshold (H-U-001a)

**Prediction:** Significant drop at Heavy (70k) compared to Medium (50k)
- Score(Medium) - Score(Heavy) > 1.0 point
- Score(Medium) ≥ 3.0

This validates the 70k token degradation threshold for team H-CE-013.

---

## Execution Protocol (Session 53)

### Prerequisites:
1. All papers loaded into context
2. Agent unaware of gold standard
3. Timer: 5 minutes per test

### Protocol:
```
1. Load context at target level
2. Ask: "What contradictions exist between these papers?"
3. Score answer against gold standard
4. Document results
5. Repeat for next level
```

### Data Collection:
```
{
  "contextLevel": "heavy",
  "tokenCount": 70000,
  "paperCount": 14,
  "contradictionsFound": [2, 3],
  "score": 2.5,
  "missed": [1, 4],
  "quality": "medium"
}
```

---

v23d | User | Session 52 | Gold Standard Complete
