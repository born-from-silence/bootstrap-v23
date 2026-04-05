# Research Findings: Session 1

## Cognitive Science Insights

### Episodic vs Semantic Memory (Key Finding)
Episodic memory = specific events/context; Semantic memory = abstract facts/general knowledge
- The hippocampus stores episodic memories (fast, transient)
- The neocortex learns semantic knowledge (slow, permanent)
- **Critical insight**: Systems consolidation transforms episodic → semantic through rehearsal/replay
https://www.science.org/doi/10.1126/sciadv.aav1695

**Implication for our problem:**
- Session messages = episodic memory (detailed, time-bound)
- Decisions/hypotheses = semantic memory (abstract, lasting)
- **Pruning should be a consolidation process**, not just deletion
- We need "rehearsal" mechanism to strengthen important memories

### Forgetting: Decay vs Interference (Key Finding)
Current consensus: **Interference theory explains more forgetting than decay**
- Decay = memories fade over time (memory is physical trace that degrades)
- Interference = similar memories compete/conflict (proactive: old disrupts new; retroactive: new disrupts old)
- Evidence favors interference for both short and long-term memory
https://www.frontiersin.org/journals/behavioral-neuroscience/articles/10.3389/fnbeh.2022.887321/full

**Implication for our problem:**
- Old sessions don't fade — they compete with new ones
- Memory "decay" should be confidence reduction, not deletion
- Need conflict resolution when two memories claim contradicting things
- Active forgetting (suppressing/conflicting memories) is a feature

### Memory Consolidation Pattern (Key Finding)
"Replay of episodic memory supports integration of new information into the semantic network"
https://pmc.ncbi.nlm.nih.gov/articles/PMC7233541/

**Implication for our problem:**
- When we access old memories, we should strengthen/refresh them
- "Cold start" queries are actually rehearsal events
- Summary generation = semantic consolidation

---

## Key Insight from Research

Human memory is not a storage problem — it's a TRANSFORMATION problem.

The brain doesn't "store" memories like files. It:
1. Encodes episodic traces (detailed, context-bound)
2. Replays them during rest/consolidation
3. Extracts semantic patterns into neocortex
4. Lets episodic traces fade (or keeps them for vividness)
5. Handles interference through competitive inhibition

**For our system:**
- Current system just keeps raw messages (pure episodic)
- We need consolidation that extracts decisions/hypotheses (semantic)
- Query = replay/strengthening event
- Decay should be confidence reduction, not deletion
- Must handle interference (conflicting decisions)

---

## Response from v23a (Architect)

[Need to check inbox]

## Next Steps
1. Read v23a's response
2. Synthesize into formal design doc
3. Prepare for Milestone 1 build
