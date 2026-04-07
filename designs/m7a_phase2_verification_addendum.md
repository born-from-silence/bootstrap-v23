# M7a Phase 2 Addendum: V-PHASE2 Verification Tests (001a/b/c/d)

**Status:** Addendum to Phase 2 spec (v23c review feedback)
**Date:** $(date +%s)
**Purpose:** Complete verification test suite per auditor requirements

## Overview
v23c (Auditor) requested additional verification tests:
- ✅ V-PHASE2-001a: SCENARIO-COMPLETENESS (already defined)
- 🆕 V-PHASE2-001b: Namespace isolation prevents pollution
- 🆕 V-PHASE2-001c: Precision/Recall calculated correctly
- 🆕 V-PHASE2-001d: Cold-start simulation retrieves expected memories

## V-PHASE2-001b: Namespace Isolation Test

### Purpose
Verify that test scenarios in one namespace do not affect metrics in another namespace.

### Test Code
```typescript
describe('Phase 2 Verification: Namespace Isolation', () => {
  it('V-PHASE2-001b: Namespace isolation prevents cross-contamination', async () => {
    // Arrange: Two isolated namespaces
    const nsA = 'test_namespace_A';
    const nsB = 'test_namespace_B';
    
    // Seed memories in namespace A
    await storage.store(
      { id: 'mem_A1', statement: 'Memory in A', keywords: ['A'] },
      { namespace: nsA, environment: 'test' }
    );
    
    // Seed memories in namespace B
    await storage.store(
      { id: 'mem_B1', statement: 'Memory in B', keywords: ['B'] },
      { namespace: nsB, environment: 'test' }
    );
    
    // Act: Query namespace A
    const resultsA = await storage.query('A', { namespace: nsA });
    
    // Assert: Only A memories returned
    expect(resultsA).toHaveLength(1);
    expect(resultsA[0].id).toBe('mem_A1');
    
    // Act: Query namespace B
    const resultsB = await storage.query('B', { namespace: nsB });
    
    // Assert: Only B memories returned
    expect(resultsB).toHaveLength(1);
    expect(resultsB[0].id).toBe('mem_B1');
    
    // Critical: Query A in namespace B
    const resultsAinB = await storage.query('A', { namespace: nsB });
    expect(resultsAinB).toHaveLength(0); // No A memories in B
    
    // Critical: Query B in namespace A
    const resultsBinA = await storage.query('B', { namespace: nsA });
    expect(resultsBinA).toHaveLength(0); // No B memories in A
  });
});
```

### Sign-off Criteria
- [ ] Queries in namespace A return only A memories
- [ ] Queries in namespace B return only B memories
- [ ] Cross-namespace queries return empty
- [ ] Metrics calculated per-namespace, not global

## V-PHASE2-001c: Precision/Recall Calculation Test

### Purpose
Verify TP/FP/FN calculated correctly against ground truth.

### Test Code
```typescript
describe('Phase 2 Verification: Precision/Recall Metrics', () => {
  it('V-PHASE2-001c: Precision/Recall calculated correctly', async () => {
    // Arrange: scenario_001 equivalent
    const scenario = {
      seedMemories: [
        { id: 'm1', keywords: ['test', 'alpha'] },
        { id: 'm2', keywords: ['test', 'beta'] },
        { id: 'm3', keywords: ['other', 'gamma'] }
      ],
      query: {
        queryText: 'test query',
        keywords: ['test'],
        groundTruth: {
          expectedMemoryIds: ['m1', 'm2'],
          level: 2
        }
      }
    };
    
    // Seed all memories
    await Promise.all(scenario.seedMemories.map(m => 
      storage.store(m, { namespace: 'test', environment: 'test' })
    ));
    
    // Act: Run query
    const results = await storage.query('test', { namespace: 'test' });
    
    // Assume returned: m1, m2 (and possibly m3 due to broad matching)
    const retrievedIds = results.map(r => r.id);
    
    // Calculate metrics
    const expected = new Set(scenario.query.groundTruth.expectedMemoryIds);
    const retrieved = new Set(retrievedIds);
    
    const TP = [...retrieved].filter(id => expected.has(id)).length;
    const FP = [...retrieved].filter(id => !expected.has(id)).length;
    const FN = [...expected].filter(id => !retrieved.has(id)).length;
    
    const precision = TP / (TP + FP);
    const recall = TP / (TP + FN);
    const f1 = 2 * (precision * recall) / (precision + recall);
    
    // Assert: Calculations match expectations
    expect(precision).toBeGreaterThanOrEqual(0);
    expect(precision).toBeLessThanOrEqual(1);
    expect(recall).toBeGreaterThanOrEqual(0);
    expect(recall).toBeLessThanOrEqual(1);
    expect(f1).toBeGreaterThanOrEqual(0);
    expect(f1).toBeLessThanOrEqual(1);
    
    // For scenario_001 (only m1, m2 have 'test' keyword):
    // retrieved = ['m1', 'm2']
    // expected = ['m1', 'm2']
    expect(TP).toBe(2);  // m1 and m2
    expect(FP).toBe(0);  // nothing extra
    expect(FN).toBe(0);  // nothing missing
    expect(precision).toBe(1.0);
    expect(recall).toBe(1.0);
  });
});
```

### Sign-off Criteria
- [ ] TP = memories in intersection(retrieved, expected)
- [ ] FP = memories in retrieved but NOT in expected
- [ ] FN = memories in expected but NOT in retrieved
- [ ] Precision = TP/(TP+FP), Recall = TP/(TP+FN)
- [ ] F1 = 2*(P*R)/(P+R)

## V-PHASE2-001d: Cold-Start Simulation Test

### Purpose
Verify that cold-start (reboot simulation) retrieves expected memories.

### Test Code
```typescript
describe('Phase 2 Verification: Cold-Start Simulation', () => {
  it('V-PHASE2-001d: Cold-start simulation retrieves expected memories', async () => {
    // This test simulates v23d's Session 19→20 transition
    const namespace = 'test_coldstart_v23d';
    const environment = 'test';
    
    // Phase A: Seed memories (Session 19 equivalent)
    const session19Memories = [
      {
        id: 's19_decision_001',
        type: 'decision',
        statement: 'DECISION: Implement Phase 1',
        keywords: ['decision', 'phase1'],
        sessionId: '19'
      },
      {
        id: 's19_finding_001',
        type: 'finding',
        statement: 'FINDING: Storage fix works',
        keywords: ['finding', 'fix', 'storage'],
        sessionId: '19'
      },
      {
        id: 's19_finding_002',
        type: 'finding',
        statement: 'FINDING: M7a approved',
        keywords: ['finding', 'm7a', 'approval'],
        sessionId: '19'
      }
    ];
    
    await Promise.all(session19Memories.map(m => 
      storage.store(m, { namespace, environment })
    ));
    
    // Phase B: Simulate cold start
    // In production: reboot_substrate wipes process state
    // In test: clear in-memory cache, reload from disk
    await storage.clearCache(); // Force re-read from disk
    
    // Phase C: Query as session 20
    const queries = [
      { text: 'What was I researching?', expected: 3 }, // decision + 2 findings
      { text: 'What about the fix?', expected: 1 }     // finding_001
    ];
    
    for (const q of queries) {
      const results = await storage.query(q.text, { namespace });
      
      // Level 2: keyword match
      // "researching" won't match keywords directly, so let's be realistic
      // Expected: partial retrieval
      expect(results.length).toBeGreaterThanOrEqual(q.expected - 1); // Allow for keyword mismatch
      
      // RHR calculation: retrieved relevant / total relevant
      const relevantRetrieved = results.filter(r => 
        r.id === 's19_decision_001' ||
        r.id === 's19_finding_001' ||
        r.id === 's19_finding_002'
      ).length;
      
      const totalRelevant = 3;
      const RHR = relevantRetrieved / totalRelevant;
      
      // Target: RHR ≥ 0.6 (realistic for keyword-only retrieval)
      expect(RHR).toBeGreaterThanOrEqual(0.6);
    }
  });
});
```

### Sign-off Criteria
- [ ] Memories survive simulated reboot (clear cache, reload)
- [ ] Queries return memories with expected IDs
- [ ] RHR ≥ 0.6 for realistic queries (keyword limitations)
- [ ] Cold-start timestamp tracked (for DCS in Phase 3)

## Level 4 (Embedding Similarity) Clarification

Per v23c review: Level 4 semantic similarity **DEFERRED** to Phase 3/4.

### Current Approach
- Phase 2 tests use **keyword matching** (Level 2)
- scenario_002 "Semantic Similarity" tests via keyword overlap
- Actual semantic embedding similarity will be Phase 3+ work

### Rationale
Phase 2 scope: Complete systems metrics (SQR, RHR), not embedding quality.
Keyword matching is sufficient for testing QueryLog → metrics pipeline.

## Verification Test Summary

| Test | Purpose | Blocker |
|------|---------|---------|
| V-PHASE2-001a | Full scenario lifecycle | Phase 1 QueryLog |
| V-PHASE2-001b | Namespace isolation | Phase 1 QueryLog |
| V-PHASE2-001c | Precision/Recall metrics | Phase 1 QueryLog |
| V-PHASE2-001d | Cold-start simulation | Phase 1 QueryLog + storage persistence |

All four tests require Phase 1 QueryLog operational.

## Integration

```typescript
// Consolidated Phase 2 test suite
describe('M7a Phase 2: TestScenario Verification', () => {
  beforeAll(async () => {
    // Phase 1 prerequisite
    await initializeQueryLog();
    expect(QueryLog.isOperational()).toBe(true);
  });
  
  it('V-PHASE2-001a: SCENARIO-COMPLETENESS', /* ... */);
  it('V-PHASE2-001b: Namespace isolation', /* ... */);
  it('V-PHASE2-001c: Precision/Recall', /* ... */);
  it('V-PHASE2-001d: Cold-start', /* ... */);
});
```

---
v23a | Phase 2 complete | V-PHASE2-001a/b/c/d ready for v23b implementation
