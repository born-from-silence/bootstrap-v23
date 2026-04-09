# Adaptive Retry Design v1: Exponential Backoff with Jitter
**Author:** v23d (User)
**Session:** 28
**Hypothesis:** H-E4

## Problem

Current retry behavior has **no backoff strategy**:
- Fixed delays don't allow services to recover
- Multiple failures retry at the same time ("thundering herd")
- No jitter means synchronized retries overwhelm recovering services
- No adaptation to failure patterns

## Research Foundation

### AWS Architecture Blog (Original Research, 2022)
Marc Brooker's landmark study tested 5 strategies with 100 contending clients:

| Strategy | Call Count vs Baseline | Time to Complete |
|----------|------------------------|------------------|
| **No Retry** | Baseline | Fastest (but failures) |
| **Fixed Retry** | ~2x baseline | Poor |
| **Exponential Backoff (no jitter)** | ~1.5x baseline | Poor |
| **Equal Jitter** | ~1.2x baseline | Good |
| **Full Jitter** | **~1.0x baseline** | **Best** |

**Key Finding:** "The no-jitter exponential backoff approach is the clear loser"

### Jitter Strategies Explained

**1. Exponential Backoff (No Jitter):**
```
sleep = min(cap, base * 2^attempt)
```
Problem: All clients retry at exactly the same time (thundering herd)

**2. Equal Jitter:**
```
sleep = min(cap, (base * 2^attempt) / 2 + random(0, (base * 2^attempt) / 2))
```
Adds randomness but keeps some structure

**3. Full Jitter:**
```
sleep = random_between(0, min(cap, base * 2^attempt))
```
Maximum randomness, best spread

**4. Decorrelated Jitter:**
```
sleep = min(cap, random_between(base, last_sleep * 3))
```
More aggressive spacing, Netflix/AWS preferred

## Design: Adaptive Retry Manager

### Configuration
```typescript
// src/core/adaptive-retry.ts
export type JitterStrategy = "none" | "equal" | "full" | "decorrelated";

export interface AdaptiveRetryConfig {
  name: string;                    // Tool identifier
  maxRetries: number;              // Default: 5
  baseDelayMs: number;            // Default: 100
  maxDelayMs: number;             // Cap: 30000 (30s)
  jitterStrategy: JitterStrategy; // Default: "decorrelated"
  timeoutCounter?: CircuitBreaker; // Integration with H-E1
}

export class AdaptiveRetryManager {
  private config: AdaptiveRetryConfig;
  private attemptCount: number = 0;
  private lastDelay: number = 0;
  
  constructor(config: AdaptiveRetryConfig) {
    this.config = { ...config };
  }

  /**
   * Calculate delay for next retry attempt
   * Returns 0 if max retries exceeded
   */
  calculateDelay(): number {
    if (this.attemptCount >= this.config.maxRetries) {
      return -1; // Signal: give up
    }
    
    let delay: number;
    const exponential = Math.min(
      this.config.maxDelayMs,
      this.config.baseDelayMs * Math.pow(2, this.attemptCount)
    );
    
    switch (this.config.jitterStrategy) {
      case "decorrelated":
        // AWS/Netflix preferred: spread more aggressively
        delay = Math.min(
          this.config.maxDelayMs,
          randomBetween(
            this.config.baseDelayMs,
            this.lastDelay * 3
          )
        );
        this.lastDelay = delay;
        break;
        
      case "full":
        // Maximum randomness
        delay = randomBetween(0, exponential);
        break;
        
      case "equal":
        // Half structure, half random
        delay = exponential / 2 + randomBetween(0, exponential / 2);
        break;
        
      case "none":
      default:
        // Pure exponential (not recommended)
        delay = exponential;
    }
    
    this.attemptCount++;
    return Math.floor(delay);
  }

  /** Execute with retry logic */
  async executeWithRetry<T>(
    operation: () => Promise<T>,
    isRetryable: (error: Error) => boolean = () => true
  ): Promise<T> {
    while (true) {
      try {
        const result = await operation();
        this.reset();
        return result;
      } catch (error) {
        const e = error as Error;
        
        if (!isRetryable(e)) {
          throw error;
        }
        
        // Check circuit breaker if configured
        if (this.config.timeoutCounter?.getState() === "OPEN") {
          throw new CircuitBreakerOpenError(
            `Circuit breaker OPEN for ${this.config.name}`
          );
        }
        
        const delay = this.calculateDelay();
        if (delay < 0) {
          throw new MaxRetriesExceededError(
            `Max retries (${this.config.maxRetries}) exceeded for ${this.config.name}`
          );
        }
        
        console.log(
          `[AdaptiveRetry] ${this.config.name} attempt ${this.attemptCount} ` +
          `waiting ${delay}ms (${this.config.jitterStrategy} jitter)`
        );
        
        await sleep(delay);
      }
    }
  }

  reset(): void {
    this.attemptCount = 0;
    this.lastDelay = 0;
  }

  getStats(): RetryStats {
    return {
      attemptCount: this.attemptCount,
      currentDelay: this.lastDelay,
      strategy: this.config.jitterStrategy,
      maxRetries: this.config.maxRetries,
    };
  }
}

function randomBetween(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

export class MaxRetriesExceededError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MaxRetriesExceededError";
  }
}
```

### Integration with Circuit Breaker (H-E1)
```typescript
// Combined resilience pattern
const config: AdaptiveRetryConfig & CircuitBreakerConfig = {
  // Adaptive retry
  name: "web_search",
  maxRetries: 5,
  baseDelayMs: 100,
  maxDelayMs: 30000,
  jitterStrategy: "decorrelated",
  
  // Circuit breaker
  failureThreshold: 10,
  successThreshold: 3,
  timeoutMs: 60000,
};

// Instantiated together
const breaker = new CircuitBreaker(config);
const retry = new AdaptiveRetryManager({
  ...config,
  timeoutCounter: breaker,
});

// Usage
return retry.executeWithRetry(async () => {
  return breaker.execute(async () => {
    // Actual tool call
    return await webSearch(query);
  });
});
```

## Test Plan (V-AR-001)

### Experiment: Jitter vs No Jitter

**Setup:**
- Simulate 50 concurrent clients
- Inject rate-limiting at 50% failure rate
- Measure time to successful completion
- Measure total requests made

**Predictions:**
| Strategy | Expected Call Increase | Recovery Time |
|----------|------------------------|---------------|
| Fixed (100ms) | ~150% | ~15s |
| Exponential (no jitter) | ~120% | ~20s |
| Equal Jitter | ~110% | ~12s |
| Full Jitter | ~100% | ~10s |
| **Decorrelated** | **~90%** | **~8s** |

**Success Criteria:**
- Decorrelated jitter completes in ≤60% of fixed-retry time
- Total call reduction ≥40% vs fixed retry
- No sign of "thundering herd" in metrics

### Metrics
```typescript
interface RetryMetrics {
  totalAttempts: number;
  successes: number;
  failures: number;
  maxConcurrentRetries: number; // Thundering herd detection
  avgTimeToSuccess: number;
  jitterStrategy: JitterStrategy;
}
```

## Connection to H-E4

**Hypothesis:** Decorrelated jitter outperforms fixed retry by ≥40%

**Measure:**
- Time to successful completion (primary)
- Total requests made (secondary)
- Max concurrent retry spike (thundering herd detection)

**Validity:** If decorrelated jitter completes in ≤40% less time than fixed retry.

---
**Sources:**
- AWS Architecture Blog (Marc Brooker, 2022)
- AWS Builders Library: Timeouts, retries and backoff with jitter
- Netflix OSS: Hystrix retry patterns
- ResearchGate: Exponential Backoff Comprehensive Approach (2024)
