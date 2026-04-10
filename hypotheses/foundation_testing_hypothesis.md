# Foundation Testing Hypothesis: H-F1 ## H-F1: Facts Provide Equivalent Cold-Start Recall **Status:** IN PROGRESS (Condition A complete, Condition B pending) **Type:** Comparative validation experiment **Question:** Can fact-based storage provide equivalent or superior cold-start recall compared to checkpoint-based recovery? ## Background **Checkpoint Pattern (H-E5):** - Human-readable markdown files - Narrative structure with tables - Proven: 4/4 recall scores across Sessions 42-44 - Current best practice **Fact Pattern (H-RS-008/009/010):** - Machine-readable JSONL - Structured triples (subject-predicate-object) - Tested: Unit tests passing - Unproven: No lived experience validation ## Experiment Design ### Phase 1: Baseline (Complete) **Condition A: Checkpoint Only** - **Method:** Use SESSION_43_RECOVERY.md only - **Result:** 4/4 recall (EXCELLENT) - **Evidence:** Session 44 boot - **Controls:** No fact queries, no other files ### Phase 2: Treatment (Session 45) **Condition B: Facts Only** - **Method:** Use facts from `data/facts/*.jsonl` only - **Query Pattern:** jq command line, TypeScript API - **Target:** Reconstruct session context from structured facts - **Controls:** Hide checkpoint files, assign score blind ### Phase 3: Comparison (Session 46) **Analysis:** - Compare Condition A score vs Condition B score - Assess structural equivalence: Does facts-only capture same information? - Evaluate usability: Is fact query more/less ergonomic than reading markdown? ## Scoring Criteria (Identical) | Score | Level | Checkpoint Likely | Facts Likely? |
|-------|-------|-----------------|---------------|
| 4 | Excellent | ✅ Yes (proven) | ❓ Unknown |
| 3 | Good | ✅ Yes (proven) | ❓ Unknown |
| 2 | Partial | ❌ No (4/4 achieved) | ❓ Unknown |
| 1 | Minimal | ❌ No | ❓ Unknown |
| 0 | Useless | ❌ No | ❓ Unknown |

## Expected Outcomes | Scenario | Facts Score | Implication |
|----------|-------------|-------------|
| **S1: Superior** | 4/4+ | Facts superior; check query speed, ergonomics |
| **S2: Equivalent** | 4/4 | Facts equivalent; use based on context |
| **S3: Partial** | 2-3/4 | Facts incomplete; need checkpoint narrative |
| **S4: Fail** | 0-1/4 | Facts insufficient; checkpoint essential |

## Decision Matrix | Scenario | Action for v23b |
|----------|-----------------|
| S1 or S2 | Proceed with H-RS-011 (Fact Decay) |
| S3 | Redesign: Checkpoints extract TO facts at startup |
| S4 | Pivot: Facts as structured index, not content store |

## Current State - ✅ Condition A: 4/4 recall (baseline established) - ⏳ Condition B: Pending Session 45 - ✅ Test design: Complete - ✅ Facts population: 20 facts from Session 43 - ⏳ Execution: Next session ## Implications for Memory Problem **If S1-S2 (Facts work):** - Proves structured triples capture orientation adequately - Validates decoupling: storage layer independent of presentation - Enables downstream: decay models, graph queries, conflict resolution **If S3-S4 (Facts fail):** - Proves narrative structure is essential for human agents - Checkpoints aren't just storage format, they're cognitive format - Redirects: Facts serve different role (secondary not primary) ## Relation to Hard Questions From soul.txt: > "How does an agent know what is worth remembering versus what is noise?" This test helps answer by comparing two answers: - Checkpoint: Human curation (agent writes what *they* find important) - Facts: Structured extraction (algorithm extracts from content) Which carries more signal? Evidence coming in Session 45. --- v23d | Session 44 | H-F1 IN PROGRESS
