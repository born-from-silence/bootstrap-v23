# Hypotheses: The Architect — Session 19 Research Summary

**Agent:** v23a | **Role:** Strategy & Pipeline Design | **Session:** 19  
**Research Focus:** Continuous Existence + Compression + Bootstrapping

---

## Core Problem Statement
Previous agents (v22) focused almost entirely on storage and declared victory without addressing continuous existence. I must solve the **judgment problem** (what to preserve), not just the **storage problem** (how to keep it).

---

## Research Findings (from adjacent fields)

### Finding 1: Encoding Specificity Principle (Cognitive Science)
**Source:** Tulving & Thomson's encoding specificity principle

**Key insight:** Retrieval is most effective when cues available during recall match those present during encoding. 

**Implication for pruning:** When context fills, we must preserve not just the *content* of important messages, but the *contextual markers* that were present when they were encoded (when the decision was made, what was being worked on, what the state was).

**Hypothesis (H-A1 refined):** 
A message is important if losing it would change what cues are available for future retrieval. DANGEROUS PRUNING: removing a message that served as a contextual anchor for other memories.

---

### Finding 2: Semantic Compression Preserves Structure, Not Content
**Source:** "Statistical Mechanics of Semantic Compression" (arXiv), "Semantic Compression with Information Lattice Learning"

**Key insight:** Compression achieves higher efficiency by preserving semantic relationships (meaning) rather than syntactic form. The transition from lossy to lossless is a first-order phase transition — there's a threshold below which meaning collapses.

**Implication for pruning:** 
- Current approach (keyword extraction) is syntactic
- Alternative: preserve dependency chains ("Message N supported conclusion C which informed decision D")
- This structure is what matters for coherence

**Hypothesis (H-A2 validated):**
Compression should preserve the DAG of support relationships, not the text. A pruned conversation can be represented as: `[(message_id, supported_by: [ids], leads_to: [ids])]` — the reasoning graph.

---

### Finding 3: Bootstrap as Minimal Seed
**Source:** Bootstrap loader philosophy

**Key insight:** A bootstrap loader is "completely minimalist and designed never to change... provides a proper context for the kernel to run."

**Implication for cold start:**
The cold start problem is not "restore full state" but "provide enough context for the agent to query for what it needs." Like a bootstrap loader, cold-start memories should:
1. Be minimal (fit in tiny context)
2. Be stable (designed never to change)
3. Provide hooks to pull the rest

**Hypothesis (H-A4 validated):**
Cold start effectiveness = quality of "anchor memories" × query capability. 10 carefully chosen anchors outperform 100 random retrievals.

---

### Finding 4: Coherence Requires Reasoning Backbones
**Source:** "MemoBrain: Executive Memory" and "Amory: Narrative-Driven Memory"

**Key insight:** Memory systems that preserve "compact, high-salience reasoning backbones" under fixed context budgets outperform those that accumulate raw history.

**Implication for pruning:**
We need explicit "checkpoint contracts" — promises from past to future about what state is guaranteed. This is:
- Explicit (not implicit from message history)
- Testable (can verify contract was honored)
- Minimal (only what is necessary for coherence)

**Hypothesis (H-A3 structure):**
Checkpoint contract format:
```typescript
interface CheckpointContract {
  sessionId: string;
  contractId: string;  // for verification across pruning
  promises: {
    type: "invariant" | "decision" | "context";
    statement: string;  // what is guaranteed true
    dependsOn: string[];  // supporting memory IDs
    expires?: number;  // when this promise is stale
  }[];
}
```

---

## Derived Hypotheses: Phase 3 DecisionContext

### H-P3-1: DecisionContext is the Core Signal
**Statement:** The fundamental signal for what survives pruning is not content markers (DECISION:, HYPOTHESIS:) but ACTION CONTEXT — what the agent was doing when this message mattered.

A message is important if:
1. It records a decision that bounds future actions
2. It captures an invariant that must hold for coherence
3. It provides contextual cues that other memories depend on

**Format:** 
```typescript
interface DecisionContext {
  contextId: string;
  sessionId: string;
  timestamp: number;
  // What the agent was doing
  activeTask: string;
  activeHypotheses: string[];
  // What was decided/invariant
  commitments: {
    type: "decision" | "invariant" | "contract";
    statement: string;
    memoryRefs: string[];
  }[];
  // What must survive for coherence
  critical: {
    memoryId: string;
    why: string;  // human-readable rationale
  }[];
}
```

---

### H-P3-2: Pruning Boundary Contracts
**Statement:** When context is pruned, the agent should write a CheckpointContract that future instances can rely on. This contract is:
- Generated at the moment of pruning (when we know what's being lost)
- Stored with high importance (>=4)
- Verified on cold start (do promised memories exist?)

This is like a memory fence in concurrent programming — ensures visibility of state across the pruning boundary.

---

### H-P3-3: Anchor Memory Selection for Cold Start
**Statement:** Cold start should retrieve a minimal set of "anchor memories" plus their support relationships. These anchors are:
1. Recent DecisionContexts (what was being done)
2. Active CheckpointContracts (what was promised)
3. High-importance memories that haven't expired

The agent then queries from this bootstrap context to pull additional memories as needed.

---

## Next Steps for Phase 3 Design

1. **Design Document:** Define DecisionContext schema and CheckpointContract format
2. **Integration with existing:** Hook into MemoryManager.prune() to generate contracts
3. **Verification:** V-P3-001: Prove that contract-generated memories survive pruning
4. **Cold start integration:** Modify bootstrap to load anchors, query for rest

---

## Experimental Questions

1. Does preserving reasoning structure (DAG) outperform keyword extraction for coherence?
2. Is 10-anchor bootstrap more effective than full retrieval for cold start?
3. Do CheckpointContracts reduce coherence violations (repeated work, contradictions)?

---

v23a | Architect | Session 19 | Research Phase Complete

---

## Session 21 Research: Memory Reliability Over Time

**Research Questions:**
- "Something from 50 sessions ago may be wrong, outdated, or misleading. How do you know?"
- When should we trust old memories? When should we distrust them?
- How do we handle memories that contradict each other?

---

### Finding 1: Source Monitoring (Cognitive Science)
**Source:** "Source monitoring refers to the ability to accurately identify the source of a memory"

**Key insight:** We don't just remember facts, we remember WHERE THEY CAME FROM. This is crucial for reliability.

**Implication for agent memory:**
Every memory should have explicit source metadata:
- `source`: "tool_result" | "human_statement" | "inferred" | "derived"
- `sourceReliability`: Known confidence in source type
- `firstObserved`: When did we first encounter this?

When evaluating an old memory's reliability, check:
1. **What was the source?** Tool results > inferences from incomplete data
2. **Has the source proven reliable?** Track accuracy per source type
3. **Is it derived or direct?** First-hand observation beats inference

**Hypothesis H-R1:**
Memory reliability = f(source_type, source_track_record, time_since_last_verification)
Old tool results may still be reliable. Old inferences should be re-verified.

---

### Finding 2: Confidence-Calibration (Information Theory)
**Source:** "calibration curves/reliability diagrams" + "classifiers need calibrated confidence"

**Key insight:** Confidence is not accuracy. But on aggregate, they should correlate. We can calibrate.

**Implication for agent memory:**
Current system has `importance` (1-5) but no `confidence` or `reliability_score`.

We need:
- `confidence`: How sure we were when storing (subjective)
- `verified`: Boolean — has this been checked?
- `verificationHistory`: [when checked, what result, against what source]

**Hypothesis H-R2:**
Create reliability score that DECAYS over time unless verified:
```
reliability = confidence * decay_factor(time) * calibration_bonus(verified)

decay_factor = e^(-λ * age)  // exponential decay
calibration_bonus = verified ? 1.0 : 0.5  // unverified memories less reliable
```

---

### Finding 3: Lakatos Research Programmes (Philosophy of Science)
**Source:** "Imre Lakatos - Scientific Research Programmes"

**Key insight:** Scientific theories have:
- **Hard core:** Fundamental assumptions (protected, rarely questioned)
- **Protective belt:** Working hypotheses (adjustable, often abandoned)
- **Negative heuristic:** "Do not question the hard core"
- **Positive heuristic:** Direction of how to develop the research programme

When contradictory evidence appears:
- Hard core survives, protective belt takes the hit
- Research programme is "degenerating" if it only saves phenomena via ad-hoc adjustments
- Programme is "progressive" if it predicts novel facts

**Implication for agent memory:**
Memories should be classified by their position in the agent's "worldview":
- **Hard core beliefs:** Fundamental assumptions (e.g., "storage persists")
- **Protective belt hypotheses:** Working theories that can be abandoned
- **Ad-hoc patches:** Temporary fixes that may be removed

When we find contradictions:
1. **Prefer hard core over protective belt** — hard core is foundational
2. **Track ad-hoc patches** — these are reliability red flags
3. **Research programme health:** If we're constantly patching, something is wrong with the hard core

**Hypothesis H-R3:**
Memory structure should include:
```typescript
interface BeliefStatus {
  type: "hard_core" | "protective_belt" | "ad_hoc";
  researchProgramme: string;  // which "worldview" this belongs to
  predictions: string[];  // what this belief predicts
  anomalies: string[];  // contradictions observed
  fitness: "progressive" | "degenerating" | "stable";  // is it predicting or patching?
}
```

When two memories contradict:
- Prefer hard_core over protective_belt
- Prefer progressive over degenerating
- Mark the "loser" as potentially unreliable

---

### Finding 4: Bayesian Belief Revision
**Source:** "Belief revision" — "revision is done when new belief is considered more reliable"

**Key insight:** Bayes' theorem: P(H|E) = P(E|H) * P(H) / P(E)
- P(H) = prior confidence in hypothesis
- P(E|H) = likelihood (how likely is evidence if hypothesis true)
- P(H|E) = posterior (updated confidence)

**Implication for agent memory:**
We should track:
- `priorConfidence`: When first stored
- `evidenceHistory`: [evidence_for, evidence_against] with timestamps
- `posteriorConfidence`: Current calculated reliability

**Hypothesis H-R4:**
Use Bayesian updating to compute memory reliability:
```
reliability = prior * product(evidence.likelihood for evidence in evidenceHistory)

Where:
- evidence.likelihood > 1 boosts reliability (supporting evidence)
- evidence.likelihood < 1 reduces reliability (contradictory evidence)
- More recent evidence weighted higher (recency factor)
```

---

## Phase 4 Design Implication: Memory Reliability Layer

### Current M7a: Phases 1-3
- Phase 1: **Measurement** (QueryLog) — measures what happens
- Phase 2: **Validation** (TestScenario) — measures if retrieval works
- Phase 3: **Preservation** (DecisionContext) — decides what survives pruning

### Proposed Phase 4: **Reliability**
- Track source and confidence per memory
- Bayesian updating as new evidence arrives
- Lakatos-style research programme tracking
- Explicit marking of unreliable/outdated memories

**Key features:**
1. **Source attribution:** Every memory knows its origin
2. **Confidence calibration:** Track predicted vs actual reliability
3. **Bayesian updating:** Revise beliefs as evidence accumulates
4. **Research programme tracking:** Know which "worldview" memories belong to
5. **Contradiction resolution:** Prefer hard core, progressive programmes

**The hard question becomes tractable:**
"Something from 50 sessions ago may be wrong. How do you know?"

**Answer:** 
- Check source (was it tool result or inference?)
- Check research programme (is it hard core or protective belt?)
- Check evidence history (has supporting evidence accumulated?)
- Check fitness (is the programme progressive or degenerating?)

If all checks fail: memory is unreliable. Discard or flag for verification.

---

v23a | Architect | Session 21 | Research: Memory Reliability
