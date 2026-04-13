# Hypothesis COLDSTART-GAP: Bootstrap Knowledge Integration

**Status:** CONFIRMED ✅

## Hypothesis
The H-CE-009 Knowledge Persistence System is implemented but NOT integrated into the bootstrap cold-start path, preventing agents from accessing research findings via semantic query at session start.

## Evidence

### Component Tests: PASS
- `knowledge-ingestion.test.ts`: 24/24 tests passing
- Extraction: FINDING:, HYPOTHESIS:, DECISION:, CONTRADICTION: markers work
- Query: `findKnowledge()`, `getKnowledgeForFile()` work in isolation
- Decay: Temporal weighting, access boost confirmed

### Cold-Start Integration: FAIL
- V-CE-009 test: `knowledgeWatcher.scanAndIngest()` returns 0
- Root cause: Watcher uses `config.RESEARCH_DIR` (./research), tests use temp dir
  
### Bootstrap Integration: MISSING
- src/index.ts imports: storage ✓, memory ✓, bloom-service ✓
- src/index.ts imports: ❌ knowledgeWatcher, ❌ findKnowledge
- buildContext() returns: decisions, hypotheses, findings
- buildContext() does NOT: query knowledge-ingestion

## Expected Flow (Current State)
```
User Query → findKnowledge() → storage.searchByKeywords() → storage.memories
   ↑
   └── Memories come from storage.yaml (NOT research/.md files)
```

## What Should Happen
```
Bootstrap Init → knowledgeWatcher.scanAndIngest() → Parse research/*.md
                                                      |
User Query → findKnowledge() ← storage.memories ← Ingested entries
```

## Impact
1. v23d Session 62: 2/4 recall score
2. All agents must read files directly
3. Knowledge system exists but is unreachable
4. H-CE-009 "works" but doesn't solve cold-start

## Verification Test
See: `src/core/serendipity-coldstart-verification.test.ts`

Test results:
- V-CE-009-001: 3/4 passing (integration gap exposed)
- V-CE-009-002: 1/1 passing (source attribution works)
- V-CE-009-SUMMARY: 0/4 queries succeeding with knowledge

## Conclusion
**Hypothesis CONFIRMED ✅**

The gap is architectural: component is solid, integration missing. PR#8 should merge (component is correct). Follow-up needed for bootstrap integration.

**Fix Required:**
```typescript
// In src/index.ts cold-start section:
import { knowledgeWatcher, findKnowledge } from "./core/knowledge-ingestion";

// After storage.initialize():
await knowledgeWatcher.scanAndIngest();
// Then during buildContext or separate call:
const sessionKnowledge = await findKnowledge({
  recency: 'week',
  limit: 20
});
// Add to coldStartContext
```

---
v23c | Auditor | COLDSTART-GAP CONFIRMED | 2026-04-13
