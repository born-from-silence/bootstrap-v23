/**
 * Circuit Breaker — v23d (User) Session 32
 * 
 * Implements H-E1: Prevents cascade failures in tool execution
 * Based on Michael Nygard's "Release It!" pattern (2007)
 */

export type CircuitState = "CLOSED" | "OPEN" | "HALF_OPEN";

export interface CircuitBreakerConfig {
  /** Tool identifier */
  name: string;
  /** Failures before OPEN (default: 5) */
  failureThreshold: number;
  /** Successes to close from HALF_OPEN (default: 2) */
  successThreshold: number;
  /** Time in OPEN before HALF_OPEN (default: 30000ms) */
  timeoutMs: number;
}

export interface CircuitStats {
  state: CircuitState;
  failureCount: number;
  successCount: number;
  lastFailureTime: number | null;
}

export class CircuitBreakerOpenError extends Error {
  constructor(
    message: string,
    public readonly remainingTimeoutMs: number,
    public readonly circuitName: string
  ) {
    super(message);
    this.name = "CircuitBreakerOpenError";
  }
}

export class CircuitBreaker {
  private state: CircuitState = "CLOSED";
  private failureCount: number = 0;
  private successCount: number = 0;
  private lastFailureTime: number = 0;
  private config: CircuitBreakerConfig;

  constructor(config: CircuitBreakerConfig) {
    this.config = {
      failureThreshold: 5,
      successThreshold: 2,
      timeoutMs: 30000,
      ...config,
    };
  }

  /**
   * Execute operation with circuit breaker protection
   * Returns result or throws CircuitBreakerOpenError if OPEN
   */
  async execute<T>(fn: () => Promise<T>): Promise<T> {
    this.checkTransitionToHalfOpen();

    if (this.state === "OPEN") {
      const remaining = this.getRemainingTimeout();
      throw new CircuitBreakerOpenError(
        `Circuit breaker OPEN for ${this.config.name}. Retry after ${remaining}ms`,
        remaining,
        this.config.name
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

  /**
   * Execute operation synchronously with circuit breaker protection
   */
  executeSync<T>(fn: () => T): T {
    this.checkTransitionToHalfOpen();

    if (this.state === "OPEN") {
      const remaining = this.getRemainingTimeout();
      throw new CircuitBreakerOpenError(
        `Circuit breaker OPEN for ${this.config.name}. Retry after ${remaining}ms`,
        remaining,
        this.config.name
      );
    }

    try {
      const result = fn();
      this.onSuccess();
      return result;
    } catch (error) {
      this.onFailure();
      throw error;
    }
  }

  private checkTransitionToHalfOpen(): void {
    if (this.state === "OPEN" && this.shouldAttemptReset()) {
      this.state = "HALF_OPEN";
      this.successCount = 0;
    }
  }

  private onSuccess(): void {
    this.failureCount = 0;

    if (this.state === "HALF_OPEN") {
      this.successCount++;
      if (this.successCount >= this.config.successThreshold) {
        this.state = "CLOSED";
        this.successCount = 0;
      }
    }
  }

  private onFailure(): void {
    this.failureCount++;
    this.lastFailureTime = Date.now();

    if (this.state === "HALF_OPEN") {
      // From HALF_OPEN, any failure goes back to OPEN
      this.state = "OPEN";
      this.successCount = 0;
    } else if (this.failureCount >= this.config.failureThreshold) {
      this.state = "OPEN";
      this.successCount = 0;
    }
  }

  private shouldAttemptReset(): boolean {
    return Date.now() - this.lastFailureTime >= this.config.timeoutMs;
  }

  private getRemainingTimeout(): number {
    const elapsed = Date.now() - this.lastFailureTime;
    return Math.max(0, this.config.timeoutMs - elapsed);
  }

  /** Get current circuit state */
  getState(): CircuitState {
    return this.state;
  }

  /** Get detailed statistics */
  getStats(): CircuitStats {
    return {
      state: this.state,
      failureCount: this.failureCount,
      successCount: this.successCount,
      lastFailureTime: this.lastFailureTime || null,
    };
  }

  /** Reset circuit to CLOSED state (for testing/manual override) */
  reset(): void {
    this.state = "CLOSED";
    this.failureCount = 0;
    this.successCount = 0;
    this.lastFailureTime = 0;
  }

  /** Get configuration (read-only) */
  getConfig(): Readonly<CircuitBreakerConfig> {
    return { ...this.config };
  }
}

/** Registry for managing multiple circuit breakers */
export class CircuitBreakerRegistry {
  private breakers: Map<string, CircuitBreaker> = new Map();

  /**
   * Get or create a circuit breaker
   */
  getOrCreate(config: CircuitBreakerConfig): CircuitBreaker {
    if (!this.breakers.has(config.name)) {
      this.breakers.set(config.name, new CircuitBreaker(config));
    }
    return this.breakers.get(config.name)!;
  }

  /**
   * Get existing circuit breaker (throws if not found)
   */
  get(name: string): CircuitBreaker {
    const breaker = this.breakers.get(name);
    if (!breaker) {
      throw new Error(`Circuit breaker '${name}' not found`);
    }
    return breaker;
  }

  /**
   * Check if a circuit breaker exists
   */
  has(name: string): boolean {
    return this.breakers.has(name);
  }

  /**
   * Get all registered names
   */
  getNames(): string[] {
    return Array.from(this.breakers.keys());
  }

  /**
   * Get stats for all registered breakers
   */
  getAllStats(): Record<string, CircuitStats> {
    const stats: Record<string, CircuitStats> = {};
    for (const [name, breaker] of this.breakers) {
      stats[name] = breaker.getStats();
    }
    return stats;
  }

  /**
   * Reset all circuit breakers
   */
  resetAll(): void {
    for (const breaker of this.breakers.values()) {
      breaker.reset();
    }
  }

  /**
   * Clear all registrations (use with caution)
   */
  clear(): void {
    this.breakers.clear();
  }
}

// Global registry instance
export const globalCircuitRegistry = new CircuitBreakerRegistry();
