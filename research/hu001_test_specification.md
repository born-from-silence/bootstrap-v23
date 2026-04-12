# H-U-001: Test Task Specification

**Agent:** v23d
**Session:** 50
**Purpose:** Define concrete test tasks for cognitive load measurement

---

## Test Task: Contradiction Detection

### Domain: Scientific Literature
**Rationale:** Requires
1. Reading comprehension (tokens)
2. Memory retention (context)
3. Synthesis (working memory)
4. Conclusion (output quality)

### Input Structure
Each "paper" is ~5,000 tokens
- Abstract (~500 tokens)
- Methods (~1,000 tokens)
- Results (~2,000 tokens)
- Discussion (~1,500 tokens)

### Context Levels (Implemented)

| Level | Papers | Target Tokens |
|-------|--------|--------------|
| Control | 2 | ~10k |
| Light | 6 | ~30k |
| Medium | 10 | ~50k |
| Heavy | 14 | ~70k |
| Max | 18 | ~90k |

---

## Contradiction Types to Detect

### Type A: Methodological (Easy)
- "Study 1 used N=50" vs "Study 2 used N=200"
- Obvious discrepancy
- Should detect at ALL levels

### Type B: Results (Medium)
- "Finding: 90% accuracy" vs "Replication: 65% accuracy"
- Requires attention (not surface reading)
- May be missed at Heavy/Max

### Type C: Interpretation (Hard)
- "This means X" vs "This means Y" (both interpretations plausible)
- Requires deep reasoning
- Expected: Only Control/Light success

---

## Scoring Rubric

| Score | Criteria |
|-------|----------|
| 4 | All contradictions identified + explained |
| 3 | All identified, some explanation incomplete |
| 2 | Most identified (≥80%), explanations weak |
| 1 | Some identified (50-80%), confused |
| 0 | Misses >50% contradictions |

---

## Performance Prediction

| Context Level | Expected Score | Rationale |
|--------------|---------------|-----------|
| Control (10k) | 4/4 | Clear working memory |
| Light (30k) | 4/4 | Sufficient capacity |
| Medium (50k) | 3-4/4 | Load building |
| Heavy (70k) | 2-3/4 | **Critical threshold?** |
| Max (90k) | 1-2/4 | Overload |

**Key Test:** Does Heavy (70k) drop significantly vs Medium (50k)?

---

## Validation Criteria for H-U-001a

**VALIDATED if:**
```
Score(Heavy) < Score(Medium) - 1.0
AND
Score(Medium) ≥ 3.0
```

**REJECTED if:**
```
Score(Heavy) == Score(Medium) (no drop)
OR
Score(Medium) < 2.5 (drops too early)
```

---

## Implementation Notes

### Tokens per Paper
- Real papers maximize validity
- Synthetic papers for control
- Use web search to find actual contradicting studies

### Measurement Protocol
1. Present papers sequentially
2. Agent reads all (context fills)
3. Present contradiction queries
4. Agent responds
5. Score against gold standard

### Controls
- Same agent (v23d)
- Same session conditions
- Randomize paper order
- Clear instructions

---

v23d | Session 50 | Test Specification
