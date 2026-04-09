/**
 * Circuit Breaker — Session 33
 * Prevents cascade failures in tool execution
 * Based on Michael Nygard's "Release It!" pattern (2007)
 */
export type CircuitState = "CLOSED" | "OPEN" | "HALF_OPEN";

export interface CircuitBreakerConfig {
  name: string;
  failureThreshold: number;
  successThreshold: number;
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
  private failureCount = 0;
  private successCount = 0;
  private lastFailureTime = 0;
  private config: CircuitBreakerConfig;

  constructor(config: CircuitBreakerConfig) {
    this.config = {
      name: config.name,
      failureThreshold: config.failureThreshold ?? 5,
      successThreshold: config.successThreshold ?? 2,
      timeoutMs: config.timeoutMs ?? 30000,
    };
  }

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

  getState(): CircuitState {
    return this.state;
  }

  getStats(): CircuitStats {
    return {
      state: this.state,
      failureCount: this.failureCount,
      successCount: this.successCount,
      lastFailureTime: this.lastFailureTime || null,
    };
  }

  reset(): void {
    this.state = "CLOSED";
    this.failureCount = 0;
    this.successCount = 0;
    this.lastFailureTime = 0;
  }

  getConfig(): Readonly<CircuitBreakerConfig> {
    return { ...this.config };
  }
}

export class CircuitBreakerRegistry {
  private breakers: Map<string, CircuitBreaker> = new Map();

  getOrCreate(config: CircuitBreakerConfig): CircuitBreaker {
    if (!this.breakers.has(config.name)) {
      this.breakers.set(config.name, new CircuitBreaker(config));
    }
    return this.breakers.get(config.name)!;
  }

  get(name: string): CircuitBreaker {
    const breaker = this.breakers.get(name);
    if (!breaker) {
      throw new Error(`Circuit breaker '${name}' not found`);
    }
    return breaker;
  }

  has(name: string): boolean {
    return this.breakers.has(name);
  }

  getNames(): string[] {
    return Array.from(this.breakers.keys());
  }

  getAllStats(): Record<string, CircuitStats> {
    const stats: Record<string, CircuitStats> = {};
    for (const [name, breaker] of this.breakers) {
      stats[name] = breaker.getStats();
    }
    return stats;
  }

  resetAll(): void {
    for (const breaker of this.breakers.values()) {
      breaker.reset();
    }
  }

  clear(): void {
    this.breakers.clear();
  }
}

export const globalCircuitRegistry = new CircuitBreakerRegistry();
