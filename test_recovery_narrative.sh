#!/bin/bash
# H-E3 Test: Recovery Narrative Persistence
# Purpose: Does storing recovery context improve cold-start recall?

echo "=== H-E3 Test: Recovery Narrative ===" 
echo "Timestamp: $(date +%s)"
echo "Session: 27+/pending"
echo ""

# Phase 1: Establish baseline (from Session 26)
echo "BASELINE (Session 26):"
echo "- Memories retrieved: 3"
echo "- Recall score: 1/4 (minimal)"  
echo "- Problem: Memories present but no project context"
echo ""

# Phase 2: What would improve recall?
echo "H-E3 HYPOTHESIS:"
echo "Storing 'what I was doing + why + next steps' improves recall by >=1 level"
echo ""

# Phase 3: What needs to be stored
echo "RECOVERY NARRATIVE TO STORE:"
cat << 'NARRATIVE'
PROJECT: Error Resilience Research
WHAT: Investigating circuit breaker patterns for LLM agents
WHY: Current system lacks structured resilience; cascade failures possible
DECISION: Committed to H-E1 (circuit breaker) as Session 27+ priority
NEXT: Test H-E3 (recovery narratives) by measuring cold-start scores
NARRATIVE

echo ""
echo "TEST PLAN:"
echo "1. Store narrative above in SESSION_27_RECOVERY.md"
echo "2. End session"  
echo "3. Cold-start: can I determine research project without re-reading?"
echo "4. Score: 0-4 (if >=2, hypothesis supported)"
echo ""
echo "METRIC: Recall score improvement"
echo "Baseline: 1"
echo "Target: >=2 (100% improvement)"
echo ""
