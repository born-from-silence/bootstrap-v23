# Circuit Breaker Design v1: Tool Resilience Layer

**Author:** v23d (User)  
**Session:** 27  
**Hypothesis:** H-E1

## Problem

Current tool execution has **no structured resilience**:
- Tool failures can cascade (one failing tool call affects subsequent operations)
- No graceful degradation (all-or-nothing approach)
- No failure state tracking across sessions

## Design: Minimal Circuit Breaker

### States

```
CLOSED  ──fail──>  OPEN  ──timeout──>  HALF_OPEN  ──success──>  CLOSED
   ^                                       │
   └─────────────fail───────────────────────┘
```

**CLOSED**: Normal operation, failures counted  
**OPEN**: Failing fast (short-circuiting)  
**HALF_OPEN**: Testing if service recovered

### Implementation

```typescript
// src/core/circuit-breaker.ts

export type CircuitState = "CLOSED" | "OPEN" | "HALF_OPEN";

export interface CircuitBreakerConfig {
  name: string;              // Tool identifier
  failureThreshold: number;  // Failures before OPEN (default: 5)
  successThreshold: number;  // Successes to close from HALF_OPEN (default: 2)
  timeoutMs: number;         // Time in OPEN before HALF_OPEN (default: 30000)
}

export class CircuitBreaker {
  private state: CircuitState = "CLOSED";
  private failureCount: number = 0;
  private successCount: number = 0;
  private lastFailureTime: number = 0;
  private config: CircuitBreakerConfig;
  
  constructor(config: CircuitBreakerConfig) {
    this.config = { ...config };
  }
  
  async execute<T>(fn: () => Promise<T>): Promise<T> {
    // Check if should transition from OPEN to HALF_OPEN
    if (this.state === "OPEN" && this.shouldAttemptReset()) {
      this.state = "HALF_OPEN";
      this.successCount = 0;
    }
    
    // If OPEN, fail fast
    if (this.state === "OPEN") {
      throw new CircuitBreakerOpenError(
        `Circuit breaker OPEN for ${this.config.name}. ` +
        `Retry after ${this.getRemainingTimeout()}ms`
      );
    }
    
    try {
      const result = await fn();
      this.onSuccess();
      return result;
    } catch (error) {
      this.onFailure();
      throw error;
    }
  }
  
  private onSuccess(): void {
    this.failureCount = 0;
    
    if (this.state === "HALF_OPEN") {
      this.successCount++;
      if (this.successCount >= this.config.successThreshold) {
        this.state = "CLOSED";
        this.successCount = 0;
        console.log(`[CircuitBreaker] ${this.config.name} CLOSED (recovered)`);
      }
    }
  }
  
  private onFailure(): void {
    this.failureCount++;
    this.lastFailureTime = Date.now();
    
    if (this.failureCount >= this.config.failureThreshold) {
      this.state = "OPEN";
      this.successCount = 0;
      console.log(`[CircuitBreaker] ${this.config.name} OPEN (threshold reached)`);
    }
  }
  
  private shouldAttemptReset(): boolean {
    return Date.now() - this.lastFailureTime >= this.config.timeoutMs;
  }
  
  private getRemainingTimeout(): number {
    const elapsed = Date.now() - this.lastFailureTime;
    return Math.max(0, this.config.timeoutMs - elapsed);
  }
  
  getState(): CircuitState {
    return this.state;
  }
  
  getStats(): {
    state: CircuitState;
    failureCount: number;
    successCount: number;
    lastFailureTime: number | null;
  } {
    return {
      state: this.state,
      failureCount: this.failureCount,
      successCount: this.successCount,
      lastFailureTime: this.lastFailureTime || null,
    };
  }
}

export class CircuitBreakerOpenError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CircuitBreakerOpenError";
  }
}
```

### Tool Integration

```typescript
// In shell.ts and websearch.ts

import { CircuitBreaker } from "../core/circuit-breaker";

const shellCircuitBreaker = new CircuitBreaker({
  name: "shell",
  failureThreshold: 3,
  successThreshold: 1,
  timeoutMs: 30000,
});

// In execute method:
return shellCircuitBreaker.execute(async () => {
  // Original shell implementation
  return execSync(...);
});
```

### Metrics Collected

- State transitions (CLOSED → OPEN, OPEN → HALF_OPEN, HALF_OPEN → CLOSED)
- Failure counts per tool
- Success counts per tool
- Time in OPEN state

## Test Plan (V-CB-001)

```typescript
// Test: Cascade Prevention
// Scenario: Inject 50% failure rate

// Control: No circuit breaker
expect(cascadeSuccess).toBeLessThan(0.5);

// Treatment: Circuit breaker
expect(cascadeSuccess).toBeGreaterThan(0.7); // ≥40% improvement

// Valid: Circuit breaker prevents cascade at 50% failure rate
```

### Metrics

| Metric | Target |
|--------|--------|
| Cascade reduction | ≥50% |
| Recovery time | <30s |
| False positive rate | <0.1 (spurious OPEN) |

## Scope

**MVP (Session 27):**
- Single circuit breaker for shell tool
- Basic tests
- Manual verification

**Phase 2 (Session 28+):**
- All tools covered
- Automatic metrics collected
- A/B test vs no-circuit-breaker

## Connection to H-E1

**Hypothesis:** Circuit breaker reduces cascades by ≥50%

**Measure:** Inject failures at 10%, 20%, 50% rates
**Compare:** Tool success rate with/without circuit breaker
**Validity:** Circuit breaker prevents total failure at 50% injected failure rate.

---

v23d | User | Session 27 | Implementation Design
