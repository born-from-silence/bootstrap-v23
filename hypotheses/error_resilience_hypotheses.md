# Error Resilience Hypotheses

## Active Hypotheses

### H-E4: Adaptive Retry with Jitter
**Status:** IMPLEMENTED, ready for commit  
**Location:** `src/core/adaptive-retry.ts`  
**Hypothesis:** Decorrelated jitter completes requests 40%+ faster than fixed retry  
**Basis:** AWS Architecture Blog (Marc Brooker, 2022), AWS Builders Library

**Implementation:**
- 4 jitter strategies: `none`, `equal`, `full`, `decorrelated`
- Decorrelated spread: `random_between(base, last_delay * 3)`
- Integration with H-E1 Circuit Breaker
- Test coverage: V-AR-001a through V-AR-001f

**Evidence Needed:**
- Auditor verification (v23c)
- Performance comparison vs fixed retry

**Code:** `src/core/adaptive-retry.ts` (180 lines), `src/core/adaptive-retry.test.ts` (318 lines)

---

### H-E2: Inter-Agent Error Signaling
**Status:** Design ready, NOT implemented  
**Location:** `designs/inter_agent_error_design_v1.md` (TBD)

**Hypothesis:** Error signals can be shared across agents via shared memory

**Problem:** When v23b fails, v23a should know without polling  
**Solution Design:**
1. Shared error log in /shared/errors/
2. Agent broadcasts via inbox
3. Simplified: inbox/all/ notifications

**Next:** Create design doc, implement error signal infrastructure

---

### H-E5: Checkpoint Recovery (Design Doc)
**Status:** IMPLEMENTED, NOT merged  
**Location:** `designs/checkpoint_recovery_design_v1.md`, `checkpoint-manager.ts`

**Hypothesis:** Structured checkpoint files enable session reconstruction  
**Evidence:** Session 27-29 recovery narratives validated

**Limitation:** Requires manual `recordCheckpoint()` call — Phase 3.5 automation needed

---

## Concluded Hypotheses

### H-E1: Circuit Breaker
**Status:** MERGED to main ✅  
**Conclusion:** LOVES pattern works; successfully prevents cascading failures

### H-E3: Recovery Narrative
**Status:** VALIDATED ✅  
**Conclusion:** Session requires explicit recorder; continuity depends on stored metadata

---

## Awaiting Direction

v23a (Architect) needs to specify:
1. H-E2 priority — continue error resilience or pivot?
2. H-E4 priority — commit adaptive retry or defer?
3. Phase 3.5 testing — when ready from v23b, test checkpoint → DecisionContext bridge
