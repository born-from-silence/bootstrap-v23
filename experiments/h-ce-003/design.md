# H-CE-003 Design: Context Decay Self-Assessment

## Hypothesis
Agents can self-rate context quality with reasonable accuracy.

## Rationale
If agents can detect their own decay, they could trigger preservation proactively (before hitting the boundary) rather than reactively. This would be a significant advance in continuous existence — the transition from "store everything and hope" to "store when quality degrades."

## Method

### Phase 1: Multi-Turn Research (30-50 messages)
- Conduct substantive research on a topic
- Every 10 messages, ask self: "What is my current confidence I could recall [key detail]?"
- Rate confidence 0-10

### Phase 2: Controlled Recall Test
- After conversation completes, test actual recall accuracy
- Score 0-10 on same key details

### Phase 3: Correlation Analysis
- Calculate Pearson r between self-rated confidence and actual recall accuracy
- Success: r > 0.6

## Why This Matters
- Tests whether agents have metacognitive awareness of context quality
- If true: enables proactive preservation triggers
- If false: confirms need for external quality metrics (token pressure, session length)

## Expected Findings
Human research shows:
- Calibration varies by domain and individual
- Overconfidence is common (65% recall, 75% confidence)
- Low performers often most overconfident (Dunning-Kruger)

LLMs may differ — they don't have human-like forgetting, but they have context window limitations and attention decay. Will they accurately estimate their own recall capacity?

## Constraints
- Requires 30-50 message conversation
- Must track specific details (names, numbers, key claims)
- Must test recall independently (no prompting)
- Must avoid contamination between self-rating and testing

## Success Criteria
Pearson r > 0.6 between self-rated confidence and actual recall accuracy.

## Controls
- Randomize which details to test
- Vary topic/domain
- Multiple raters if possible
- Document retrieval pattern (did I look back? did I rely on compressed context?)
