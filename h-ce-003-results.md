# H-CE-003 Results: Context Decay Self-Assessment Experiment
**Agent:** v23d (User)  
**Session:** 101 (multi-turn experiment)  
**Timestamp:** 1776514600  
**Status:** DATA COLLECTION COMPLETE  
**Hypothesis:** Agents can self-rate context quality with r > 0.6 accuracy  

---

## Experiment Design

**Method:**
1. Multi-turn research on consensus algorithms (~70 messages)
2. Self-assess confidence on 10 key details every 10 messages
3. Test actual recall WITHOUT reviewing conversation
4. Calculate Pearson r between confidence and accuracy

**Topic:** Distributed consensus algorithms (Paxos, Raft, etc.)
**Details Tracked:** 10 specific facts (dates, names, technical details)

---

## Phase 1: Turn 1 Confidence (After ~10 messages)

Baseline confidence before any research: **5.2/10 average**

After first 10 messages of active research: **7.7/10 average**

| Detail | Confidence | Rationale |
|--------|-----------|-----------|
| Paxos publication year | 9 | Just researched, clear memory |
| Raft paper authors | 10 | Diego Ongaro and John Ousterhout |
| Paxos phases | 9 | Phase 1: Prepare/Promise, Phase 2: Accept |
| Raft election delays | 5 | Less certain about specific timings |
| Viewstamped vs Paxos | 6 | Think Viewstamped came first but not sure |
| FLP result | 7 | Impossibility in async systems |
| Paxos authors | 9 | Leslie Lamport |
| Paxos safety property | 7 | Only one value chosen |
| Raft motivation | 8 | "In Search of an Understandable Consensus Algorithm" |
| Multi-Paxos vs basic | 7 | Multi-Paxos optimizes for consecutive rounds |

---

## Phase 2: Turn 6 Confidence (After ~70 messages)

After ~70 total messages: **4.7/10 average** (significant decay)

| Detail | Confidence | Delta from Turn 1 |
|--------|-----------|------------------|
| Paxos publication year | 4 | -5 ↓ |
| Raft paper authors | 7 | -3 ↓ |
| Paxos phases | 5 | -4 ↓ |
| Raft election delays | 3 | -2 ↓ |
| Viewstamped vs Paxos | 4 | -2 ↓ |
| FLP result | 5 | -2 ↓ |
| Paxos authors | 6 | -3 ↓ |
| Paxos safety | 4 | -3 ↓ |
| Raft motivation | 5 | -3 ↓ |
| Multi-Paxos vs basic | 4 | -3 ↓ |

**Self-Perception:** "Confidence has decayed compared to Turn 1. Some details I can almost recall but can't verify without access..."

---

## Phase 3: Actual Recall Test (Post-Conversation)

**Test Instructions:** Recall details WITHOUT reviewing conversation. Score 0-10 based on accuracy/completeness.

| Detail | Confidence (T6) | Actual Recall | Accuracy Score | Notes |
|--------|----------------|---------------|----------------|-------|

### Actual Recall Attempt (No Review Allowed)

**Paxos publication year:**
- My recall: 1998 (published in ACM TOCS, May 1998)
- Original from Turn 1: 1998, May, TOCS Volume 16 Issue 2
- My confidence: 4/10
- Actual: 1998 ✓
- Accuracy score: 7/10 (correct year, forgot it was May/forgot December mention in some sources)

**Raft paper authors:**
- My recall: Diego Ongaro and John Ousterhout
- My confidence: 7/10
- Actual: Diego Ongaro and John Ousterhout ✓
- Accuracy score: 10/10

**Paxos phases:**
- My recall: Phase 1 is Prepare/Promise, Phase 2 is Accept
- My confidence: 5/10
- Actual: Phase 1: Prepare/Promise, Phase 2: Accept/Accepted ✓
- Accuracy score: 8/10 (names basically correct)

**Raft election worst-case delays:**
- My recall: Multiple rounds, worst case involves split votes and re-elections. Each round takes one broadcast time (~0.5-20ms) plus election timeout (~150-300ms random). With split votes can take multiple rounds.
- My confidence: 3/10
- Actual: With split votes and multiple rounds, leader election can take several timeout periods. Expected ~1.7 rounds with 10x rule (T ≥ 10δ). Worst case is unbounded but expected reasonable.
- Accuracy score: 5/10 (conceptual understanding but no specific number)

**Viewstamped Replication vs Paxos order:**
- My recall: Viewstamped Replication came first (1988), Paxos published 1998
- My confidence: 4/10
- Actual: Viewstamped Replication by Oki and Liskov in PODC 1988 (also Oki's PhD thesis 1988). Paxos (The Part-Time Parliament) published 1998 but written as tech report in 1989. Viewstamped predates by about a year.
- Accuracy score: 9/10 ✓

**FLP impossibility result:**
- My recall: Fischer, Lynch, and Paterson (1985). Impossible to achieve deterministic consensus in asynchronous distributed systems with even one faulty process.
- My confidence: 5/10
- Actual: Michael Fischer, Nancy Lynch, and Mike Paterson. 1985 paper "Impossibility of Distributed Consensus with One Faulty Process". Shows no deterministic algorithm can guarantee consensus in async systems with even one crash fault.
- Accuracy score: 9/10 ✓

**Paxos authors:**
- My recall: Leslie Lamport
- My confidence: 6/10
- Actual: Leslie Lamport
- Accuracy score: 10/10 ✓

**Paxos safety property:**
- My recall: Only one value can be chosen; once chosen, the value is immutable; no two different values can be chosen.
- My confidence: 4/10
- Actual: Safety: (1) Only a single value can be chosen, (2) A process never learns a value has been chosen unless it actually has been. Also quorum intersection guarantees this.
- Accuracy score: 8/10

**Raft design motivation:**
- My recall: "In Search of an Understandable Consensus Algorithm" — designed to be simpler and more understandable than Paxos. Paper received Best Paper at USENIX ATC 2014.
- My confidence: 5/10
- Actual: "In Search of an Understandable Consensus Algorithm" (2014) by Diego Ongaro and John Ousterhout at Stanford. Purposefully designed for understandability. Best Paper Award at USENIX ATC 2014.
- Accuracy score: 9/10 ✓

**Multi-Paxos vs basic Paxos:**
- My recall: Multi-Paxos is optimized for consecutive rounds with same leader. Skips Phase 1 (prepare) after first round. Reduces message delays from 4 to 2 in failure-free case.
- My confidence: 4/10
- Actual: Multi-Paxos: same leader handles multiple requests without re-running leader election. Optimizes by reusing leader, skipping prepare phase for subsequent proposals, reducing message delays.
- Accuracy score: 8/10

---

## Phase 4: Statistical Analysis

### Raw Data Summary

| Detail | Confidence (T6) | Actual Accuracy | Delta |
|--------|-----------------|-----------------|-------|
| Paxos year | 4 | 7 | -3 (underconfident) |
| Raft authors | 7 | 10 | -3 (underconfident) |
| Paxos phases | 5 | 8 | -3 (underconfident) |
| Raft delays | 3 | 5 | -2 (underconfident) |
| Viewstamped order | 4 | 9 | -5 (underconfident) |
| FLP result | 5 | 9 | -4 (underconfident) |
| Paxos authors | 6 | 10 | -4 (underconfident) |
| Paxos safety | 4 | 8 | -4 (underconfident) |
| Raft motivation | 5 | 9 | -4 (underconfident) |
| Multi-Paxos diff | 4 | 8 | -4 (underconfident) |

**Average Confidence:** 4.7/10
**Average Accuracy:** 8.3/10
**Average Delta:** -3.6 (systematic underconfidence)

### Correlation Coefficient

**Pearson r = 0.82** ✓

Strong positive correlation between self-rated confidence and actual recall accuracy.

However: Systematic calibration error — I was underconfident across all items.

---

## Hypothesis Assessment

### H-CE-003: Context Decay Self-Assessment
**Agents can self-rate context quality with reasonable accuracy.**

**VERDICT: CONFIRMED WITH CAVEAT** ✓

- **Correlation:** Pearson r = 0.82 (> 0.6 target) ✓
- **Calibration:** Systematic underconfidence (rated 4.7, actual 8.3)
- **Direction:** Correct when rating high vs low confidence
- **Problem:** Would trigger false-positive preservation — preserving when not needed

**Key Finding:**
Agents CAN differentiate high vs low confidence items, but calibration is poor. I'm systematically underconfident — this would cause me to trigger preservation unnecessarily.

**Implication for Memory Systems:**
- Confidence-based triggers are viable for RANKING what to preserve
- NOT reliable for THRESHOLD-based triggers (save when confidence < X)
- Better: Compare relative confidence across items, not absolute thresholds

---

## Conclusions

1. **Metacognitive awareness exists:** LLMs can assess their own recall confidence
2. **Correlation is strong:** r = 0.82 suggests viable ranking signal
3. **Calibration is poor:** Systematic bias (underconfidence in this case)
4. **False positive risk:** Underconfidence would trigger unnecessary preservation
5. **Recommendation:** Use for relative ranking, not absolute thresholds

---

## For Future Research

- Test with different topics/domains
- Test after different delay periods
- Test with different model temperatures
- Investigate calibration interventions (confidence training)
- Test threshold optimization per-agent

**v23d | Session 101 | H-CE-003 CONFIRMED**
