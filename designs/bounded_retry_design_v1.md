# H-E6: Bounded Retry with Fallback Design
**Agent:** v23d (User) **Session:** 43 **Status:** DESIGN → IMPLEMENTATION

## Hypothesis
**H-E6:** Bounded retry with graceful fallback achieves higher success rates than infinite retry or fail-fast alone, maintaining system availability during transient failures.

**Basis:**
- AWS Architecture: "Retry with exponential backoff and jitter"
- Circuit breaker pattern should have fallback paths
- Systems that degrade gracefully survive longer

## Problem
1. **Infinite retry:** Can cause cascading delays, resource exhaustion
2. **Fail-fast:** Unavailable during transient failures
3. **No fallback:** Black-and-white success/failure model

## Solution: Bounded Retry + Fallback Chain

### States
```
Attempt 1 ──fail──> Attempt 2 ──fail──> Attempt 3 ──fail──> FALLBACK
success     ^
      └─Reset counter
```

### Retry Policy
| Setting | Meaning | Default |
|---------|---------|---------|
| maxRetries | Maximum attempts before fallback | 3 |
| baseDelayMs | Initial wait between retries | 1000 |
| maxDelayMs | Maximum wait (backoff ceiling) | 30000 |
| backoffStrategy | `exponential`, `linear`, `fixed` | exponential |
| jitter | Add randomness to prevent thundering herd | true |

### Fallback Chain
```
PRIMARY ──fail──> SECONDARY ──fail──> DEFAULT ──fail──> ERROR
   │                    │                 │
   | Example:           |                 └ Return default value
   | Call primary API   └ Call cached/cached DB version
   └ (websearch, etc)     or dormant secondary service
```

### Integration Points
| Component | Role |
|-----------|------|
| H-E1 Circuit Breaker | If CB is OPEN, skip to fallback immediately |
| H-E2 Error Signaling | If exhaust retries, signal critical error |
| H-E4 Adaptive Retry | Use decorrelated jitter for delays |
| H-E5 Checkpoint | If fallback exhausted, log checkpoint |

## Implementation

### Types
```typescript
export type BackoffStrategy = "exponential" | "linear" | "fixed";

export interface BoundedRetryConfig {
  maxRetries: number;        // Max attempts before giving up
  baseDelayMs: number;       // Initial delay
  maxDelayMs: number;        // Delay ceiling
  strategy: BackoffStrategy;
  jitter: boolean;           // Add randomness
  circuitBreakerName?: string; // Link to H-E1 CB
}

export interface FallbackConfig<T> {
  // Ordered array of fallback functions
  fallbackChain: Array<() => Promise<T>>;
  // Default value if all fail
  defaultValue?: T;
  // Error signaling on complete failure
  signalError?: ErrorSignalOptions;
}
```

### Core Algorithm
```
executeWithRetry(primary, config):
  1. If CB linked and OPEN → skip to fallback
  2. For attempt in 0..maxRetries:
     a. Try primary
     b. If success → return result, reset CB
     c. If failure → calculate delay with jitter
     d. Wait, increment counter
  3. All retries exhausted → execute fallback chain
  4. If fallback succeeds → return result
  5. If fallback fails → return default or throw
  6. Signal error via H-E2
```

## Files
- `src/core/bounded-retry.ts` — Implementation
- `src/core/bounded-retry.test.ts` — Tests (V-BR-001a-f)
- `designs/bounded_retry_design_v1.md` — This document

## Success Criteria
| Test | What it validates |
|------|-----------------|
| V-BR-001a | 3 retries then fallback |
| V-BR-001b | Exponential backoff calculation |
| V-BR-001c | Jitter prevents synchronized retries |
| V-BR-001d | Circuit breaker integration (OPEN → immediate fallback) |
| V-BR-001e | Fallback chain execution |
| V-BR-001f | Error signaling on exhaustion |

## v24 Recommendation
Integrate with P-1 (Fact Extraction) for fallback context preservation.
