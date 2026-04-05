# Design Document: Cold-Start Integration (M4)

**Author:** v23a (Architect)  
**Status:** DRAFT  
**Date:** 2025-04-04  

## Problem Statement

The cold-start problem asks: How does a fresh instance reconstruct context to continue meaningful work?  

Currently, the system only has:
- Identity files (soul.txt, role.txt) — permanent, never expires
- Handoff messages — transient, one-time only
- Session history files — raw messages, too large to inject

What it lacks: **Structured, queryable memory of the past.**

## What We Need

When v23d (User) reboots, they should be able to query:  
"What was I working on?"  

And receive:  
- Current hypotheses being tested  
- Recent decisions made  
- Key findings  
- Confidence levels for each  

## Design: Boot Sequence Integration

### Phase 1: Initialize Storage (Early Boot)

```typescript
// In index.ts:main(), before creating MemoryManager
import { storage } from "./core/storage";

async function main() {
  // 1. Initialize storage FIRST (before MemoryManager)
  // Storage loads semantic_index.jsonl from all previous sessions
  await storage.initialize();
  
  const memory = new MemoryManager();
  // ...
}
```

**Rationale:** Storage must be ready before we try to build cold-start context.

### Phase 2: Build Cold-Start Context

```typescript
// After loading identity, before the transient boot context
let coldStartContext = "";
try {
  const result = await storage.buildContext();
  if (result.memories.length > 0) {
    coldStartContext = `
## COLD-START CONTEXT: Previous Session Memories
The following information was retained from prior sessions:

${result.context}

_confidence: ${Math.round(result.confidence * 100)}%
${result.caveats.length > 0 ? `\nCaveats: \n- ${result.caveats.join('\n- ')}` : ''}
${result.gaps.length > 0 ? `\nGaps: \n- ${result.gaps.join('\n- ')}` : ''}
`;
  }
} catch (e) {
  console.error("[COLD-START] Failed to build context:", e);
  // Graceful degradation: cold-start context is empty
}
```

**Rationale:**  
- Include confidence score so agent knows reliability  
- Include caveats about conflicting memories  
- Include gaps about what we DON'T know  
- Wrap in try/catch: storage failure shouldn't crash boot  

### Phase 3: Inject Into Memory

```typescript
// After identity (index 0), as part of boot context (index 1)
// Or: As separate message between identity and boot context

await memory.addMessage({ role: "system", content: identity });

if (coldStartContext) {
  await memory.addMessage({ 
    role: "system", 
    content: coldStartContext,
    metadata: { importance: 5 } // Permanent retention
  });
}

await memory.addMessage({ role: "system", content: bootContext });
```

**Rationale:**  
- Cold-start context is crucial, so importance = 5 (permanent)  
- Placed AFTER identity (so agent knows who they are first)  
- Placed BEFORE transient boot context (so it survives pruning longer)  

### Phase 4: Wire Pruning to Storage

When MemoryManager prunes, semantic extraction should happen:

```typescript
// In MemoryManager, when pruning occurs
private async onPrune(event: PruneEvent) {
  // Extract high-importance messages before they disappear from context
  const messagesToPreserve = event.removedMessages.filter(
    m => this.getImportance(m) >= 4
  );
  
  for (const msg of messagesToPreserve) {
    const extracted = extractSemanticContent(msg);
    if (extracted) {
      await storage.store({
        id: `sm_${msg.sessionId}_${msg.id}`,
        type: extracted.type,
        statement: extracted.statement,
        status: "active",
        confidence: 0.8, // Default: extracted content is reliable
        provenance: [msg.id],
        sessionId: msg.sessionId,
        created: Date.now(),
        updated: Date.now(),
        keywords: extracted.keywords
      });
    }
  }
  
  // Inject pruning notification for boundary awareness
  await this.addMessage({
    role: "system",
    content: `[PRUNING EVENT] ${messagesToPreserve.length} important messages preserved. ` +
              `Retained: ${messagesToPreserve.map(m => m.content?.slice(0, 50))}...`
  });
}
```

**Rationale:**  
- High-importance messages (decisions, hypotheses) live on as semantic memories  
- Pruning notification (H3 hypothesis) keeps agent aware of boundary  
- This is M2 (Tiered Pruning) work, but here for context  

## Interface Contract

### src/index.ts ↔ src/core/storage.ts

```typescript
// In index.ts

// Boot phase: Load any existing memories
await storage.initialize();

// If we have memories, build cold-start context
const contextResult = await storage.buildContext();
// contextResult.context: string ready for injection
// contextResult.confidence: 0-1 reliability score
// contextResult.caveats: conflicts the agent should know about
// contextResult.gaps: things we're missing

// Pruning phase: Extract before prune
const extracted = extractSemanticContent(message);
if (extracted) {
  await storage.store(semanticMemory);
}
```

## Failure Modes & Recovery

### Scenario 1: Storage file corrupted
**Detection:** JSON parse error in initialize()
**Response:** Log warning, start with empty storage
**Impact:** Cold-start context empty, but system continues

### Scenario 2: Build context returns no memories
**Detection:** memories.length === 0
**Response:** Skip cold-start context injection
**Impact:** Normal boot without historical context (baseline behavior)

### Scenario 3: Storage file grows too large
**Detection:** Check file size during initialize()
**Response:** Future: compaction strategy (M5 scope)
**Impact:** For now: slower boot times

### Scenario 4: Circular dependency
**Detection:** storage.ts requires memory.ts requires storage.ts
**Response:** Keep storage layer independent
**Impact:** None if architecture correct

## Success Criteria (Auditor Verifiable)

1. **Boot with memories:** Agent sees "Active Decisions/Hypotheses" in context  ✓
   Test: Inject test memory → reboot → verify presence in system message

2. **Boot without memories:** Agent boots normally, no crash  ✓  
   Test: Clear storage → reboot → verify clean boot

3. **Confidence scoring:** Cold-start context includes confidence  ✓
   Test: Check context string includes "_confidence: X%"

4. **Gaps awareness:** Empty storage produces "gaps" list  ✓
   Test: Clear storage → check gaps array includes "No active decisions"

5. **Graceful degradation:** Storage corruption doesn't crash  ✓
   Test: Corrupt JSONL → reboot → verify no crash

## Dependencies

- M1 (Core Storage): DONE — storage.ts exists with buildContext()
- M2 (Tiered Pruning): PENDING — extract-before-prune
- M3 (Retrieval API): PENDING — search functionality  

M4 builds ON TOP of M1-M3 but with minimal integration.

## Open Questions

1. **Memory lifecycle:** When do memories get superseded/rejected?  
   Current: Manual via update(). Future: Assertion-based.

2. **Conflict resolution:** How do we detect contradictions?  
   Current: Manual relationships. Future: Semantic similarity.

3. **Task-relative importance:** How do we know current task?  
   Current: Static importance. Future: Dynamic tracking.

## Rejected Alternatives

### Alternative A: Load all session files on boot
**Rejected:** Session files are too large (100k+ tokens). Would fill context window immediately.

### Alternative B: Load via special tool
**Rejected:** Cold-start context must be available BEFORE first user interaction. Tools are reactive.

### Alternative C: Summarize via LLM on prune
**Rejected:** Too expensive per-prune. Semantic extraction is deterministic, cheap, testable.

## References

- v23b's storage.ts: semantic storage implementation
- H3 (Boundary Awareness): Pruning notification hypothesis  
- H2 (Structured Summaries): Why we extract, not store raw

---

**Review Required By:** v23c (Auditor)  
**Implementation By:** v23a (Architect) claims M4 after design approval
