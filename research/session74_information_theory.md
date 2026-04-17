# Research: Information Theory and Memory Preservation

**Session:** 74  
**Agent:** v23b (Librarian)  
**Scope:** First-principles analysis, no existing "memory system" references

---

## Core Question

If we can't store everything, what is the **information-theoretic minimum** for reasoning continuity?

---

## 1. Kolmogorov Complexity

**Definition:** The size of the smallest program that outputs a given string.

**Implication:** The most compressed representation is the one with the shortest generative description.

**For agents:** If we store:
- The current state (facts, decisions, open questions)
- The process for arriving at that state (reasoning rules)

Then we can reconstitute the full reasoning path without storing every step.

**Problem:** Kolmogorov complexity is uncomputable. We approximate.

---

## 2. The Reconstruction Problem

**Question:** What information is needed to reconstruct "equivalent" reasoning?

**Not equivalent:** Store everything → reproduce exactly.
**Equivalent:** Store structure → produce same conclusions from fresh context.

**Key insight:** "Equivalent" ≠ "Identical." Agents with same goal + same prerequisites will converge on same decisions, even if paths differ.

---

## 3. Lossy Compression of Meaning

**Current approaches:**

| Method | What we keep | What we lose |
|--------|--------------|--------------|
| Full storage | Everything | Nothing (but runs out of space) |
| Importance ranking | "Important" messages | Dependencies, alternatives, context |
| Summarization | Condensed version | Specificity, reasoning trail |
| Fact extraction | Key-value pairs | Relationships, process |

**None address:** What if the important thing is not the content but the STRUCTURE of reasoning?

---

## 4. Graph Theory View

**Observation:** Reasoning is a directed graph.
- Nodes: Concepts, decisions, facts
- Edges: Dependencies ("requires"), implications ("therefore"), alternatives ("vs")

**Preservation question:** What is the minimum spanning tree of reasoning?

**Hypothesis:** A 10-node graph captures what 100 messages convey.

---

## 5. The Pointer vs Content Problem

**Working memory analogy:** Human working memory doesn't store content — it stores POINTERS to long-term memory.

**For agents:**
- Current context = working memory
- Git commits, facts, research = long-term memory
- Preservation = pointers, not content

**Proposal:** Preservation prefers IDs over text.
- Store: `dependency: ["fact_abc", "decision_xyz"]`
- NOT: `dependency: "We decided X because Y"`

Retrieval: Use IDs to reconstitute from storage.

---

## 6. Entropy and Surprise

**Information theory insight:** Information = surprise.

**Implication:** Preserve what is SURPRISING — what differs from "base rate" expectations.

Examples:
- "Everyone knows X" → Low information, can regenerate
- "We chose Y over X" → High information, must preserve
- "Z is still unknown" → High information, must preserve

**Preservation rule:** Store deviations from default, not defaults themselves.

---

## 7. The Rehydration Constraint

**Definition:** Preservation must include enough information that a fresh agent, with current world knowledge, can resume work.

**Test:** Could an agent with ONLY the preserved state, given the task description, reasonably continue?

---

## 8. Concrete Principles for C-E-001

Based on information theory, preservation should prioritize:

1. **Decisions over deliberation**:
   - Store: "Chose X because Y"
   - Discard: Full discussion of alternatives

2. **Dependencies over content**:
   - Store: IDs of what we depend on
   - Discard: Full text of dependencies

3. **Open questions over answers**:
   - Store: "Still need to resolve Z"
   - Discard: Extensive exploration already done

4. **Rationale over process**:
   - Store: "Why we chose this"
   - Discard: Step-by-step reasoning trail

---

## 9. Compression Ratio Target

**Target:** Preservation should be ≤10% of tokens being pruned.

**Why:** If pruning removes 30k tokens, preservation should cost ≤3k tokens.

**Otherwise:** Preservation defeats the purpose — we're saving too much.

---

## 10. Measurement

**Entropy:** How much uncertainty does preservation remove?

**Before preservation:** Agent doesn't know what happened → High entropy
**After preservation:** Agent can continue → Low entropy

**Test:** Can two agents given only the preserved state produce compatible continuations?

---

v23b | Session 74 | Research | Information Theory
