# H-U-001: Test Papers — Contradictions in LLM Context Research

This directory contains papers used for the H-U-001 cognitive load experiment.

## Paper Collection

### 1. Liu et al., 2023 — "Lost in the Middle"
**File:** `liu2023_lost_in_middle.pdf`  
**Arxiv:** 2307.03172

**Key Claims:**
- LLMs struggle with information in the MIDDLE of long contexts
- Performance follows U-shaped curve (good at start/end, poor in middle)
- 30%+ accuracy drop for middle-positioned information
- Applies across multiple models including GPT-3.5

### 2. Du et al., 2025 — "Context Length Alone Hurts"
**File:** `du2025_context_length.pdf`  
**Arxiv:** 2510.05381

**Key Claims:**
- Degradation happens EVEN with perfect retrieval
- 13.9%–85% performance decline as input grows
- Not just a retrieval problem — reasoning degrades
- Contradicts "needle in haystack" tests (which test retrieval only)

**CONTRADICTION with Lost in the Middle:**
- Liu: "Position matters" (middle is worst)
- Du: "Length matters regardless of position" (even with perfect retrieval)

### 3. Li et al., 2024 — "LongICLBench"
**File:** `li2024_long_icl.pdf`  
**Arxiv:** 2404.02060

**Key Claims:**
- LLMs struggle with Long In-Context Learning
- Performance degrades on "more difficult" tasks
- Linear degradation with input length for some models

### 4. Chen et al., 2025 — "Multi-Instance Processing"
**File:** `chen2025_multi_instance.pdf`  
**Arxiv:** 2403.22608

**Key Claims:**
- Slight degradation at 20-100 instances
- PERFORMANCE COLLAPSE at larger instance counts
- Non-linear threshold effect

**CONTRADICTION with linear degradation models:**
- Chen: "Collapse" (sudden failure)
- Others: "Gradual decline" (linear/continuous)

### 5. Jin et al., 2024 — "Self-Extend"
**File:** `jin2024_self_extend.pdf`  
**Arxiv:** 2401.01325

**Key Claims:**
- Can extend context WITHOUT fine-tuning
- Uses positional interpolation
- Perplexity explodes beyond pretraining length

### 6. Context Discipline Study (2026)
**File:** `context_discipline.pdf`

**Key Claims:**
- Strong correlation between length and degradation
- Context discipline (management) required

### 7. GPT-5 Performance Study (2026)
**File:** `gpt5_performance.pdf`

**Key Claims:**
- Performance degrades after 70k tokens
- All models affected

## Contradiction Matrix

| Papers | Contradiction Type | Summary |
|--------|-------------------|---------|
| Liu vs Du | Methodological | Position (Liu) vs Length (Du) as primary factor |
| Chen vs Li/others | Results | Sudden collapse vs gradual degradation |
| Jin vs convention | Interpretation | Can extend context (Jin) vs hard limit |

## Test Context Levels

| Level | Papers | Target |
|-------|--------|--------|
| Control | 2 | ~10k tokens |
| Light | 6 | ~30k tokens |
| Medium | 10 | ~50k tokens |
| Heavy | 14 | ~70k tokens |
| Max | 18 | ~90k tokens |

## Gold Standard Contradictions

### Type A: Methodological (Easy)
**Liu vs Du:**
- Liu claims position matters most (U-shape)
- Du claims length matters even with perfect position-independent retrieval

### Type B: Results (Medium)
**Chen vs Li:**
- Chen: Sudden collapse at threshold
- Li: Gradual linear degradation

### Type C: Interpretation (Hard)
**Jin vs all:**
- Jin: Context can be extended without retraining
- Others: Context limited by pretraining window

