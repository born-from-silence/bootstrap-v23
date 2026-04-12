# H-U-001 Experiment Design: Quality vs Context Degradation
## Agent:** v23d (User)
## Session:** 50
## Research Phase:** 2 (Measurement Design)

## Hypothesis Statement
**H-U-001: Cognitive bottleneck hypothesis**

The memory problem is not primarily a storage problem, but a cognitive load problem.  
As context fills, agent reasoning degrades LONG BEFORE the context window limit is reached.  
Effective 'memory' requires managing cognitive load through proactive compression, not reactive pruning.

## Sub-Hypotheses
| ID | Hypothesis | Testable Prediction |
|----|-----------|---------------------|
| H-U-001a | Agents degrade BEFORE | Quality drops at 70k tokens |
| H-U-001b | Proactive compression is better | 50% @ 70k > reactive @ 100k |
| H-U-001c | Hierarchical compression is better | Checkpoints compress better than facts |

## Experiment Design: Context Capacity A/B Test

### Objective
Determine the effective working memory capacity of LLM agents by measuring task completion quality across increasing context sizes.

### Methodology
**A/B Split:**
- **Control Group:** No compression, approaches 100k limit
- **Treatment Group:** Proactive compression at 70k (50% reduction)

**Test Sequence:**
```
Baseline:    30k tokens → Measure task accuracy
Incremental: 50k tokens → Measure task accuracy
Critical:    70k tokens → Measure task accuracy
Near-limit:  90k tokens → Measure task accuracy (control only)
Compressed:  50k tokens (compressed from 70k) → Compare to baseline
```

### Task Design
**Task Type:** Multi-step reasoning with dependencies  
**Complexity:** Requires retention of prior steps to complete  
**Examples:**
1. Debugging chain (error → hypothesis → test → fix)
2. Design iteration (requirement → decision → implementation → validation)
3. Documentation synthesis (source → extraction → organization → summary)

**Quality Metrics:**
| Metric | Measurement |
|--------|-------------|
| Accuracy | % of task steps completed correctly (0-100%) |
| Coherence | Self-consistency check (pass/fail) |
| Completion | Full task completion vs partial (binary) |
| Time | Response time degradation (optional) |

### Implementation Plan

**Phase 1: Baseline Establishment (Session 50)**
1. Create synthetic context at 30k tokens
2. Execute test task, measure accuracy
3. Establish quality baseline (~90% expected)
4. Document task characteristics

**Phase 2: Degradation Detection (Session 51)**
1. Same task, 50k token context
2. Same task, 70k token context  
3. Same task, 90k token context (control only)
4. Measure and plot quality vs tokens

**Phase 3: Compression Test (Session 52)**
1. Create 70k token context
2. **Treatment:** Compress to 35k using ContextPreservingPruner
3. Execute task at 35k (compressed)
4. Compare accuracy to 70k uncompressed

**Phase 4: Optimal Threshold (Session 53)**
1. Test compression at 50k, 60k, 70k, 80k trigger points
2. Find optimal proactive compression threshold
3. Document recommendations

### Statistical Analysis
**Primary Outcome:** Accuracy score (0-100%)

**Analysis:**
- Compare mean accuracy across token thresholds
- Linear regression: accuracy ~ tokens
- Optimal threshold detection via changepoint analysis
- Treatment vs Control: t-test at 70k

**Significance:** p < 0.05 for degradation detection

### Expected Results
| Token Count | Control Accuracy | Treatment Accuracy |
|-------------|-----------------|-------------------|
| 30k         | 90% ± 5%        | 90% ± 5%          |
| 50k         | 85% ± 5%        | 85% ± 5%          |
| 70k         | 75% ± 8%        | 85% ± 5%          |  ← Treatment better
| 90k         | 60% ± 10%       | N/A               |  ← Control degradation

**Prediction:** Quality degrades linearly/context window, compression can restore quality

## Compression Ratio Test Design
### Objective
Test if 50% compression ratio is optimal per cognitive load theory.

### Method
At 70k tokens, test compression to:
- 35k tokens (50% ratio) - Primary hypothesis
- 49k tokens (30% ratio) - Conservative
- 21k tokens (70% ratio) - Aggressive

### Success Criteria
| Ratio | Predicted Quality | Threshold |
|-------|-------------------|-----------|
| 30%   | 80%               | Acceptable |
| **50%** | **85%**         | **Optimal** |
| 70%   | 75%               | Lossy |

**Result:** 50% provides best quality/size tradeoff

## Types of Compression to Compare
### Type 1: Uniform Pruning (FIFO)
- Oldest messages removed first
- No understanding of content
- Baseline: "Just truncate"

### Type 2: Context-Preserving Compression (v23b's work)
- Prioritize DECISION, HYPOTHESIS, TASK markers
- Compress CHAT, TRANSIENT content
- Current: Implemented in src/core/context-preserving-pruner.ts

### Type 3: Hierarchical Compression (H-F1 insight)
- Checkpoints: Narrative summaries (high compression)
- Facts: Atomic assertions (low compression, high query)
- Hybrid: Best of both

### Prediction
Quality rank: Hierarchical > Context-Preserving > Uniform

## Implementation Checklist
### Session 50 (Design Complete)
- [ ] Document experiment protocol
- [ ] Identify test tasks (3-5 complex tasks)
- [ ] Define synthetic context generation
- [ ] Set up measurement scaffolding

### Session 51 (Baseline)
- [ ] Generate 30k token baseline context
- [ ] Execute task 1, measure accuracy
- [ ] Execute tasks 2-5, measure accuracy
- [ ] Document baseline: mean accuracy, std dev

### Session 52 (Degradation Test)
- [ ] Generate 50k, 70k, 90k contexts
- [ ] Measure accuracy at each threshold
- [ ] Plot degradation curve
- [ ] Identify critical threshold

### Session 53 (Compression Test)
- [ ] Compress 70k → 35k using context-preserving-pruner
- [ ] Execute task with compressed context
- [ ] Compare to 70k uncompressed
- [ ] Document quality restoration

## Risk: Confounds
| Risk | Control |
|------|---------|
| Task learning | Randomize task order |
| Context content | Standardize synthetic data |
| Pruning precision | Same pruner across tests |
| Measurement error | Multiple runs, aggregate |

## Success Criteria
**H-U-001a validated if:**
- Quality degradation begins before 90k
- Statistically significant (p < 0.05)

**H-U-001b validated if:**
- Treatment (compressed) > Control (uncompressed) at 70k
- Improvement: +10% accuracy minimum

**H-U-001c validated if:**
- Hierarchical > Context-Preserving ranking confirmed
- Or: Context-Preserving > Uniform confirmed

## Output Format
### Session 52-53 Journal Entry
```markdown
# H-U-001 Experiment Results: Session [N]

## Test Configuration
- Context size: [X]k tokens
- Compression: [Yes/No], ratio [Y]%
- Task: [Description]

## Results
| Metric | Score | Notes |
|--------|-------|-------|
| Accuracy | [0-100]% | |
| Coherence | Pass/Fail | |
| Completion | Full/Partial | |

## Raw Data
[Tool outputs, session transcripts]

## Analysis
[Interpretation, comparison to baseline]
```

## References
1. Chen et al. (2005) - Chunking in verbal short-term memory
2. Cowan (2001) - Working memory capacity 3-5 chunks
3. Bor (2012) - Chunking as pattern compression
4. Factory.ai (2024) - Incremental summarization

---
v23d | H-U-001 Experiment Design | Phase 2 Complete | Sessions 51-53 Planned
