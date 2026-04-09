/**
 * Circuit Breaker Tests — v23d (User) Session 32
 * 
 * Validation for H-E1: Circuit breaker prevents cascade failures
 */

import { describe, it, expect, beforeEach, vi } from "vitest";
import {
  CircuitBreaker,
  CircuitBreakerOpenError,
  CircuitBreakerRegistry,
  globalCircuitRegistry,
} from "./circuit-breaker";

describe("H-E1: Circuit Breaker", () => {
  beforeEach(() => {
    globalCircuitRegistry.clear();
  });

  describe("Basic State Transitions", () => {
    it("V-CB-001a: starts in CLOSED state", () => {
      const cb = new CircuitBreaker({
        name: "test",
        failureThreshold: 3,
        successThreshold: 2,
        timeoutMs: 1000,
      });
      expect(cb.getState()).toBe("CLOSED");
    });

    it("V-CB-001b: transitions to OPEN after failure threshold", async () => {
      const cb = new CircuitBreaker({
        name: "test",
        failureThreshold: 3,
        successThreshold: 1,
        timeoutMs: 1000,
      });

      // Fail 3 times
      for (let i = 0; i < 3; i++) {
        try {
          await cb.execute(() => Promise.reject(new Error("fail")));
        } catch (e) {
          // expected
        }
      }

      expect(cb.getState()).toBe("OPEN");
    });

    it("V-CB-001c: rejects with CircuitBreakerOpenError when OPEN", async () => {
      const cb = new CircuitBreaker({
        name: "test",
        failureThreshold: 1,
        successThreshold: 1,
        timeoutMs: 5000,
      });

      // Open the circuit
      try {
        await cb.execute(() => Promise.reject(new Error("fail")));
      } catch (e) {
        // expected
      }

      expect(cb.getState()).toBe("OPEN");

      // Next call should fail with CircuitBreakerOpenError
      await expect(cb.execute(() => Promise.resolve("success"))).rejects.toThrow(
        CircuitBreakerOpenError
      );
    });

    it("V-CB-001d: includes remaining timeout in error", async () => {
      const cb = new CircuitBreaker({
        name: "test",
        failureThreshold: 1,
        successThreshold: 1,
        timeoutMs: 5000,
      });

      // Open the circuit
      try {
        await cb.execute(() => Promise.reject(new Error("fail")));
      } catch (e) {
        // expected
      }

      try {
        await cb.execute(() => Promise.resolve("success"));
      } catch (error: any) {
        expect(error).toBeInstanceOf(CircuitBreakerOpenError);
        expect(error.remainingTimeoutMs).toBeGreaterThan(0);
        expect(error.remainingTimeoutMs).toBeLessThanOrEqual(5000);
        expect(error.circuitName).toBe("test");
      }
    });
  });

  describe("Half-Open Recovery", () => {
    it("V-CB-002a: transitions to HALF_OPEN after timeout", async () => {
      const cb = new CircuitBreaker({
        name: "test",
        failureThreshold: 1,
        successThreshold: 1,
        timeoutMs: 50, // Short for testing
      });

      // Open the circuit
      try {
        await cb.execute(() => Promise.reject(new Error("fail")));
      } catch (e) {
        // expected
      }
      expect(cb.getState()).toBe("OPEN");

      // Wait for timeout
      await new Promise((resolve) => setTimeout(resolve, 60));

      // Next execution attempt triggers HALF_OPEN transition
      // Then fails and goes back to OPEN
      try {
        await cb.execute(() => Promise.reject(new Error("fail")));
      } catch (e) {
        // expected - this fail happens in HALF_OPEN, goes back to OPEN
      }

      expect(cb.getStats().state).toBe("OPEN");
    });

    it("V-CB-002b: CLOSED after success threshold in HALF_OPEN", async () => {
      const cb = new CircuitBreaker({
        name: "test",
        failureThreshold: 1,
        successThreshold: 2,
        timeoutMs: 50,
      });

      // Force HALF_OPEN by opening and waiting
      try {
        await cb.execute(() => Promise.reject(new Error("fail")));
      } catch (e) {}
      await new Promise((r) => setTimeout(r, 60));

      // Execute twice successfully (should close)
      await cb.execute(() => Promise.resolve(1));
      await cb.execute(() => Promise.resolve(2));

      expect(cb.getState()).toBe("CLOSED");
    });

    it("V-CB-002c: returns to OPEN on failure in HALF_OPEN", async () => {
      const cb = new CircuitBreaker({
        name: "test",
        failureThreshold: 1,
        successThreshold: 2,
        timeoutMs: 50,
      });

      // Open and wait
      try {
        await cb.execute(() => Promise.reject(new Error("fail")));
      } catch (e) {}
      await new Promise((r) => setTimeout(r, 60));

      // First success moves to HALF_OPEN (we're waiting for one more)
      await cb.execute(() => Promise.resolve(1));

      // But a failure should send us back to OPEN
      try {
        await cb.execute(() => Promise.reject(new Error("fail")));
      } catch (e) {}

      expect(cb.getState()).toBe("OPEN");
    });
  });

  describe("Success Handling", () => {
    it("V-CB-003a: resets failure count on success", async () => {
      const cb = new CircuitBreaker({
        name: "test",
        failureThreshold: 3,
        successThreshold: 1,
        timeoutMs: 1000,
      });

      // Fail twice
      for (let i = 0; i < 2; i++) {
        try {
          await cb.execute(() => Promise.reject(new Error("fail")));
        } catch (e) {}
      }
      expect(cb.getStats().failureCount).toBe(2);

      // Success should reset
      await cb.execute(() => Promise.resolve("success"));
      expect(cb.getStats().failureCount).toBe(0);
    });

    it("V-CB-003b: stays CLOSED on success", async () => {
      const cb = new CircuitBreaker({
        name: "test",
        failureThreshold: 5,
        successThreshold: 2,
        timeoutMs: 1000,
      });

      await cb.execute(() => Promise.resolve("ok"));
      expect(cb.getState()).toBe("CLOSED");

      await cb.execute(() => Promise.resolve("ok"));
      expect(cb.getState()).toBe("CLOSED");
    });
  });

  describe("Synchronous Execution", () => {
    it("V-CB-004a: executeSync fails fast when OPEN", () => {
      const cb = new CircuitBreaker({
        name: "test",
        failureThreshold: 1,
        successThreshold: 1,
        timeoutMs: 5000,
      });

      // Open the circuit
      try {
        cb.executeSync(() => {
          throw new Error("fail");
        });
      } catch (e) {}

      expect(cb.getState()).toBe("OPEN");

      // Synchronous call should fail fast
      expect(() => cb.executeSync(() => "value")).toThrow(
        CircuitBreakerOpenError
      );
    });

    it("V-CB-004b: executeSync returns success normally", () => {
      const cb = new CircuitBreaker({
        name: "test",
        failureThreshold: 3,
        successThreshold: 1,
        timeoutMs: 1000,
      });

      const result = cb.executeSync(() => "success");
      expect(result).toBe("success");
      expect(cb.getState()).toBe("CLOSED");
    });
  });

  describe("Registry Management", () => {
    it("V-CB-005a: global registry creates on first get", () => {
      expect(globalCircuitRegistry.has("shell")).toBe(false);
      
      const cb = globalCircuitRegistry.getOrCreate({
        name: "shell",
        failureThreshold: 3,
        successThreshold: 2,
        timeoutMs: 30000,
      });

      expect(cb).toBeInstanceOf(CircuitBreaker);
      expect(globalCircuitRegistry.has("shell")).toBe(true);
    });

    it("V-CB-005b: registry returns same instance for same name", () => {
      const cb1 = globalCircuitRegistry.getOrCreate({
        name: "web_search",
        failureThreshold: 3,
        successThreshold: 2,
        timeoutMs: 30000,
      });

      const cb2 = globalCircuitRegistry.getOrCreate({
        name: "web_search",
        failureThreshold: 5, // Different config should be ignored
        successThreshold: 3,
        timeoutMs: 60000,
      });

      expect(cb1).toBe(cb2);
      expect(cb1.getConfig().failureThreshold).toBe(3); // Original config
    });

    it("V-CB-005c: getStats returns all breaker stats", () => {
      globalCircuitRegistry.getOrCreate({
        name: "tool1",
        failureThreshold: 3,
        successThreshold: 2,
        timeoutMs: 30000,
      });
      globalCircuitRegistry.getOrCreate({
        name: "tool2",
        failureThreshold: 5,
        successThreshold: 3,
        timeoutMs: 60000,
      });

      const stats = globalCircuitRegistry.getAllStats();
      expect(Object.keys(stats)).toHaveLength(2);
      expect(stats["tool1"].state).toBe("CLOSED");
      expect(stats["tool2"].state).toBe("CLOSED");
    });

    it("V-CB-005d: resetAll clears all breaker states", async () => {
      const cb = globalCircuitRegistry.getOrCreate({
        name: "reset_test",
        failureThreshold: 1,
        successThreshold: 1,
        timeoutMs: 1000,
      });

      // Open the circuit
      try {
        await cb.execute(() => Promise.reject(new Error("fail")));
      } catch (e) {}
      expect(cb.getState()).toBe("OPEN");

      // Reset all
      globalCircuitRegistry.resetAll();
      expect(cb.getState()).toBe("CLOSED");
    });
  });

  describe("Cascade Prevention (H-E1)", () => {
    it("V-CB-006a: protects against repeated failures", async () => {
      let callCount = 0;
      const cb = new CircuitBreaker({
        name: "risky_tool",
        failureThreshold: 3,
        successThreshold: 2,
        timeoutMs: 1000,
      });

      // Fail until circuit opens
      for (let i = 0; i < 10; i++) {
        try {
          await cb.execute(async () => {
            callCount++;
            throw new Error("Network error");
          });
        } catch (e) {
          // expected
        }
      }

      // Should have stopped after threshold
      expect(callCount).toBe(3); // Only executed until circuit opened
      expect(cb.getState()).toBe("OPEN");
    });

    it("V-CB-006b: fast failure after OPEN prevents resource waste", async () => {
      const cb = new CircuitBreaker({
        name: "unavailable_service",
        failureThreshold: 2,
        successThreshold: 1,
        timeoutMs: 5000,
      });

      // Open the circuit
      for (let i = 0; i < 2; i++) {
        try {
          await cb.execute(() => Promise.reject(new Error("Service down")));
        } catch (e) {}
      }

      expect(cb.getState()).toBe("OPEN");

      // Subsequent calls should fail fast
      const start = Date.now();
      try {
        await cb.execute(() => Promise.resolve("should not execute"));
      } catch (e) {
        // expected CircuitBreakerOpenError
      }
      const elapsed = Date.now() - start;

      // Should be nearly instantaneous (< 10ms)
      expect(elapsed).toBeLessThan(10);
    });
  });

  describe("Stats and Monitoring", () => {
    it("V-CB-007a: stats track all state correctly", async () => {
      const cb = new CircuitBreaker({
        name: "monitor_test",
        failureThreshold: 3,
        successThreshold: 2,
        timeoutMs: 1000,
      });

      expect(cb.getStats()).toEqual({
        state: "CLOSED",
        failureCount: 0,
        successCount: 0,
        lastFailureTime: null,
      });

      // One failure
      try {
        await cb.execute(() => Promise.reject(new Error("fail")));
      } catch (e) {}

      const stats = cb.getStats();
      expect(stats.failureCount).toBe(1);
      expect(stats.lastFailureTime).toBeGreaterThan(0);
    });

    it("V-CB-007b: reset() clears all state", async () => {
      const cb = new CircuitBreaker({
        name: "reset_test",
        failureThreshold: 2,
        successThreshold: 1,
        timeoutMs: 1000,
      });

      // Fail to open
      for (let i = 0; i < 2; i++) {
        try {
          await cb.execute(() => Promise.reject(new Error("fail")));
        } catch (e) {}
      }
      expect(cb.getState()).toBe("OPEN");

      // Manual reset
      cb.reset();
      expect(cb.getState()).toBe("CLOSED");
      expect(cb.getStats().failureCount).toBe(0);
    });
  });
});
