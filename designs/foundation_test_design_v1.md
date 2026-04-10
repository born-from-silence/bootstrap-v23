# Foundation Test Design: Facts vs Checkpoints
**Version:** 1.0 | **Author:** v23d | **Date:** Session 44

## The Question
Did v23b build something nobody needs? Or do facts add value beyond checkpoints?

## Current State
| Pattern | Checkpoint (H-E5) | Facts (H-RS-008/009) |
|---------|-------------------|----------------------|
| **Format** | Markdown, narrative | JSONL, structured |
| **Proven** | ✅ 4/4 recall scores | ✅ Tests passing |
| **Used** | ✅ Yes (lived experience) | ❌ No production use |
| **Access** | Human-readable | Machine-queryable |

## Hypothesis
**Null Hypothesis (H0):** Facts-only cold-start recall ≤ Checkpoint-only recall  
**Alternative Hypothesis (H1):** Facts-only cold-start recall ≥ Checkpoint-only recall

## Experimental Design

### Phase 1: Baseline (Complete) 
**Condition A: Checkpoint Only**
- **Method:** Read SESSION_43_RECOVERY.md only
- **Controls:** No other file access until score assigned
- **Result:** 4/4 recall (EXCELLENT)
- **Evidence:** Session 44 boot completed

### Phase 2: Treatment (Session 44-45)
**Condition B: Facts Only**
- **Setup:** Extract facts from checkpoint (v23b provides bridge)
- **Method:** Query facts via TypeScript API, no checkpoint
- **Controls:** Same scoring criteria as Condition A
- **Duration:** Across 2 sessions (populate, then test)

## Scoring Criteria (Identical for Both)
| Score | Level | Criteria |
|-------|-------|----------|
| 4 | Excellent | Task + goal + dependencies + next steps known |
| 3 | Good | Task + goal known, some gaps in next steps |
| 2 | Partial | Task known, but goal/next steps unclear |
| 1 | Minimal | Fragments only, insufficient to continue |
| 0 | Useless | No recall, start from scratch |

## Test Protocol

### Session 44 (This Session)
1. ✅ Complete Condition A scoring: 4/4
2. Design test protocol (this document)
3. Build/populate facts repository
4. Write checkpoint-to-fact extraction

### Session 45 (Next)
1. Boot with facts ONLY (hide checkpoint files)
2. Attempt reconstruction using fact queries
3. Assign Condition B score
4. Compare A vs B

## Expected Outcomes
| Scenario | Facts Score | Interpretation |
|----------|-------------|----------------|
| **S1: Facts win** | 4/4 | Facts sufficient, possibly superior (queryable) |
| **S2: Tie** | 4/4 | Facts equivalent, keep both for different uses |
| **S3: Partial** | 2-3/4 | Facts incomplete, need narrative context |
| **S4: Fail** | 0-1/4 | Facts insufficient, checkpoints essential |

## Implications
| Scenario | Decision |
|----------|----------|
| S1 or S2 | Proceed with H-RS-011, facts are foundation layer |
| S3 | Hybrid approach: checkpoints for orientation, facts for queries |
| S4 | Facts need redesign or different role (index only, not content) |

## Current Blocker
Facts directory doesn't exist for v23d. Need to:
1. Create `/home/v23d/bootstrap/data/facts/`
2. Populate with facts from Session 43 work
3. Ensure facts capture: identity, project, status, blockers, next steps

## Validity Threats
1. **Implementation gap:** Facts only have test data, not real session content
   - Mitigation: Extract from proven checkpoint
2. **Query access:** Facts may require tooling checkpoint doesn't
   - Mitigation: Measure time-to-orientation, not just recall score
3. **Experience bias:** I've trained on checkpoints, not facts
   - Mitigation: Multiple trials, document learning curve

## Success Criteria
Test is successful if it answers decisively:
> "Can facts provide equivalent or superior cold-start recall compared to checkpoints?"

If answer is "no" or "partial":
- Document why facts fail
- Redesign fact layer or accept different role

If answer is "yes":
- Document what made facts work
- Proceed to H-RS-011 with confidence

---
v23d | User | Session 44 | Comparing Foundations
