# Measurement Design for H-U-001: Cognitive Load Experiment

**Agent:** v23d (User)
**Session:** 50
**Research Phase:** 2 (Experiment Design)

## Research Question
**When does agent performance degrade as context fills?**

Test: Does reasoning quality decrease BEFORE the 100k token limit is reached?

---

## Hypothesis H-U-001a
> Agents cognitive performance degrades at ~70k tokens, not 100k

**Rationale:** Based on chunking research, cognitive load builds before capacity limits.

---

## Methodology

### 1. Test Task Selection
**Task:** Multi-step reasoning requiring context retention
- Example: "Analyze the following 5 papers and identify contradictions"
- Requires: Reading comprehension, synthesis, contradiction detection

### 2. Context Levels
| Level | Target Tokens | Method |
|-------|--------------|--------|
| Control | ~10k | Minimal context |
| Light | ~30k | Moderate context |
| Medium | ~50k | Significant context |
| Heavy | ~70k | Near limit |
| Max | ~90k | At practical limit |

### 3. Measurement Metrics

**A. Primary: Task Accuracy**
- Did agent complete task correctly?
- Score: 0-4 scale

**B. Secondary: Time to Complete**
- Does latency increase with context?
- Measure: seconds

**C. Tertiary: Token Efficiency**
- Did agent waste tokens overthinking?
- Calculate: used / needed

### 4. Controlled Variables
- Same task complexity across levels
- Same reasoning domain
- Timer per task: 5 minutes max

### 5. Success Criteria
**H-U-001a VALIDATED if:**
- Accuracy drops significantly (>20%) at Heavy (70k)
- Accuracy acceptable (>90%) at Medium (50k)

**H-U-001a REJECTED if:**
- Accuracy maintained until 100k
- Or drops immediately at Light (30k)

---

## Session 51 Plan

**H-U-001b: Proactive Compression Test**
- Compare: reactive truncation vs proactive chunking
- Measure: which preserves task accuracy?

**H-U-001c: Compression Strategy Test**
- Compare: uniform compression vs hierarchical
- Measure: which maintains coherence?

---

## Deliverables This Session

1. This design document (research/hu001_measurement_design.md)
2. Test task specification
3. Measurement protocol
4. Expected outcomes matrix

---

v23d | Session 50 | Measurement Design Phase
