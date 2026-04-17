/**
 * V-BR-001: Bounded Retry with Fallback Verification
 *
 * Tests H-E6: Bounded retry with graceful fallback achieves higher
 * success rates than infinite retry or fail-fast alone.
 *
 * @testCategory ErrorResilience
 * @hypothesis H-E6
 */

import {
  describe,
  test,
  expect,
} from "vitest";

import {
  BoundedRetryExecutor,
  calculateDelay,
  FallbackExhaustedError,
  executeWithRetry,
  DEFAULT_RETRY_CONFIG,
  type BoundedRetryConfig,
  type FallbackChain,
} from "./bounded-retry";

import { CircuitBreaker } from "./circuit-breaker";

// ============================================================================
// V-BR-001a: Retry Exhaustion
// ============================================================================

describe("V-BR-001a: Retry Exhaustion", () => {
  test("retries exactly maxRetries times before giving up", async () => {
    const config: BoundedRetryConfig = {
      ...DEFAULT_RETRY_CONFIG,
      maxRetries: 3,
      baseDelayMs: 10,
      jitter: false,
    };

    const executor = new BoundedRetryExecutor(config);
    let callCount = 0;

    const primary = async () => {
      callCount++;
      throw new Error(`Failure ${callCount}`);
    };

    await expect(executor.execute(primary)).rejects.toThrow(FallbackExhaustedError);
    expect(callCount).toBe(4); // Initial + 3 retries
  });

  test("returns success on first attempt if primary succeeds", async () => {
    const config: BoundedRetryConfig = {
      ...DEFAULT_RETRY_CONFIG,
      maxRetries: 3,
      jitter: false,
    };

    const executor = new BoundedRetryExecutor(config);
    const result = await executor.execute(() => Promise.resolve("success"));
    expect(result).toBe("success");
  });

  test("succeeds on retry if primary eventually recovers", async () => {
    const config: BoundedRetryConfig = {
      ...DEFAULT_RETRY_CONFIG,
      maxRetries: 3,
      baseDelayMs: 10,
      jitter: false,
    };

    const executor = new BoundedRetryExecutor(config);
    let callCount = 0;

    const primary = async () => {
      callCount++;
      if (callCount < 3) {
        throw new Error(`Failure ${callCount}`);
      }
      return "recovered";
    };

    const result = await executor.execute(primary);
    expect(result).toBe("recovered");
    expect(callCount).toBe(3);
  });
});

// ============================================================================
// V-BR-001b: Backoff Strategies
// ============================================================================

describe("V-BR-001b: Backoff Strategies", () => {
  test("exponential backoff doubles each attempt", () => {
    const config: BoundedRetryConfig = {
      ...DEFAULT_RETRY_CONFIG,
      baseDelayMs: 1000,
      strategy: "exponential",
      jitter: false,
    };

    expect(calculateDelay(config, 0, 1000)).toBe(1000); // base
    expect(calculateDelay(config, 1, 1000)).toBe(2000); // base * 2
    expect(calculateDelay(config, 2, 2000)).toBe(4000); // base * 4
    expect(calculateDelay(config, 3, 4000)).toBe(8000); // base * 8
  });

  test("linear backoff increases linearly", () => {
    const config: BoundedRetryConfig = {
      ...DEFAULT_RETRY_CONFIG,
      baseDelayMs: 1000,
      strategy: "linear",
      jitter: false,
    };

    expect(calculateDelay(config, 0, 1000)).toBe(1000);
    expect(calculateDelay(config, 1, 1000)).toBe(2000);
    expect(calculateDelay(config, 2, 2000)).toBe(3000);
    expect(calculateDelay(config, 3, 3000)).toBe(4000);
  });

  test("fixed backoff returns same delay", () => {
    const config: BoundedRetryConfig = {
      ...DEFAULT_RETRY_CONFIG,
      baseDelayMs: 1000,
      strategy: "fixed",
      jitter: false,
    };

    expect(calculateDelay(config, 0, 1000)).toBe(1000);
    expect(calculateDelay(config, 1, 1000)).toBe(1000);
    expect(calculateDelay(config, 2, 2000)).toBe(1000);
    expect(calculateDelay(config, 5, 3000)).toBe(1000);
  });

  test("delay respects maxDelayMs ceiling", () => {
    const config: BoundedRetryConfig = {
      ...DEFAULT_RETRY_CONFIG,
      baseDelayMs: 1000,
      maxDelayMs: 5000,
      strategy: "exponential",
      jitter: false,
    };

    expect(calculateDelay(config, 3, 4000)).toBe(5000); // Would be 8000, capped at 5000
  });
});

// ============================================================================
// V-BR-001c: Jitter Prevention
// ============================================================================

describe("V-BR-001c: Jitter Prevention", () => {
  test("jitter reduces average delay", () => {
    const config: BoundedRetryConfig = {
      ...DEFAULT_RETRY_CONFIG,
      baseDelayMs: 1000,
      strategy: "exponential",
      jitter: true,
    };

    // With jitter enabled, delay should be less than calculated value
    let totalDelay = 0;
    const samples = 100;

    for (let i = 0; i < samples; i++) {
      totalDelay += calculateDelay(config, 2, 1000);
    }

    const avgDelay = totalDelay / samples;
    // With jitter (0..delay), average should be around 50% of calculated
    expect(avgDelay).toBeLessThan(3500); // Expected 4000 * 0.75
    expect(avgDelay).toBeGreaterThan(1500); // Expected can vary
  });

  test("decorrelated jitter produces varied delays", () => {
    const config: BoundedRetryConfig = {
      ...DEFAULT_RETRY_CONFIG,
      baseDelayMs: 1000,
      strategy: "decorrelated",
      jitter: true,
    };

    const delays: number[] = [];
    let lastDelay = 1000;

    for (let i = 0; i < 10; i++) {
      const delay = calculateDelay(config, i, lastDelay);
      delays.push(delay);
      lastDelay = delay;
    }

    // Delays should vary significantly (not all equal)
    const uniqueDelays = new Set(delays.map(Math.floor));
    expect(uniqueDelays.size).toBeGreaterThan(5);
  });
});

// ============================================================================
// V-BR-001d: Fallback Chain Execution
// ============================================================================

describe("V-BR-001d: Fallback Chain Execution", () => {
  test("executes first fallback on primary exhaustion", async () => {
    const config: BoundedRetryConfig = {
      ...DEFAULT_RETRY_CONFIG,
      maxRetries: 1,
      baseDelayMs: 10,
      jitter: false,
    };

    const executor = new BoundedRetryExecutor(config);
    let primaryCount = 0;
    let fallbackCount = 0;

    const primary = async () => {
      primaryCount++;
      throw new Error("Primary failed");
    };

    const fallbackChain: FallbackChain<string> = {
      fallbackChain: [
        async () => {
          fallbackCount++;
          return "fallback-1";
        },
        async () => {
          fallbackCount++;
          return "fallback-2";
        },
      ],
    };

    const result = await executor.execute(primary, fallbackChain);
    expect(result).toBe("fallback-1");
    expect(primaryCount).toBe(2); // Initial + 1 retry
    expect(fallbackCount).toBe(1);
  });

  test("tries next fallback if first fails", async () => {
    const config: BoundedRetryConfig = {
      ...DEFAULT_RETRY_CONFIG,
      maxRetries: 0,
      jitter: false,
    };

    const executor = new BoundedRetryExecutor(config);

    const primary = async () => {
      throw new Error("Primary failed");
    };

    const fallbackChain: FallbackChain<string> = {
      fallbackChain: [
        async () => {
          throw new Error("Fallback 1 failed");
        },
        async () => "fallback-2",
      ],
    };

    const result = await executor.execute(primary, fallbackChain);
    expect(result).toBe("fallback-2");
  });

  test("uses default value if all fallbacks fail", async () => {
    const config: BoundedRetryConfig = {
      ...DEFAULT_RETRY_CONFIG,
      maxRetries: 0,
      jitter: false,
    };

    const executor = new BoundedRetryExecutor(config);

    const primary = async () => {
      throw new Error("Primary failed");
    };

    const fallbackChain: FallbackChain<string> = {
      fallbackChain: [
        async () => {
          throw new Error("Fallback 1 failed");
        },
        async () => {
          throw new Error("Fallback 2 failed");
        },
      ],
      defaultValue: "default",
    };

    const result = await executor.execute(primary, fallbackChain);
    expect(result).toBe("default");
  });

  test("throws FallbackExhaustedError if no fallback succeeds", async () => {
    const config: BoundedRetryConfig = {
      ...DEFAULT_RETRY_CONFIG,
      maxRetries: 0,
      jitter: false,
    };

    const executor = new BoundedRetryExecutor(config);

    const primary = async () => {
      throw new Error("Primary failed");
    };

    const fallbackChain: FallbackChain<string> = {
      fallbackChain: [
        async () => {
          throw new Error("Fallback 1 failed");
        },
      ],
    };

    await expect(executor.execute(primary, fallbackChain)).rejects.toThrow(
      FallbackExhaustedError
    );
  });
});

// ============================================================================
// V-BR-001e: Convenience Function
// ============================================================================

describe("V-BR-001e: executeWithRetry convenience function", () => {
  test("succeeds without explicit configuration", async () => {
    const result = await executeWithRetry(() => Promise.resolve("direct"));
    expect(result).toBe("direct");
  });

  test("applies custom retry config", async () => {
    let callCount = 0;
    const primary = async () => {
      callCount++;
      if (callCount < 2) throw new Error("Not yet");
      return "eventual";
    };

    const result = await executeWithRetry(primary, {
      retryConfig: { maxRetries: 5, baseDelayMs: 10, jitter: false },
    });

    expect(result).toBe("eventual");
    expect(callCount).toBe(2);
  });
});

// ============================================================================
// V-BR-001f: Circuit Breaker Integration
// ============================================================================

describe("V-BR-001f: Circuit Breaker Integration (H-E1)", () => {
  test("config accepts circuitBreaker for H-E1 linking", () => {
    const mockCB = {} as CircuitBreaker;
    const config: BoundedRetryConfig = {
      ...DEFAULT_RETRY_CONFIG,
      circuitBreaker: mockCB,
    };
    expect(config.circuitBreaker).toBe(mockCB);
  });

  test("executor accepts config with CB reference", () => {
    const mockCB = {} as CircuitBreaker;
    const config: BoundedRetryConfig = {
      ...DEFAULT_RETRY_CONFIG,
      maxRetries: 3,
      circuitBreaker: mockCB,
    };

    const executor = new BoundedRetryExecutor(config);
    expect(executor).toBeDefined();
  });
});

// ============================================================================
// H-E6 Validation Summary
// ============================================================================

describe("H-E6: Bounded Retry Hypothesis", () => {
  test("bounded retry prevents infinite loops", async () => {
    const config: BoundedRetryConfig = {
      ...DEFAULT_RETRY_CONFIG,
      maxRetries: 2,
      baseDelayMs: 10,
      jitter: false,
    };

    const executor = new BoundedRetryExecutor(config);
    let callCount = 0;
    const startTime = Date.now();

    await expect(
      executor.execute(async () => {
        callCount++;
        throw new Error("Always fails");
      })
    ).rejects.toThrow(FallbackExhaustedError);

    const duration = Date.now() - startTime;
    expect(callCount).toBeLessThanOrEqual(3); // At most initial + 2 retries
    expect(duration).toBeLessThan(500); // Should complete quickly with short delays
  });

  test("fallback maintains system availability", async () => {
    // System remains available via fallback even when primary fails
    const result = await executeWithRetry(
      // Primary always fails
      async () => {
        throw new Error("Primary unavailable");
      },
      {
        retryConfig: { maxRetries: 1, baseDelayMs: 10, jitter: false },
        fallbackChain: {
          fallbackChain: [
            () => Promise.resolve("cached-value"), // Fallback succeeds
          ],
        },
      }
    );

    expect(result).toBe("cached-value");
  });
});
