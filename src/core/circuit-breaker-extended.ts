/**
 * Extended Circuit Breaker Interface for H-E2
 * 
 * Provides access methods needed for Inter-Agent Error Signaling
 * These could be added to the main CircuitBreaker class
 */

export interface ExtendedCircuitBreaker {
  config: { name: string; failureThreshold: number };
}
