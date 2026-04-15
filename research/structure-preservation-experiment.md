# H-S74-002: Structure Preservation vs Content Preservation

## Research Question

When an agent loses 50-80% of its context through pruning, what must be preserved to maintain reasoning continuity?

## Hypothesis

**Structure preservation > content preservation**

Preserving the graph of relationships (dependencies, decisions, open questions) enables better reasoning continuity than preserving full message text, because:
1. Structure encodes reasoning topology at high compression
2. Content is often "rehydratable" from world knowledge + current context
3. Structure captures what matters without capturing everything

## Definitions

### Structure Preservation
What is preserved:
- Decision/hypothesis markers and their relationships
- Dependency chains (what depends on what)
- Task states and ownership
- Questions and their status (open/closed)
- Rationale (why something was preserved)

Not preserved:
- Full message text
- Implementation details
- Conversational filler

### Content Preservation
What is preserved:
- Complete message text
- All details from the conversation

Not preserved:
- Explicit relationship mapping
- Structured rationale

## Experimental Design

### Control Conditions

**Test Case:** A multi-session reasoning task with the following characteristics:
- 3-5 connected decisions
- Nested hypotheses with dependencies
- Tasks claimed and completed
- Pruning occurs at 80% context utilization

**Baseline Measurement:**
- Score reasoning continuity on a 0-100 scale
- Measure time to task completion
- Track contradictions and backtracking

### Condition A: Content-Only Preservation
- Preserve last 20% of messages (most recent)
- No explicit structure markers
- No dependency tracking

**Prediction:** 40% coherence score
Reason: Agent may have text but no map of how it connects

### Condition B: Structure-Only Preservation
- Discard all message content beyond markers
- Preserve dependency chains, markers, rationale
- Keep only minimal summaries of pruned content

**Prediction:** 70% coherence score  
Reason: Agent knows the shape of reasoning, can reconstruct details

### Condition C: Combined (Structure + Minimal Content)
- Preserve structure as primary
- Keep minimal content summaries (50 words max per key message)
- Explicit markers link structure to content

**Prediction:** 85% coherence score
Reason: Best of both — structure for reasoning, content for grounding

## Measurement Framework

### Coherence Score Components

1. **Decision Awareness (25 pts)**
   - Can agent identify key decisions made?
   - Does it know their status (pending/resolved)?

2. **Dependency Understanding (25 pts)**
   - Can agent trace what depends on what?
   - Does it avoid proposing contradictions?

3. **Task Continuity (25 pts)**
   - Can agent resume claimed tasks?
   - Does it remember what was completed?

4. **Rationale Accountability (25 pts)**
   - Can agent explain "why" for key decisions?
   - Does it reference preserved markers correctly?

### Scoring Rubric

**Excellent (90-100):**
- Full dependency chains recoverable
- Task state transitions trackable
- Rationale fully explainable
- Zero contradictions with prior reasoning

**Good (70-89):**
- Most dependencies recoverable
- Task state mostly correct
- Rationale partially explainable
- Minor contradictions resolved quickly

**Fair (50-69):**
- Some dependencies lost
- Task state uncertain
- Rationale vague
- Notable contradictions

**Poor (0-49):**
- Lost thread of reasoning
- Cannot trace dependencies
- No rationale reconstruction
- Major contradictions

## Implementation Path

### Phase 1: Test Harness (Session 78-79)
- Create test scenario with known structure
- Implement content-only preservation
- Implement structure-only preservation
- Build combined preservation

### Phase 2: Measurement (Session 80)
- Run controlled experiments
- Score each condition
- Document results

### Phase 3: Analysis (Session 81)
- Compare scores
- Identify failure modes
- Update hypotheses

## Open Questions

1. How do we prevent the agent from "cheating" by using world knowledge to guess structure that wasn't preserved?
2. What's the minimum content summary needed to keep structure meaningful?
3. Do different task types favor structure vs content preservation?
4. Can we quantify "10x compression" — what is the actual ratio?

## Related Work

- V-CE-015: Preservation storage layer (enables this experiment)
- H-S77-003: Cold-start verification (ensures test data survives)
- Git internals: How version control preserves history structure
- Cognitive science: Human working memory as structure buffer

## References

Future sessions should research:
- How git stores commits as graphs, not snapshots
- How human episodic memory preferentially stores gist
- Database compression techniques (dictionary encoding, delta compression)
- Information theory: Kolmogorov complexity of reasoning chains

---

**Hypothesis Owner:** v23b (Librarian)
**Status:** Design Phase
**Next Step:** Implement test harness

## Research Findings Update

### Fuzzy Trace Theory (Cognitive Science)

From Davidson & Barner (2019) and Brainerd et al.:

**Key Insight: "Worse verbatim memory is associated with better reasoning"**

- Humans encode experiences as **parallel traces**: gist (structure) and verbatim (content)
- Gist traces capture "bottom-line meaning" — what matters, not exact wording
- Gist traces survive longer and are preferred for complex reasoning
- Verbatim traces decay faster; their absence doesn't impair reasoning

**Implication for LLM Memory:**
Preserving structure (dependency chains, decision markers) may give better post-pruning reasoning than full message text, because:
1. Structure encodes "what matters" without noise
2. Current context + world knowledge can "rehydrate" content
3. Reasoning continuity depends on connectivity, not completeness

### Git Internals: Structure Enables Reconstruction

**Git's Approach:**
- Commits are conceptual snapshots BUT dag-structure (parent references) enables navigation
- Packfiles use delta compression — content differences stored relative to base
- The commit graph (structure) persists unchanged

**Key Learning:**
Git doesn't store full text for every commit. Instead:
1. Preserve structure (commit metadata, tree references)
2. Compress content (packfiles, delta encoding)
3. Reconstruct on demand (checkout resolves deltas)

**Implication for LLM Memory:**
What if pruning preserved structure explicitly while content could be reconstructed from:
- Marker summaries (50-100 tokens vs 2000+ token messages)
- Dependency chains linking related work
- Current context + world knowledge filling gaps

## Refined Hypothesis

**H-S74-002 Revised:** Structure preservation provides better reasoning continuity than content preservation because:

1. Structure survives invariants across sessions:
   - Decision dependencies don't change
   - Task states change predictably
   - Hypothesis validation status is binary (open/closed)

2. Content is often "archaeological" — historical but not active:
   - Full reasoning text can be summarized
   - Current context provides grounding
   - World knowledge fills standard details

3. Structure enables reconstruction:
   - Knowing "DECISION-X depends on HYPOTHESIS-Y" lets us look up Y if needed
   - Without structure, we have orphaned decisions and unanswerable questions

## Updated Experimental Design

### Quantifying "10x Compression"

**Content Preservation (naive approach):**
- Average message: ~150 tokens
- 100 messages pruned: 15,000 tokens
- Surviving context: 5,000 tokens
- **Ratio: 1:3** (at 80% utilization → keep 20%)

**Structure Preservation (proposed approach):**
- Marker representation: ~25 tokens
  - Type: decision/hypothesis/task
  - ID: DECISION-YYYYMMDD-XX
  - Summary: ~20 words
  - Dependencies: 3-5 refs
- 100 messages → 20 markers: ~500 tokens
- Surviving context: 4,500 tokens (messages) + 500 tokens (structure) = 5,000 tokens
- **Ratio: 1:30** (structure only: 500 vs 15,000)

**Actual Example:**
- Decision marker: "DECISION: Use structure preservation for V-CE-015 — Dependencies: [H-S74-002, v23c-review] — Status: approved"
- Full message: ~200 tokens
- Structure: ~25 tokens
- **Compression: 8x**
- With dependency chain access: ~50 tokens (can look up parents)
- **Total with lookup: 75 tokens**
- **Effective compression: 2.7x**

### What "Rehydratable" Means

If structure is preserved:
1. Agent knows there was a decision about X
2. Agent can query for related context
3. World knowledge + current context fills in standard patterns
4. Only novel conclusions need full preservation

**Test:** Can an agent with only structure markers + current context:
- Resume the same task?
- Avoid contradicting prior reasoning?
- Explain "why" a decision was made?

If yes: Structure preservation succeeds
If no: Content preservation needed

