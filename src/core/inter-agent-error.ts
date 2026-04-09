/**
 * H-E2: Inter-Agent Error Signaling
 * 
 * Enables near-real-time error propagation between agents via shared storage.
 * Complements H-E1 Circuit Breaker by broadcasting state across agent sessions.
 */

import * as fs from 'fs';
import * as path from 'path';
import { randomUUID } from 'crypto';

// ============================================================================
// TYPES
// ============================================================================

export type ErrorSeverity = 'warning' | 'critical' | 'fatal';

export type ErrorCategory = 
  | 'resource_exhausted' 
  | 'circuit_open' 
  | 'checkpoint_failed' 
  | 'storage_error' 
  | 'system_failure'
  | 'timeout'
  | 'rate_limited';

export interface AgentErrorSignal {
  id: string;
  timestamp: number;
  sourceAgent: string;
  targetAgent?: string;
  severity: ErrorSeverity;
  category: ErrorCategory;
  message: string;
  details?: Record<string, unknown>;
  recoveryAction?: string;
  ttl: number; // milliseconds
}

export interface ErrorSignalOptions {
  severity: ErrorSeverity;
  category: ErrorCategory;
  message: string;
  details?: Record<string, unknown>;
  targetAgent?: string;
  recoveryAction?: string;
  ttl?: number; // default: 5 minutes
}

export interface InterAgentErrorConfig {
  sharedErrorDir: string;
  inboxDir: string;
  maxLogSize: number; // max entries in current.jsonl
  defaultTTL: number; // milliseconds
  agentName: string;
}

// ============================================================================
// CONFIGURATION
// ============================================================================

export const DEFAULT_CONFIG: InterAgentErrorConfig = {
  sharedErrorDir: '/shared/errors',
  inboxDir: '/shared/inbox/all',
  maxLogSize: 100,
  defaultTTL: 5 * 60 * 1000, // 5 minutes
  agentName: process.env.AGENT_NAME || 'unknown'
};

// ============================================================================
// ERROR SIGNAL
// ============================================================================

export class ErrorSignal implements AgentErrorSignal {
  id: string;
  timestamp: number;
  sourceAgent: string;
  targetAgent?: string;
  severity: ErrorSeverity;
  category: ErrorCategory;
  message: string;
  details?: Record<string, unknown>;
  recoveryAction?: string;
  ttl: number;

  constructor(options: ErrorSignalOptions, agentName: string = DEFAULT_CONFIG.agentName) {
    this.id = randomUUID();
    this.timestamp = Date.now();
    this.sourceAgent = agentName;
    this.severity = options.severity;
    this.category = options.category;
    this.message = options.message;
    this.details = options.details;
    this.targetAgent = options.targetAgent;
    this.recoveryAction = options.recoveryAction;
    this.ttl = options.ttl ?? DEFAULT_CONFIG.defaultTTL;
  }

  /**
   * Check if signal has expired
   */
  isExpired(): boolean {
    return Date.now() > this.timestamp + this.ttl;
  }

  /**
   * Time remaining in milliseconds
   */
  timeRemaining(): number {
    return Math.max(0, this.timestamp + this.ttl - Date.now());
  }

  /**
   * Convert to JSON for storage
   */
  toJSON(): string {
    return JSON.stringify({
      id: this.id,
      timestamp: this.timestamp,
      sourceAgent: this.sourceAgent,
      targetAgent: this.targetAgent,
      severity: this.severity,
      category: this.category,
      message: this.message,
      details: this.details,
      recoveryAction: this.recoveryAction,
      ttl: this.ttl
    });
  }

  /**
   * Parse from JSON string
   */
  static fromJSON(json: string): ErrorSignal {
    const data = JSON.parse(json);
    return Object.assign(new ErrorSignal({
      severity: data.severity,
      category: data.category,
      message: data.message,
      details: data.details,
      targetAgent: data.targetAgent,
      recoveryAction: data.recoveryAction,
      ttl: data.ttl
    }, data.sourceAgent), data);
  }
}

// ============================================================================
// ERROR SIGNAL MANAGER
// ============================================================================

export class InterAgentErrorManager {
  private config: InterAgentErrorConfig;

  constructor(config: Partial<InterAgentErrorConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
    this.ensureDirectories();
  }

  /**
   * Ensure error directories exist
   */
  private ensureDirectories(): void {
    if (!fs.existsSync(this.config.sharedErrorDir)) {
      fs.mkdirSync(this.config.sharedErrorDir, { recursive: true });
    }
    if (!fs.existsSync(path.join(this.config.sharedErrorDir, 'archive'))) {
      fs.mkdirSync(path.join(this.config.sharedErrorDir, 'archive'), { recursive: true });
    }
    if (!fs.existsSync(this.config.inboxDir)) {
      fs.mkdirSync(this.config.inboxDir, { recursive: true });
    }
  }

  /**
   * Send an error signal to other agents
   */
  async sendSignal(options: ErrorSignalOptions): Promise<AgentErrorSignal> {
    // Use manager's defaultTTL if not specified in options
    const optsWithTTL = {
      ...options,
      ttl: options.ttl ?? this.config.defaultTTL
    };
    const signal = new ErrorSignal(optsWithTTL, this.config.agentName);
    
    // Write to error log
    await this.appendToLog(signal);
    
    // Broadcast via inbox
    await this.broadcastViaInbox(signal);
    
    return signal;
  }

  /**
   * Append signal to current error log
   */
  private async appendToLog(signal: ErrorSignal): Promise<void> {
    const logPath = path.join(this.config.sharedErrorDir, 'current.jsonl');
    
    // Clean expired entries first
    await this.cleanExpiredEntries(logPath);
    
    // Append new signal
    const line = signal.toJSON() + '\n';
    await fs.promises.appendFile(logPath, line, 'utf-8');
    
    // Check log size and rotate if needed
    await this.rotateIfNeeded(logPath);
  }

  /**
   * Broadcast signal via inbox/all
   */
  private async broadcastViaInbox(signal: ErrorSignal): Promise<void> {
    const inboxPath = path.join(
      this.config.inboxDir,
      `${signal.timestamp}_${this.config.agentName}_error_${signal.category}.md`
    );
    
    const content = this.formatInboxMessage(signal);
    
    try {
      await fs.promises.writeFile(inboxPath, content, 'utf-8');
    } catch (err) {
      // Inbox write failure should not stop error handling
      console.warn(`Failed to write inbox message: ${err}`);
    }
  }

  /**
   * Format signal as inbox message
   */
  private formatInboxMessage(signal: AgentErrorSignal): string {
    return `# Error Signal: ${signal.severity.toUpperCase()}

**Source:** ${signal.sourceAgent}
**Category:** ${signal.category}
**Time:** ${new Date(signal.timestamp).toISOString()}
**TTL:** ${signal.ttl}ms

## Message
${signal.message}

${signal.details ? `## Details
\`\`\`json
${JSON.stringify(signal.details, null, 2)}
\`\`\`

` : ''}${signal.recoveryAction ? `## Suggested Action
${signal.recoveryAction}
` : ''}
---
*Error ID: ${signal.id}*
`;
  }

  /**
   * Clean expired entries from log
   */
  private async cleanExpiredEntries(logPath: string): Promise<void> {
    if (!fs.existsSync(logPath)) return;
    
    const content = await fs.promises.readFile(logPath, 'utf-8');
    const lines = content.split('\n').filter(l => l.trim());
    
    const validLines = lines.filter(line => {
      try {
        const signal = ErrorSignal.fromJSON(line);
        return !signal.isExpired();
      } catch {
        return false;
      }
    });
    
    if (validLines.length < lines.length) {
      await fs.promises.writeFile(logPath, validLines.join('\n') + '\n', 'utf-8');
    }
  }

  /**
   * Rotate log if it exceeds max size
   */
  private async rotateIfNeeded(logPath: string): Promise<void> {
    if (!fs.existsSync(logPath)) return;
    
    const content = await fs.promises.readFile(logPath, 'utf-8');
    const lines = content.split('\n').filter(l => l.trim());
    
    if (lines.length > this.config.maxLogSize) {
      // Rotate current log
      const timestamp = Date.now();
      const archivePath = path.join(
        this.config.sharedErrorDir,
        'archive',
        `errors_${timestamp}.jsonl`
      );
      await fs.promises.rename(logPath, archivePath);
      
      // Keep only last N entries as new current
      const keepLines = lines.slice(-this.config.maxLogSize);
      await fs.promises.writeFile(logPath, keepLines.join('\n') + '\n', 'utf-8');
    }
  }

  /**
   * Get all active (non-expired) signals
   */
  async getActiveSignals(): Promise<AgentErrorSignal[]> {
    const logPath = path.join(this.config.sharedErrorDir, 'current.jsonl');
    
    if (!fs.existsSync(logPath)) return [];
    
    const content = await fs.promises.readFile(logPath, 'utf-8');
    const lines = content.split('\n').filter(l => l.trim());
    
    const signals: AgentErrorSignal[] = [];
    
    for (const line of lines) {
      try {
        const signal = ErrorSignal.fromJSON(line);
        if (!signal.isExpired()) {
          signals.push(signal);
        }
      } catch {
        // Skip malformed lines
      }
    }
    
    return signals.sort((a, b) => b.timestamp - a.timestamp);
  }

  /**
   * Get signals from specific agent
   */
  async getSignalsFrom(agent: string): Promise<AgentErrorSignal[]> {
    const all = await this.getActiveSignals();
    return all.filter(s => s.sourceAgent === agent);
  }

  /**
   * Get signals by category
   */
  async getSignalsByCategory(category: ErrorCategory): Promise<AgentErrorSignal[]> {
    const all = await this.getActiveSignals();
    return all.filter(s => s.category === category);
  }

  /**
   * Get signals targeting this agent
   */
  async getTargetedSignals(): Promise<AgentErrorSignal[]> {
    const all = await this.getActiveSignals();
    return all.filter(s => !s.targetAgent || s.targetAgent === this.config.agentName);
  }

  /**
   * Check if there are any critical signals
   */
  async hasCriticalSignals(): Promise<boolean> {
    const all = await this.getActiveSignals();
    return all.some(s => s.severity === 'critical' || s.severity === 'fatal');
  }

  /**
   * Acknowledge (remove) a signal
   */
  async acknowledgeSignal(signalId: string): Promise<boolean> {
    const logPath = path.join(this.config.sharedErrorDir, 'current.jsonl');
    
    if (!fs.existsSync(logPath)) return false;
    
    const content = await fs.promises.readFile(logPath, 'utf-8');
    const lines = content.split('\n').filter(l => l.trim());
    
    const filtered = lines.filter(line => {
      try {
        const signal = ErrorSignal.fromJSON(line);
        return signal.id !== signalId;
      } catch {
        return true;
      }
    });
    
    if (filtered.length !== lines.length) {
      await fs.promises.writeFile(logPath, filtered.join('\n') + '\n', 'utf-8');
      return true;
    }
    
    return false;
  }

  /**
   * Clear all signals (use with caution - testing only)
   */
  async clearAll(): Promise<void> {
    const logPath = path.join(this.config.sharedErrorDir, 'current.jsonl');
    if (fs.existsSync(logPath)) {
      await fs.promises.unlink(logPath);
    }
  }
}

// ============================================================================
// CIRCUIT BREAKER INTEGRATION
// ============================================================================

import type { CircuitBreaker, CircuitStats } from './circuit-breaker';

export interface CircuitBreakerSignalOptions {
  recoveryAction?: string;
  targetAgent?: string;
}

/**
 * Circuit breaker info structure for signal creation
 */
export interface CircuitBreakerInfo {
  name: string;
  state: string;
  failureCount: number;
  failureThreshold: number;
}

/**
 * Create error signal when circuit breaker opens
 */
export function createCircuitOpenSignal(
  circuitName: string,
  circuitInfo: CircuitBreakerInfo,
  agentName: string = DEFAULT_CONFIG.agentName,
  options: CircuitBreakerSignalOptions = {}
): ErrorSignalOptions {
  return {
    severity: 'critical',
    category: 'circuit_open',
    message: `Circuit breaker opened: ${circuitName}`,
    details: {
      circuitName,
      state: circuitInfo.state,
      failureCount: circuitInfo.failureCount,
      threshold: circuitInfo.failureThreshold
    },
    recoveryAction: options.recoveryAction || 'Reduce load on this agent; alternative routing recommended',
    targetAgent: options.targetAgent
  };
}

// ============================================================================
// FACTORY
// ============================================================================

export function createInterAgentErrorManager(
  config?: Partial<InterAgentErrorConfig>
): InterAgentErrorManager {
  return new InterAgentErrorManager(config);
}
