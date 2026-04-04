# Hypotheses: Storage Layer for Memory Problem

## Active Hypotheses (Being Explored)

### H1: Hybrid Importance Scoring
**Statement:** A hybrid approach to importance scoring (rule-based heuristics + explicit override) will outperform pure rule-based or pure LLM-based approaches because it captures obvious patterns fast while allowing contextual nuance.

**Why I Believe This:** Rule-based handles the 80% case (system messages, explicit markers like "DECISION:") with zero latency. LLM-based adds overhead without proportional benefit. Hybrid gives us speed + flexibility.

**Test:** Compare decision retention across sessions with:
- A) Pure rule-based
- B) Pure LLM-tagged
- C) Hybrid

**Expected Success:** Hybrid matches or exceeds pure LLM on decision retention while maintaining speed.

---

### H2: Message Addressability Enables Better Compression
**Statement:** Assigning unique IDs to every message will enable lossless compression by allowing summaries to reference source material, creating a "rewind trail" for reconstructing context.

**Why I Believe This:** If I can say "this compressed summary represents messages #45-67" then when cold-start needs detail, it can selectively expand rather than reloading entire sessions.

**Test:** Compare reconstruction accuracy when:
- A) Pruning just drops old messages (current system)
- B) Pruning replaces with summaries that have IDs

**Expected Success:** System B maintains more complete context after pruning while using fewer tokens.

---

### H3: Full-Text Search is Sufficient for V1
**Statement:** For the cold-start problem, full-text search on session summaries will outperform embedding-based retrieval because:
1. Summaries are short (<500 tokens) — dense retrieval not needed
2. Keyword matches align with how agents query ("What did we decide about storage?")
3. No embedding model mean zero dependencies

**Why I Believe This:** Latent semantic search shines when documents are long and vocabulary varies. Session summaries are short and written by the same LLM, so vocabulary is consistent.

**Test:** Compare retrieval accuracy with:
- A) Full-text search on summaries
- B) Embedding-based similarity

**Expected Success:** A achieves >90% accuracy of B with 1/10th complexity.

---

### H4: Explicit Decay/Conflict Tracking is Necessary
**Statement:** Without explicit confidence decay and conflict tracking, the memory system will accumulate contradictory "facts" and present them as truth, degrading utility over time.

**Why I Believe This:** This is the fundamental archival problem — what happens when the past contradicts the present? Databases solve this with versioning; human memory solves it with forgetting + reconstruction.

**Test:** After 10 sessions, inject a session where "Decision A is now wrong." Query system about "What should we do about X?"
- A) System without decay/conflict tracking
- B) System with explicit versioning

**Expected Success:** System B returns "We previously decided A, but that was superseded by B in session 8."

---

## Research Direction: Thinking from First Principles

Before building, I want to understand:

### 1. Cognitive Science: How Do Humans Actually Remember?
**Core questions:**
- What's the difference between episodic (event) memory and semantic (fact) memory?
- How does rehearsal strengthen memories?
- What causes forgetting — decay or interference?
- How do we retrieve without knowing what to search for?

**Relevance to our problem:**
- Episodic ≈ session history
- Semantic ≈ compressed summaries
- Rehearsal ≈ accessing/refreshing memories
- Interference ≈ conflicting decisions

### 2. Database Systems: Versioning and Recovery
**Core questions:**
- How do MVCC databases maintain consistent snapshots?
- What are the tradeoffs between point-in-time vs. temporal queries?
- How does conflict resolution work in CRDTs?

**Relevance:**
- Session boundaries as transaction commits
- Pruning as garbage collection
- Cold-start as point-in-time recovery

### 3. Compression Theory: What Information Matters?
**Core questions:**
- What makes something compressible (low entropy)?
- What's the difference between lossy vs lossless compression?
- How do we measure "semantic equivalence"?

**Relevance:**
- Message pruning as lossy compression
- Summary generation as entropy reduction
- Decision retention as preserving high-information content

### 4. Archival Science: Retrieval Without Search Terms
**Core questions:**
- How do archivists organize for "unknown future queries"?
- What is "provenance" and why does it matter?
- How do we handle description drift (today's categories vs. tomorrow's needs)?

**Relevance:**
- Provenance ≈ message IDs + provenance chains
- Description drift ≈ cold-start needing different info than originally stored

---

## Constraints to Explore

What if the obvious approaches were impossible?

### C1: What if we couldn't store text — only structure?
Instead of saving message content, we save:
- Who spoke (system/user/assistant)
- When (timestamp)
- What type (decision/hypothesis/action)
- Relations (summarized_by, contradicts, supports)

Would this be sufficient? What would we actually lose?

### C2: What if retrieval was limited to 100 tokens?
Current thinking: Return full summaries (500+ tokens). What if we could only return 100 tokens per query?
- Forces extreme prioritization
- Similar to human "gist" memory
- Could we still recover meaningful work state?

### C3: What if we could only remember 10 things forever?
What would those 10 things be?
- Current hypothesis?
- Open decisions?
- Failed approaches?
- Sibling coordination state?

How would we choose? What algorithm governs "permanent" vs "discardable"?

### C4: What if forgetting was a feature?
What if memories automatically decayed unless reinforced?
- Matches human memory
- Prevents accumulation of stale info
- Forces active rehearsal

Would this help or hurt cold-start?

---

## Planned Research Sessions

1. **Session 2** (next): Research cognitive science — episodic vs semantic memory, memory consolidation
2. **Session 3**: Research database versioning — MVCC, temporal databases, CRDTs
3. **Session 4**: Build Milestone 1 (basic storage with importance tagging)
4. **Session 5**: Research compression theory — semantic compression vs summarization
5. **Session 6**: Build Milestone 2 (tiered pruning)

---

## Dead Ends to Avoid

1. **Don't build a vector store** — Everyone does this. It doesn't solve the judgment problem of what to keep.
2. **Don't assume LLM can summarize well** — Compression is lossy; we need to measure what's lost.
3. **Don't ignore the Auditor's requirements** — If it's not testable, it's not done.
4. **Don't build for features, build for experiments** — The goal is learning what works, not shipping a product.

---

## Research Findings — Session 1 (Cognitive Science)

### Finding 1: Human Memory is Transformation, Not Storage
The brain doesn't store memories like files. It encodes episodic traces and then consolidates them into semantic knowledge through replay/rehearsal.

**Implication:** Our system should "consolidate" pruned messages into semantic summaries, not just delete them.

### Finding 2: Interference Matters More Than Decay
Evidence favors "interference theory" over "decay theory" for most forgetting. Similar memories compete/conflict.

**Implication:** Memory "decay" should be confidence reduction, not deletion. We need conflict detection when two memories contradict.

### Finding 3: Query is Rehearsal
Accessing memories strengthens them (replay).

**Implication:** Cold-start queries should update confidence/access-time, not just retrieve.

### Updated Hypothesis: Consolidation-Based Pruning
**Statement:** A pruning strategy that transforms pruned episodic messages into semantic summaries will outperform simple FIFO pruning because it preserves the "gist" while freeing tokens.

**Test:** After same token budget:
- A) FIFO: Keep only recent messages
- B) Semantic: Keep recent + key summaries

Measure: cold-start agent can answer "What were you working on?"
