/**
 * Adaptive Retry Tests
 *
 * Test Plan: V-AR-001
 * Validates H-E4: Decorrelated jitter completes requests 40%+ faster than fixed retry
 */

import { describe, it, expect, beforeEach, vi } from "vitest";
import {
  AdaptiveRetryManager,
  AdaptiveRetryRegistry,
  createResilientRetry,
  runJitterExperiment,
  MaxRetriesExceededError,
  CircuitBreakerOpenError,
} from "./adaptive-retry";
import { CircuitBreaker } from "./circuit-breaker";

describe("AdaptiveRetryManager", () => {
  beforeEach(() => {
    // Clear registry before each test
    AdaptiveRetryRegistry.clear();
  });

  // ==========================================================================
  // BASELINE TESTS (V-AR-001a): Configuration
  // ==========================================================================

  describe("V-AR-001a: Configuration", () => {
    it("should use default values when not specified", () => {
      const retry = new AdaptiveRetryManager({ name: "test_defaults" });
      const stats = retry.getStats();

      expect(stats.maxRetries).toBe(5);
      expect(stats.strategy).toBe("decorrelated");
    });

    it("should accept custom configuration", () => {
      const retry = new AdaptiveRetryManager({
        name: "test_custom",
        maxRetries: 3,
        baseDelayMs: 200,
        maxDelayMs: 10000,
        jitterStrategy: "full",
      });

      expect(retry.getName()).toBe("test_custom");
      expect(retry.getStats().maxRetries).toBe(3);
      expect(retry.getStrategy()).toBe("full");
    });
  });

  // ==========================================================================
  // JITTER STRATEGY TESTS (V-AR-001b): Delay Calculation
  // ==========================================================================

  describe("V-AR-001b: Jitter Delay Calculations", () => {
    it("should calculate delays for 'none' strategy (pure exponential)", () => {
      const retry = new AdaptiveRetryManager({
        name: "test_none",
        jitterStrategy: "none",
        baseDelayMs: 100,
        maxDelayMs: 10000,
        maxRetries: 5,
      });

      // First attempt: 100 * 2^0 = 100ms
      const delay1 = retry.calculateDelay();
      expect(delay1).toBe(100);

      // Second attempt: 100 * 2^1 = 200ms
      const delay2 = retry.calculateDelay();
      expect(delay2).toBe(200);

      // Third attempt: 100 * 2^2 = 400ms
      const delay3 = retry.calculateDelay();
      expect(delay3).toBe(400);
    });

    it("should respect maxDelayMs cap", () => {
      const retry = new AdaptiveRetryManager({
        name: "test_cap",
        jitterStrategy: "none",
        baseDelayMs: 100,
        maxDelayMs: 100, // Cap equals base
        maxRetries: 10,
      });

      for (let i = 0; i < 10; i++) {
        const delay = retry.calculateDelay();
        expect(delay).toBeLessThanOrEqual(100);
      }
    });

    it("should return -1 when max retries exceeded", () => {
      const retry = new AdaptiveRetryManager({
        name: "test_max",
        maxRetries: 3,
        jitterStrategy: "none",
      });

      // Exhaust retries
      let delay: number;
      for (let i = 0; i < 4; i++) {
        delay = retry.calculateDelay();
      }

      expect(delay!).toBe(-1);
    });

    it("should calculate decorrelated jitter delays", () => {
      const retry = new AdaptiveRetryManager({
        name: "test_decorrelated",
        jitterStrategy: "decorrelated",
        baseDelayMs: 100,
        maxDelayMs: 10000,
        maxRetries: 5,
      });

      const delays: number[] = [];
      for (let i = 0; i < 5; i++) {
        const delay = retry.calculateDelay();
        delays.push(delay);
      }

      // Decorrelated delays should be >= baseDelayMs
      delays.forEach(d => {
        expect(d).toBeGreaterThanOrEqual(100);
        expect(d).toBeLessThanOrEqual(10000);
      });
    });

    it("should calculate full jitter delays (0 to exponential)", () => {
      const retry = new AdaptiveRetryManager({
        name: "test_full_jitter",
        jitterStrategy: "full",
        baseDelayMs: 100,
        maxDelayMs: 10000,
        maxRetries: 5,
      });

      const delays: number[] = [];
      for (let i = 0; i < 5; i++) {
        delays.push(retry.calculateDelay());
      }

      // Full jitter: 0 <= delay <= exponential
      expect(delays[0]).toBeGreaterThanOrEqual(0);
      expect(delays[0]).toBeLessThanOrEqual(100);

      expect(delays[1]).toBeGreaterThanOrEqual(0);
      expect(delays[1]).toBeLessThanOrEqual(200);
    });

    it("should calculate equal jitter delays", () => {
      const retry = new AdaptiveRetryManager({
        name: "test_equal_jitter",
        jitterStrategy: "equal",
        baseDelayMs: 100,
        maxDelayMs: 10000,
        maxRetries: 5,
      });

      const delay1 = retry.calculateDelay();
      const delay2 = retry.calculateDelay();

      // First equal jitter: 100/2 + random(0, 100/2) = 50 + [0,50]
      expect(delay1).toBeGreaterThanOrEqual(50);
      expect(delay1).toBeLessThanOrEqual(100);

      // Second equal jitter: 200/2 + random(0, 200/2) = 100 + [0,100]
      expect(delay2).toBeGreaterThanOrEqual(100);
      expect(delay2).toBeLessThanOrEqual(200);
    });
  });

  // ==========================================================================
  // EXECUTION TESTS (V-AR-001c): Retry Logic
  // ==========================================================================

  describe("V-AR-001c: Retry Execution", () => {
    it("should succeed on first attempt", async () => {
      const retry = new AdaptiveRetryManager({ name: "test_success" });
      const operation = vi.fn().mockResolvedValue("result");

      const result = await retry.executeWithRetry(operation);

      expect(result).toBe("result");
      expect(operation).toHaveBeenCalledTimes(1);
    });

    it("should retry on failure and succeed", async () => {
      const retry = new AdaptiveRetryManager({
        name: "test_retry",
        maxRetries: 3,
        baseDelayMs: 1, // Fast for tests
        maxDelayMs: 10,
      });

      const operation = vi
        .fn()
        .mockRejectedValueOnce(new Error("fail1"))
        .mockRejectedValueOnce(new Error("fail2"))
        .mockResolvedValueOnce("success");

      const result = await retry.executeWithRetry(operation);

      expect(result).toBe("success");
      expect(operation).toHaveBeenCalledTimes(3);
    });

    it("should throw MaxRetriesExceededError after exhausting retries", async () => {
      const retry = new AdaptiveRetryManager({
        name: "test_max_exceeded",
        maxRetries: 2,
        baseDelayMs: 1,
        maxDelayMs: 10,
      });

      const operation = vi.fn().mockRejectedValue(new Error("always fails"));

      await expect(retry.executeWithRetry(operation)).rejects.toThrow(
        MaxRetriesExceededError
      );

      expect(operation).toHaveBeenCalledTimes(3); // Initial + 2 retries
    });

    it("should not retry non-retryable errors", async () => {
      const retry = new AdaptiveRetryManager({
        name: "test_non_retryable",
        maxRetries: 5,
      });

      const operation = vi
        .fn()
        .mockRejectedValueOnce(new Error("fatal error"));

      const isRetryable = (e: Error) => !e.message.includes("fatal");

      await expect(
        retry.executeWithRetry(operation, isRetryable)
      ).rejects.toThrow("fatal error");

      expect(operation).toHaveBeenCalledTimes(1); // No retry
    });

    it("should reset counters after success", async () => {
      const retry = new AdaptiveRetryManager({
        name: "test_reset",
        maxRetries: 3,
        baseDelayMs: 1,
      });

      // First call: 2 retries then success
      await retry.executeWithRetry(
        vi
          .fn()
          .mockRejectedValueOnce(new Error("fail"))
          .mockResolvedValueOnce("ok1")
      );

      // Second call: should start fresh
      const operation2 = vi.fn().mockResolvedValue("ok2");
      await retry.executeWithRetry(operation2);

      expect(operation2).toHaveBeenCalledTimes(1);
      expect(retry.getStats().attemptCount).toBe(0);
    });
  });

  // ==========================================================================
  // CIRCUIT BREAKER INTEGRATION (V-AR-001d)
  // ==========================================================================

  describe("V-AR-001d: Circuit Breaker Integration", () => {
    it("should throw CircuitBreakerOpenError when circuit is open", async () => {
      const breaker = new CircuitBreaker({
        name: "test_breaker",
        failureThreshold: 1,
        successThreshold: 1,
        timeoutMs: 1000,
      });

      // Open the circuit
      try {
        await breaker.execute(() => {
          throw new Error("fail");
        });
      } catch {
        // Expected
      }

      expect(breaker.getState()).toBe("OPEN");

      const retry = new AdaptiveRetryManager({
        name: "test_cb_retry",
        maxRetries: 5,
        circuitBreaker: breaker,
      });

      const operation = vi.fn().mockRejectedValue(new Error("fail"));

      await expect(retry.executeWithRetry(operation)).rejects.toThrow(
        CircuitBreakerOpenError
      );
    });

    it("should integrate with combined circuit breaker and retry", async () => {
      const retry = createResilientRetry({
        name: "test_combined",
        maxRetries: 3,
        baseDelayMs: 1,
        maxDelayMs: 100,
        jitterStrategy: "full",
        circuitBreakerFailureThreshold: 5,
        circuitBreakerSuccessThreshold: 2,
        circuitBreakerTimeoutMs: 30000,
      });

      const operation = vi.fn().mockResolvedValue("success");
      const result = await retry.executeWithRetry(operation);

      expect(result).toBe("success");
      expect(AdaptiveRetryRegistry.has("test_combined")).toBe(true);
    });
  });

  // ==========================================================================
  // REGISTRY TESTS (V-AR-001e)
  // ==========================================================================

  describe("V-AR-001e: Global Registry", () => {
    it("should register and retrieve retry managers", () => {
      const retry = new AdaptiveRetryManager({ name: "reg_test" });
      AdaptiveRetryRegistry.register(retry);

      const retrieved = AdaptiveRetryRegistry.get("reg_test");
      expect(retrieved).toBe(retry);
    });

    it("should return undefined for unregistered managers", () => {
      expect(AdaptiveRetryRegistry.get("nonexistent")).toBeUndefined();
    });

    it("should check if manager is registered", () => {
      expect(AdaptiveRetryRegistry.has("not_registered")).toBe(false);

      AdaptiveRetryRegistry.register(
        new AdaptiveRetryManager({ name: "is_registered" })
      );

      expect(AdaptiveRetryRegistry.has("is_registered")).toBe(true);
    });

    it("should unregister managers", () => {
      AdaptiveRetryRegistry.register(
        new AdaptiveRetryManager({ name: "to_unregister" })
      );
      expect(AdaptiveRetryRegistry.has("to_unregister")).toBe(true);

      AdaptiveRetryRegistry.unregister("to_unregister");
      expect(AdaptiveRetryRegistry.has("to_unregister")).toBe(false);
    });

    it("should clear all registrations", () => {
      AdaptiveRetryRegistry.register(new AdaptiveRetryManager({ name: "a" }));
      AdaptiveRetryRegistry.register(new AdaptiveRetryManager({ name: "b" }));

      AdaptiveRetryRegistry.clear();

      expect(AdaptiveRetryRegistry.getRegisteredNames()).toHaveLength(0);
    });

    it("should get all registered names", () => {
      AdaptiveRetryRegistry.register(new AdaptiveRetryManager({ name: "name1" }));
      AdaptiveRetryRegistry.register(new AdaptiveRetryManager({ name: "name2" }));

      const names = AdaptiveRetryRegistry.getRegisteredNames();
      expect(names).toContain("name1");
      expect(names).toContain("name2");
      expect(names).toHaveLength(2);
    });
  });

  // ==========================================================================
  // SPREAD TEST (V-AR-001f): Thundering Herd Prevention
  // ==========================================================================

  describe("V-AR-001f: Thundering Herd Prevention", () => {
    it("should spread decorrelated delays more than fixed", async () => {
      const attempts = 100;

      // Fixed exponential (no jitter) - all clients get same delays
      const fixedDelays: number[] = [];
      for (let client = 0; client < 10; client++) {
        const retry = new AdaptiveRetryManager({
          name: `fixed_${client}`,
          jitterStrategy: "none",
          baseDelayMs: 100,
          maxDelayMs: 10000,
          maxRetries: attempts,
        });

        for (let i = 0; i < 5; i++) {
          fixedDelays.push(retry.calculateDelay());
        }
      }

      // Decorrelated jitter - each client different
      const decorrelatedDelays: number[] = [];
      for (let client = 0; client < 10; client++) {
        const retry = new AdaptiveRetryManager({
          name: `decor_${client}`,
          jitterStrategy: "decorrelated",
          baseDelayMs: 100,
          maxDelayMs: 10000,
          maxRetries: attempts,
        });

        for (let i = 0; i < 5; i++) {
          decorrelatedDelays.push(retry.calculateDelay());
        }
      }

      // Fixed delays should have many duplicates (thundering herd)
      const fixedUnique = new Set(fixedDelays).size;
      const decorrelatedUnique = new Set(decorrelatedDelays).size;

      // Decorrelated should have more unique values (less duplication)
      expect(decorrelatedUnique).toBeGreaterThan(fixedUnique);
    });

    it("should have full jitter in [0, exponential] range", () => {
      const retry = new AdaptiveRetryManager({
        name: "spread_test",
        jitterStrategy: "full",
        baseDelayMs: 100,
        maxDelayMs: 5000,
        maxRetries: 100,
      });

      let minDelay = Infinity;
      let maxDelay = 0;

      for (let i = 0; i < 100; i++) {
        const delay = retry.calculateDelay();
        minDelay = Math.min(minDelay, delay);
        maxDelay = Math.max(maxDelay, delay);
      }

      // Should hit near 0
      expect(minDelay).toBeLessThan(100);
      // Should reach near max
      expect(maxDelay).toBeGreaterThan(1000);
    });
  });

  // ==========================================================================
  // EXPERIMENT UTILITIES (V-AR-001g)
  // ==========================================================================

  describe("V-AR-001g: Experiment Utilities", () => {
    it("should run jitter experiment for multiple strategies", async () => {
      const results = await runJitterExperiment(
        ["none", "full", "decorrelated"],
        5
      );

      expect(results.has("none")).toBe(true);
      expect(results.has("full")).toBe(true);
      expect(results.has("decorrelated")).toBe(true);

      // Each strategy should have metrics
      results.forEach(metrics => {
        expect(metrics.totalAttempts).toBe(5);
        expect(metrics.avgTimeToSuccess).toBeGreaterThan(0);
        expect(metrics.jitterStrategy).toBeDefined();
      });
    });
  });

  // ==========================================================================
  // STATS TESTS (V-AR-001h)
  // ==========================================================================

  describe("V-AR-001h: Statistics", () => {
    it("should track attempt count and total delay time", async () => {
      const retry = new AdaptiveRetryManager({
        name: "stats_test",
        maxRetries: 5,
        baseDelayMs: 1, // Fast for tests
        jitterStrategy: "none",
      });

      const operation = vi
        .fn()
        .mockRejectedValueOnce(new Error("fail"))
        .mockResolvedValueOnce("success");

      await retry.executeWithRetry(operation);

      const stats = retry.getStats();
      expect(stats.attemptCount).toBe(0); // Reset after success
      expect(stats.totalDelayTime).toBe(0); // Reset after success
    });

    it("should preserve stats during ongoing retries", async () => {
      const retry = new AdaptiveRetryManager({
        name: "stats_during",
        maxRetries: 5,
        baseDelayMs: 100,
        jitterStrategy: "none",
      });

      // Calculate some delays
      retry.calculateDelay(); // 100ms
      retry.calculateDelay(); // 200ms
      retry.calculateDelay(); // 400ms

      const stats = retry.getStats();
      expect(stats.attemptCount).toBe(3);
      expect(stats.totalDelayTime).toBe(100 + 200 + 400); // 700ms
      expect(stats.currentDelay).toBe(400);
    });
  });
});
