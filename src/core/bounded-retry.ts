/**
 * H-E6: Bounded Retry with Fallback
 *
 * Implements retry policies with graceful degradation:
 * - Bounded retry (max N attempts)
 * - Configurable backoff strategies
 * - Fallback chain execution
 * - Integration with H-E1 Circuit Breaker
 * - Integration with H-E2 Error Signaling
 *
 * @hypothesis H-E6: Bounded retry with fallback achieves higher
 * success rates than infinite retry or fail-fast alone.
 */

import { CircuitBreaker } from "./circuit-breaker";
import { InterAgentErrorManager, type ErrorSignalOptions } from "./inter-agent-error";

// ============================================================================
// TYPES
// ============================================================================

export type BackoffStrategy = "exponential" | "linear" | "fixed" | "decorrelated";

export interface BoundedRetryConfig {
  /** Maximum retry attempts before fallback (default: 3) */
  maxRetries: number;
  /** Initial delay in ms (default: 1000) */
  baseDelayMs: number;
  /** Maximum delay ceiling in ms (default: 30000) */
  maxDelayMs: number;
  /** Backoff calculation strategy (default: exponential) */
  strategy: BackoffStrategy;
  /** Add jitter to prevent thundering herd (default: true) */
  jitter: boolean;
  /** Optional circuit breaker for integration with H-E1 */
  circuitBreaker?: CircuitBreaker;
  /** Default agent name for error signaling */
  agentName?: string;
}

export interface FallbackChain<T> {
  /** Ordered array of fallback functions */
  fallbackChain: Array<() => Promise<T>>;
  /** Default value if all fail */
  defaultValue?: T;
}

export interface RetryState {
  attempt: number;
  lastDelay: number;
  startTime: number;
  errors: Error[];
}

export interface RetryResult<T> {
  success: boolean;
  result?: T;
  attempts: number;
  totalTimeMs: number;
  fallbackUsed: boolean;
  errors: Error[];
}

// ============================================================================
// CONFIGURATION
// ============================================================================

export const DEFAULT_RETRY_CONFIG: BoundedRetryConfig = {
  maxRetries: 3,
  baseDelayMs: 1000,
  maxDelayMs: 30000,
  strategy: "exponential",
  jitter: true,
  agentName: process.env.AGENT_NAME || "unknown",
};

// ============================================================================
// ERRORS
// ============================================================================

export class RetryExhaustedError extends Error {
  constructor(
    message: string,
    public readonly attempts: number,
    public readonly errors: Error[]
  ) {
    super(message);
    this.name = "RetryExhaustedError";
  }
}

export class FallbackExhaustedError extends Error {
  constructor(
    message: string,
    public readonly primaryErrors: Error[],
    public readonly fallbackErrors: Error[]
  ) {
    super(message);
    this.name = "FallbackExhaustedError";
  }
}

// ============================================================================
// BACKOFF CALCULATION
// ============================================================================

/**
 * Calculate delay using specified strategy
 */
export function calculateDelay(
  config: BoundedRetryConfig,
  attempt: number,
  lastDelay: number
): number {
  let delay: number;

  switch (config.strategy) {
    case "fixed":
      delay = config.baseDelayMs;
      break;

    case "linear":
      delay = config.baseDelayMs * (attempt + 1);
      break;

    case "exponential":
      delay = config.baseDelayMs * Math.pow(2, attempt);
      break;

    case "decorrelated":
      // AWS-recommended: random between base and lastDelay * 3
      const maxDecorrelated = Math.max(config.baseDelayMs, lastDelay * 3);
      delay = randomBetween(config.baseDelayMs, maxDecorrelated);
      break;

    default:
      delay = config.baseDelayMs * Math.pow(2, attempt);
  }

  // Apply ceiling
  delay = Math.min(delay, config.maxDelayMs);

  // Apply jitter
  if (config.jitter) {
    delay = applyJitter(delay);
  }

  return Math.floor(delay);
}

/**
 * Apply full jitter: random between 0 and delay
 */
function applyJitter(delay: number): number {
  return Math.random() * delay;
}

/**
 * Get random number between min and max
 */
function randomBetween(min: number, max: number): number {
  return Math.random() * (max - min) + min;
}

// ============================================================================
// CORE RETRY EXECUTOR
// ============================================================================

export class BoundedRetryExecutor {
  private config: BoundedRetryConfig;
  private errorManager: InterAgentErrorManager;

  constructor(
    config: Partial<BoundedRetryConfig> = {},
    errorManager?: InterAgentErrorManager
  ) {
    this.config = { ...DEFAULT_RETRY_CONFIG, ...config };
    this.errorManager = errorManager ?? new InterAgentErrorManager();
  }

  /**
   * Execute with bounded retry and optional fallback
   */
  async execute<T>(
    primary: () => Promise<T>,
    fallbackChain?: FallbackChain<T>
  ): Promise<T> {
    const startTime = Date.now();
    const state: RetryState = {
      attempt: 0,
      lastDelay: this.config.baseDelayMs,
      startTime,
      errors: [],
    };

    // Check circuit breaker first (H-E1 integration)
    const circuitBreaker = this.config.circuitBreaker;
    if (circuitBreaker) {
      try {
        // Try to execute through CB - if OPEN, it will throw
        return await circuitBreaker.execute(primary);
      } catch (err) {
        // CB is OPEN or failed - skip to fallback
        return this.executeFallback(state, fallbackChain);
      }
    }

    // Retry loop
    for (let i = 0; i <= this.config.maxRetries; i++) {
      state.attempt = i;

      try {
        return await primary();
      } catch (error) {
        const err = error instanceof Error ? error : new Error(String(error));
        state.errors.push(err);

        // Signal attempt failure via H-E2 (non-blocking)
        await this.signalAttemptFailure(i, err);

        // Calculate and wait before next retry
        if (i < this.config.maxRetries) {
          const delay = calculateDelay(this.config, i, state.lastDelay);
          state.lastDelay = delay;
          await this.sleep(delay);
        }
      }
    }

    // All retries exhausted - execute fallback
    return this.executeFallback(state, fallbackChain);
  }

  /**
   * Execute fallback chain
   */
  private async executeFallback<T>(
    state: RetryState,
    fallbackChain?: FallbackChain<T>
  ): Promise<T> {
    const fallbackErrors: Error[] = [];

    // Try each fallback in order
    if (fallbackChain?.fallbackChain) {
      for (const fallback of fallbackChain.fallbackChain) {
        try {
          const result = await fallback();

          // Signal successful fallback
          await this.signalFallbackSuccess(state);

          return result;
        } catch (error) {
          const err = error instanceof Error ? error : new Error(String(error));
          fallbackErrors.push(err);
        }
      }
    }

    // Try default value
    if (fallbackChain?.defaultValue !== undefined) {
      await this.signalFallbackSuccess(state, true);
      return fallbackChain.defaultValue;
    }

    // Complete failure - signal critical error (H-E2 integration)
    await this.signalExhaustion(state, fallbackErrors);

    throw new FallbackExhaustedError(
      `All retries (${state.errors.length}) and fallbacks exhausted`,
      state.errors,
      fallbackErrors
    );
  }

  /**
   * Signal attempt failure (warning level)
   */
  private async signalAttemptFailure(attempt: number, error: Error): Promise<void> {
    try {
      await this.errorManager.sendSignal({
        severity: "warning",
        category: "timeout",
        message: `Retry attempt ${attempt + 1} failed: ${error.message}`,
        details: {
          attempt: attempt + 1,
          maxRetries: this.config.maxRetries,
          error: error.message,
        },
        ttl: 60000, // 1 minute
      });
    } catch {
      // Non-blocking: signal failure should not stop retry
    }
  }

  /**
   * Signal successful fallback
   */
  private async signalFallbackSuccess(
    state: RetryState,
    isDefault: boolean = false
  ): Promise<void> {
    try {
      await this.errorManager.sendSignal({
        severity: "warning",
        category: "resource_exhausted",
        message: isDefault
          ? "Used default value after primary exhausted"
          : "Fallback succeeded after primary exhausted",
        details: {
          attempts: state.errors.length,
          totalTimeMs: Date.now() - state.startTime,
        },
        ttl: 300000, // 5 minutes
      });
    } catch {
      // Non-blocking
    }
  }

  /**
   * Signal complete exhaustion (critical level)
   */
  private async signalExhaustion(
    state: RetryState,
    fallbackErrors: Error[]
  ): Promise<void> {
    try {
      await this.errorManager.sendSignal({
        severity: "critical",
        category: "system_failure",
        message: `Bounded retry exhausted: all ${state.errors.length} retries and fallbacks failed`,
        details: {
          attempts: state.errors.length,
          fallbackAttempts: fallbackErrors.length,
          totalTimeMs: Date.now() - state.startTime,
          primaryErrors: state.errors.map((e) => e.message),
          fallbackErrors: fallbackErrors.map((e) => e.message),
        },
        ttl: 600000, // 10 minutes
      });
    } catch {
      // Non-blocking
    }
  }

  /**
   * Sleep for specified milliseconds
   */
  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}

// ============================================================================
// CONVENIENCE FUNCTION
// ============================================================================

/**
 * Execute with bounded retry and fallback
 * Convenience function for one-off usage
 */
export async function executeWithRetry<T>(
  primary: () => Promise<T>,
  options: {
    retryConfig?: Partial<BoundedRetryConfig>;
    fallbackChain?: FallbackChain<T>;
  } = {}
): Promise<T> {
  const executor = new BoundedRetryExecutor(options.retryConfig);
  return executor.execute(primary, options.fallbackChain);
}
