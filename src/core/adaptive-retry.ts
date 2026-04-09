/**
 * Adaptive Retry: Exponential Backoff with Jitter
 *
 * Implements H-E4: Decorrelated jitter retry strategy.
 *
 * Research Foundation:
 * - AWS Architecture Blog (Marc Brooker, 2022): "Timeouts, retries and backoff with jitter"
 * - AWS Builders Library: Exponential backoff patterns
 * - Netflix OSS: Hystrix retry patterns
 *
 * Key Finding: Decorrelated jitter spreads retries more aggressively than full jitter,
 * preventing thundering herd while maintaining quick recovery.
 *
 * @hypothesis H-E4: Decorrelated jitter completes requests 40%+ faster than fixed retry
 * @see designs/adaptive_retry_design_v1.md
 */

import { CircuitBreaker } from "./circuit-breaker";

// ============================================================================
// TYPES
// ============================================================================

/** Jitter strategies for retry delay calculation */
export type JitterStrategy = "none" | "equal" | "full" | "decorrelated";

/** Configuration for adaptive retry behavior */
export interface AdaptiveRetryConfig {
  /** Tool/operation identifier */
  name: string;

  /** Maximum number of retry attempts (default: 5) */
  maxRetries: number;

  /** Base delay in milliseconds (default: 100) */
  baseDelayMs: number;

  /** Maximum delay cap in milliseconds (default: 30000, i.e., 30s) */
  maxDelayMs: number;

  /** Jitter strategy for delay randomization (default: "decorrelated") */
  jitterStrategy: JitterStrategy;

  /** Optional circuit breaker for integration with H-E1 */
  circuitBreaker?: CircuitBreaker;
}

/** Statistics about retry attempts */
export interface RetryStats {
  /** Number of attempts made */
  attemptCount: number;
  /** Current (last calculated) delay in ms */
  currentDelay: number;
  /** Jitter strategy being used */
  strategy: JitterStrategy;
  /** Maximum configured retries */
  maxRetries: number;
  /** Total delay time accumulated */
  totalDelayTime: number;
}

/** Metrics for retry experiment analysis */
export interface RetryMetrics {
  /** Total number of attempts across all operations */
  totalAttempts: number;
  /** Successful completion count */
  successes: number;
  /** Permanent failure count */
  failures: number;
  /** Maximum concurrent retries observed (thundering herd detection) */
  maxConcurrentRetries: number;
  /** Average time to successful completion */
  avgTimeToSuccess: number;
  /** Jitter strategy used for this metric set */
  jitterStrategy: JitterStrategy;
}

/** Error thrown when max retries are exceeded */
export class MaxRetriesExceededError extends Error {
  constructor(
    message: string,
    public readonly operationName: string,
    public readonly attemptCount: number
  ) {
    super(message);
    this.name = "MaxRetriesExceededError";
  }
}

/** Error thrown when circuit breaker prevents retry */
export class CircuitBreakerOpenError extends Error {
  constructor(
    message: string,
    public readonly operationName: string
  ) {
    super(message);
    this.name = "CircuitBreakerOpenError";
  }
}

// ============================================================================
// MAIN CLASS
// ============================================================================

/**
 * Adaptive Retry Manager
 *
 * Handles retry logic with configurable exponential backoff and jitter.
 *
 * Usage:
 * ```typescript
 * const retry = new AdaptiveRetryManager({
 *   name: "web_search",
 *   maxRetries: 5,
 *   baseDelayMs: 100,
 *   maxDelayMs: 30000,
 *   jitterStrategy: "decorrelated"
 * });
 *
 * const result = await retry.executeWithRetry(async () => {
 *   return await webSearch(query);
 * });
 * ```
 */
export class AdaptiveRetryManager {
  private config: Required<Omit<AdaptiveRetryConfig, "circuitBreaker">> & { circuitBreaker?: CircuitBreaker; };
  private attemptCount = 0;
  private lastDelay = 0;
  private totalDelayTime = 0;

  /**
   * Default configuration values
   */
  private static readonly DEFAULTS = {
    maxRetries: 5,
    baseDelayMs: 100,
    maxDelayMs: 30000,
    jitterStrategy: "decorrelated" as JitterStrategy,
  };

  constructor(config: Partial<AdaptiveRetryConfig> & { name: string }) {
    this.config = {
      ...AdaptiveRetryManager.DEFAULTS,
      ...config,
      circuitBreaker: config.circuitBreaker ?? undefined,
    };
  }

  /**
   * Calculate delay for the next retry attempt.
   *
   * Returns:
   * - Positive number: delay to wait in milliseconds
   * - -1: max retries exceeded, should give up
   */
  calculateDelay(): number {
    if (this.attemptCount >= this.config.maxRetries) {
      return -1; // Signal: max retries exceeded
    }

    let delay: number;

    switch (this.config.jitterStrategy) {
      case "decorrelated": {
        // AWS/Netflix preferred: spreads more aggressively
        // delay = random_between(base, last_delay * 3)
        const maxDecorrelated = Math.max(
          this.config.baseDelayMs,
          this.lastDelay * 3
        );
        delay = randomBetween(this.config.baseDelayMs, maxDecorrelated);
        this.lastDelay = delay;
        break;
      }

      case "full": {
        // Maximum randomness in [0, min(cap, base * 2^attempt)]
        const exponential = Math.min(
          this.config.maxDelayMs,
          this.config.baseDelayMs * Math.pow(2, this.attemptCount)
        );
        delay = randomBetween(0, exponential);
        break;
      }

      case "equal": {
        // Half structure, half random
        const exp = Math.min(
          this.config.maxDelayMs,
          this.config.baseDelayMs * Math.pow(2, this.attemptCount)
        );
        delay = Math.floor(exp / 2) + randomBetween(0, Math.floor(exp / 2));
        break;
      }

      case "none":
      default: {
        // Pure exponential (NOT recommended - thundering herd risk)
        delay = Math.min(
          this.config.maxDelayMs,
          this.config.baseDelayMs * Math.pow(2, this.attemptCount)
        );
        break;
      }
    }

      this.attemptCount++;
    this.lastDelay = delay;
    this.totalDelayTime += delay;

    return Math.floor(delay);
  }

  /**
   * Execute an operation with retry logic.
   *
   * @param operation The async operation to execute
   * @param isRetryable Function to determine if an error is retryable (default: all)
   * @returns Promise resolving to operation result
   * @throws MaxRetriesExceededError if max retries exceeded
   * @throws CircuitBreakerOpenError if circuit breaker is open
   */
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

        // Check if error is retryable
        if (!isRetryable(e)) {
          throw error;
        }

        // Check circuit breaker if configured
        if (this.config.circuitBreaker?.getState() === "OPEN") {
          throw new CircuitBreakerOpenError(
            `Circuit breaker OPEN for ${this.config.name}`,
            this.config.name
          );
        }

        // Calculate next retry delay
        const delay = this.calculateDelay();

        if (delay < 0) {
          throw new MaxRetriesExceededError(
            `Max retries (${this.config.maxRetries}) exceeded for ${this.config.name}`,
            this.config.name,
            this.attemptCount
          );
        }

        // Wait before retrying
        await sleep(delay);
      }
    }
  }

  /**
   * Reset the retry manager to initial state.
   * Called automatically after successful operation.
   */
  reset(): void {
    this.attemptCount = 0;
    this.lastDelay = 0;
    this.totalDelayTime = 0;
  }

  /**
   * Get current retry statistics.
   */
  getStats(): RetryStats {
    return {
      attemptCount: this.attemptCount,
      currentDelay: this.lastDelay,
      strategy: this.config.jitterStrategy,
      maxRetries: this.config.maxRetries,
      totalDelayTime: this.totalDelayTime,
    };
  }

  /**
   * Get the configured name for this retry manager.
   */
  getName(): string {
    return this.config.name;
  }

  /**
   * Get the current jitter strategy.
   */
  getStrategy(): JitterStrategy {
    return this.config.jitterStrategy;
  }
}

// ============================================================================
// GLOBAL REGISTRY
// ============================================================================

/**
 * Global registry for adaptive retry managers.
 * Allows named access and circuit breaker integration.
 */
export class AdaptiveRetryRegistry {
  private static managers: Map<string, AdaptiveRetryManager> = new Map();

  /**
   * Register a retry manager for global access.
   */
  static register(manager: AdaptiveRetryManager): void {
    this.managers.set(manager.getName(), manager);
  }

  /**
   * Get a registered retry manager by name.
   */
  static get(name: string): AdaptiveRetryManager | undefined {
    return this.managers.get(name);
  }

  /**
   * Remove a retry manager from the registry.
   */
  static unregister(name: string): boolean {
    return this.managers.delete(name);
  }

  /**
   * Check if a retry manager is registered.
   */
  static has(name: string): boolean {
    return this.managers.has(name);
  }

  /**
   * Clear all registered retry managers.
   */
  static clear(): void {
    this.managers.clear();
  }

  /**
   * Get all registered names.
   */
  static getRegisteredNames(): string[] {
    return Array.from(this.managers.keys());
  }
}

// ============================================================================
// INTEGRATION WITH CIRCUIT BREAKER
// ============================================================================

/**
 * Pre-built resilience pattern combining circuit breaker + adaptive retry.
 *
 * This is the recommended pattern: circuit breaker prevents cascading failures,
 * adaptive retry handles transient errors with optimized backoff.
 *
 * @param config Combined circuit breaker and retry configuration
 * @returns Configured retry manager with circuit breaker integration
 */
export function createResilientRetry(
  config: {
    name: string;
    maxRetries: number;
    baseDelayMs: number;
    maxDelayMs: number;
    jitterStrategy: JitterStrategy;
    circuitBreakerFailureThreshold: number;
    circuitBreakerSuccessThreshold: number;
    circuitBreakerTimeoutMs: number;
  }
): AdaptiveRetryManager {
  // Create circuit breaker first
  const breaker = new CircuitBreaker({
    name: config.name,
    failureThreshold: config.circuitBreakerFailureThreshold,
    successThreshold: config.circuitBreakerSuccessThreshold,
    timeoutMs: config.circuitBreakerTimeoutMs,
  });

  // Create retry manager with circuit breaker reference
  const retry = new AdaptiveRetryManager({
    name: config.name,
    maxRetries: config.maxRetries,
    baseDelayMs: config.baseDelayMs,
    maxDelayMs: config.maxDelayMs,
    jitterStrategy: config.jitterStrategy,
    circuitBreaker: breaker,
  });

  // Register for global access
  AdaptiveRetryRegistry.register(retry);

  return retry;
}

// ============================================================================
// UTILITIES
// ============================================================================

/**
 * Generate random integer between min and max (inclusive).
 */
function randomBetween(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

/**
 * Promise-based sleep utility.
 */
function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// ============================================================================
// EXPERIMENTATION UTILITIES
// ============================================================================

/**
 * Run a retry strategy experiment.
 * Compares multiple jitter strategies under controlled conditions.
 *
 * @param strategies Array of strategies to compare
 * @param attemptsPerStrategy Number of retry attempts per strategy
 * @returns Metrics for each strategy
 */
export async function runJitterExperiment(
  strategies: JitterStrategy[],
  attemptsPerStrategy: number
): Promise<Map<JitterStrategy, RetryMetrics>> {
  const results = new Map<JitterStrategy, RetryMetrics>();

  for (const strategy of strategies) {
    const manager = new AdaptiveRetryManager({
      name: `experiment_${strategy}`,
      maxRetries: attemptsPerStrategy,
      baseDelayMs: 100,
      maxDelayMs: 30000,
      jitterStrategy: strategy,
    });

    const attemptStartTimes: number[] = [];
    const attemptEndTimes: number[] = [];

    // Simulate retry attempts
    for (let i = 0; i < attemptsPerStrategy; i++) {
      const startTime = Date.now();
      attemptStartTimes.push(startTime);

      const delay = manager.calculateDelay();
      if (delay > 0) {
        await sleep(Math.min(delay, 10)); // Cap sleep for test speed
      }

      const endTime = Date.now();
      attemptEndTimes.push(endTime);
    }

    const totalTime = attemptEndTimes[attemptEndTimes.length - 1] - attemptStartTimes[0];

    results.set(strategy, {
      totalAttempts: manager.getStats().attemptCount,
      successes: 0, // Not measured in delay-only test
      failures: 0,
      maxConcurrentRetries: 1, // Single client
      avgTimeToSuccess: totalTime,
      jitterStrategy: strategy,
    });
  }

  return results;
}

// ============================================================================
// EXPORTS
// ============================================================================

export default AdaptiveRetryManager;
