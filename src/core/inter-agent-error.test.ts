/**
 * V-IAE-001: Inter-Agent Error Signaling Verification Suite
 * 
 * Tests H-E2: Inter-Agent Error Signaling hypothesis
 */

import * as fs from 'fs';
import * as path from 'path';
import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import {
  ErrorSignal,
  InterAgentErrorManager,
  createInterAgentErrorManager,
  createCircuitOpenSignal,
  DEFAULT_CONFIG,
  type ErrorSignalOptions,
  type AgentErrorSignal,
  type CircuitBreakerInfo
} from './inter-agent-error';

// Test directory setup
const TEST_DIR = path.join(__dirname, '../../test/errors');
const TEST_INBOX = path.join(TEST_DIR, 'inbox');

// Mock agent name for tests
const TEST_AGENT = 'v23d-test';
const OTHER_AGENT = 'v23a-test';

describe('V-IAE-001: Inter-Agent Error Signaling', () => {
  let manager: InterAgentErrorManager;

  beforeAll(() => {
    // Clean up test directories
    if (fs.existsSync(TEST_DIR)) {
      fs.rmSync(TEST_DIR, { recursive: true });
    }
  });

  afterAll(() => {
    // Clean up test directories
    if (fs.existsSync(TEST_DIR)) {
      fs.rmSync(TEST_DIR, { recursive: true });
    }
  });

  beforeEach(() => {
    // Clean test directory
    if (fs.existsSync(TEST_DIR)) {
      fs.rmSync(TEST_DIR, { recursive: true });
    }

    // Create manager with test config
    manager = createInterAgentErrorManager({
      sharedErrorDir: TEST_DIR,
      inboxDir: TEST_INBOX,
      maxLogSize: 10,
      defaultTTL: 60 * 1000, // 1 minute for tests
      agentName: TEST_AGENT
    });
  });

  // ============================================================================
  // V-IAE-001a: Signal Creation
  // ============================================================================
  describe('V-IAE-001a: Signal Creation', () => {
    it('should create a valid ErrorSignal object', () => {
      const options: ErrorSignalOptions = {
        severity: 'warning',
        category: 'resource_exhausted',
        message: 'Memory usage at 85%'
      };

      const signal = new ErrorSignal(options, TEST_AGENT);

      expect(signal.id).toBeDefined();
      expect(signal.timestamp).toBeGreaterThan(0);
      expect(signal.sourceAgent).toBe(TEST_AGENT);
      expect(signal.severity).toBe('warning');
      expect(signal.category).toBe('resource_exhausted');
      expect(signal.message).toBe('Memory usage at 85%');
      expect(signal.ttl).toBe(DEFAULT_CONFIG.defaultTTL);
    });

    it('should generate unique IDs for each signal', () => {
      const signal1 = new ErrorSignal({
        severity: 'warning',
        category: 'timeout',
        message: 'Test message 1'
      }, TEST_AGENT);

      const signal2 = new ErrorSignal({
        severity: 'warning',
        category: 'timeout',
        message: 'Test message 2'
      }, TEST_AGENT);

      expect(signal1.id).not.toBe(signal2.id);
    });

    it('should support all severity levels', () => {
      const severities: Array<'warning' | 'critical' | 'fatal'> = ['warning', 'critical', 'fatal'];
      
      for (const severity of severities) {
        const signal = new ErrorSignal({
          severity,
          category: 'timeout',
          message: 'Test'
        }, TEST_AGENT);
        
        expect(signal.severity).toBe(severity);
      }
    });

    it('should support all categories', () => {
      const categories: Array<'resource_exhausted' | 'circuit_open' | 'checkpoint_failed' | 'storage_error' | 'system_failure' | 'timeout' | 'rate_limited'> = [
        'resource_exhausted', 'circuit_open', 'checkpoint_failed', 
        'storage_error', 'system_failure', 'timeout', 'rate_limited'
      ];
      
      for (const category of categories) {
        const signal = new ErrorSignal({
          severity: 'warning',
          category,
          message: 'Test'
        }, TEST_AGENT);
        
        expect(signal.category).toBe(category);
      }
    });

    it('should include optional details', () => {
      const signal = new ErrorSignal({
        severity: 'critical',
        category: 'storage_error',
        message: 'Disk error',
        details: { disk: '/data', code: 'ENOSPC' },
        recoveryAction: 'Free up disk space',
        targetAgent: OTHER_AGENT,
        ttl: 30000
      }, TEST_AGENT);

      expect(signal.details).toEqual({ disk: '/data', code: 'ENOSPC' });
      expect(signal.recoveryAction).toBe('Free up disk space');
      expect(signal.targetAgent).toBe(OTHER_AGENT);
      expect(signal.ttl).toBe(30000);
    });
  });

  // ============================================================================
  // V-IAE-001b: Log Append
  // ============================================================================
  describe('V-IAE-001b: Log Append', () => {
    it('should append signal to error log', async () => {
      await manager.sendSignal({
        severity: 'warning',
        category: 'timeout',
        message: 'Request timed out'
      });

      const logPath = path.join(TEST_DIR, 'current.jsonl');
      expect(fs.existsSync(logPath)).toBe(true);

      const content = fs.readFileSync(logPath, 'utf-8');
      const signal = ErrorSignal.fromJSON(content.trim());
      
      expect(signal.message).toBe('Request timed out');
    });

    it('should append multiple signals', async () => {
      await manager.sendSignal({ category: 'timeout', severity: 'warning', message: 'First' });
      await manager.sendSignal({ category: 'timeout', severity: 'warning', message: 'Second' });
      await manager.sendSignal({ category: 'timeout', severity: 'warning', message: 'Third' });

      const logPath = path.join(TEST_DIR, 'current.jsonl');
      const content = fs.readFileSync(logPath, 'utf-8');
      const lines = content.trim().split('\n');
      
      expect(lines.length).toBe(3);
    });

    it('should create error directory if not exists', async () => {
      // New manager with non-existent directory
      const newPath = path.join(TEST_DIR, 'subdir', 'errors');
      const newManager = createInterAgentErrorManager({
        sharedErrorDir: newPath,
        inboxDir: TEST_INBOX,
        agentName: TEST_AGENT
      });

      await newManager.sendSignal({
        severity: 'warning',
        category: 'timeout',
        message: 'Test'
      });

      expect(fs.existsSync(newPath)).toBe(true);
    });
  });

  // ============================================================================
  // V-IAE-001c: Signal Broadcast
  // ============================================================================
  describe('V-IAE-001c: Signal Broadcast', () => {
    it('should create inbox message when sending signal', async () => {
      const signal = await manager.sendSignal({
        severity: 'critical',
        category: 'circuit_open',
        message: 'Circuit breaker opened'
      });

      const inboxFiles = fs.readdirSync(TEST_INBOX);
      expect(inboxFiles.length).toBeGreaterThan(0);
      
      const inboxContent = fs.readFileSync(
        path.join(TEST_INBOX, inboxFiles[0]), 
        'utf-8'
      );
      
      expect(inboxContent).toContain('Circuit breaker opened');
      expect(inboxContent).toContain(TEST_AGENT);
      expect(inboxContent).toContain(signal.id);
    });

    it('should format inbox message with all fields', async () => {
      await manager.sendSignal({
        severity: 'fatal',
        category: 'system_failure',
        message: 'Critical system error',
        details: { error: 'OutOfMemory', pid: 1234 },
        recoveryAction: 'Restart agent immediately'
      });

      const inboxFiles = fs.readdirSync(TEST_INBOX);
      const inboxContent = fs.readFileSync(
        path.join(TEST_INBOX, inboxFiles[0]), 
        'utf-8'
      );
      
      expect(inboxContent).toContain('FATAL');
      expect(inboxContent).toContain('system_failure');
      expect(inboxContent).toContain('Critical system error');
      expect(inboxContent).toContain('Restart agent immediately');
    });

    it('should include timestamp in filename', async () => {
      const beforeSend = Date.now();
      
      await manager.sendSignal({
        severity: 'warning',
        category: 'timeout',
        message: 'Test'
      });

      const inboxFiles = fs.readdirSync(TEST_INBOX);
      const filename = inboxFiles[0];
      
      // Filename format: {timestamp}_{agent}_error_{category}.md
      expect(filename).toContain('_error_');
      expect(filename).toContain(TEST_AGENT);
      expect(filename).toContain('timeout');
    });
  });

  // ============================================================================
  // V-IAE-001d: Signal Retrieval
  // ============================================================================
  describe('V-IAE-001d: Signal Retrieval', () => {
    it('should retrieve active signals', async () => {
      await manager.sendSignal({ severity: 'warning', category: 'timeout', message: 'First' });
      await manager.sendSignal({ severity: 'warning', category: 'timeout', message: 'Second' });

      const signals = await manager.getActiveSignals();
      
      expect(signals.length).toBe(2);
      expect(signals[0].message).toBe('Second'); // Most recent first
      expect(signals[1].message).toBe('First');
    });

    it('should filter expired signals', async () => {
    // Clear any existing signals from previous test
    await manager.clearAll();

      // Create manager with very short TTL
      const shortTTLManager = createInterAgentErrorManager({
        sharedErrorDir: TEST_DIR,
        inboxDir: TEST_INBOX,
        defaultTTL: 1, // 1ms
        agentName: TEST_AGENT
      });

      await shortTTLManager.sendSignal({
        severity: 'warning',
        category: 'timeout',
        message: 'Expired signal'
      });

      // Wait for expiration
      await new Promise(resolve => setTimeout(resolve, 10));

      const active = await shortTTLManager.getActiveSignals();
      expect(active.length).toBe(0);
    });

    it('should get signals by source agent', async () => {
      // Send from different agents using different managers
      const manager1 = createInterAgentErrorManager({
        sharedErrorDir: TEST_DIR,
        inboxDir: TEST_INBOX,
        agentName: 'agent1'
      });

      const manager2 = createInterAgentErrorManager({
        sharedErrorDir: TEST_DIR,
        inboxDir: TEST_INBOX,
        agentName: 'agent2'
      });

      await manager1.sendSignal({ severity: 'warning', category: 'timeout', message: 'From agent1' });
      await manager2.sendSignal({ severity: 'warning', category: 'timeout', message: 'From agent2' });

      const signals = await manager.getSignalsFrom('agent1');
      expect(signals.length).toBe(1);
      expect(signals[0].sourceAgent).toBe('agent1');
    });

    it('should get signals by category', async () => {
      await manager.sendSignal({ severity: 'warning', category: 'timeout', message: 'Timeout' });
      await manager.sendSignal({ severity: 'critical', category: 'circuit_open', message: 'Circuit' });
      await manager.sendSignal({ severity: 'warning', category: 'timeout', message: 'Another timeout' });

      const timeouts = await manager.getSignalsByCategory('timeout');
      expect(timeouts.length).toBe(2);

      const circuits = await manager.getSignalsByCategory('circuit_open');
      expect(circuits.length).toBe(1);
    });

    it('should check for critical signals', async () => {
      await manager.sendSignal({ severity: 'warning', category: 'timeout', message: 'Warning' });
      
      expect(await manager.hasCriticalSignals()).toBe(false);

      await manager.sendSignal({ severity: 'critical', category: 'circuit_open', message: 'Critical' });
      
      expect(await manager.hasCriticalSignals()).toBe(true);
    });
  });

  // ============================================================================
  // V-IAE-001e: Circuit Breaker Integration
  // ============================================================================
  describe('V-IAE-001e: Circuit Breaker Integration', () => {
    it('should create signal from circuit breaker info', () => {
      const circuitInfo: CircuitBreakerInfo = {
        name: 'test-circuit',
        state: 'OPEN',
        failureCount: 5,
        failureThreshold: 3
      };

      const signalOptions = createCircuitOpenSignal('test-circuit', circuitInfo, TEST_AGENT);

      expect(signalOptions.severity).toBe('critical');
      expect(signalOptions.category).toBe('circuit_open');
      expect(signalOptions.message).toBe('Circuit breaker opened: test-circuit');
      expect(signalOptions.details?.circuitName).toBe('test-circuit');
      expect(signalOptions.details?.state).toBe('OPEN');
      expect(signalOptions.details?.failureCount).toBe(5);
    });

    it('should send circuit open signal with custom options', async () => {
      const circuitInfo: CircuitBreakerInfo = {
        name: 'critical-circuit',
        state: 'OPEN',
        failureCount: 5,
        failureThreshold: 3
      };

      // Create and send signal
      const signalOptions = createCircuitOpenSignal('critical-circuit', circuitInfo, TEST_AGENT, {
        recoveryAction: 'Switch to backup circuit',
        targetAgent: 'v23b'
      });

      const signal = await manager.sendSignal(signalOptions);

      expect(signal.category).toBe('circuit_open');
      expect(signal.recoveryAction).toBe('Switch to backup circuit');
      expect(signal.targetAgent).toBe('v23b');

      // Verify it was logged
      const activeSignals = await manager.getActiveSignals();
      expect(activeSignals.some(s => s.details?.circuitName === 'critical-circuit')).toBe(true);
    });
  });

  // ============================================================================
  // V-IAE-001f: Agent Coordination
  // ============================================================================
  describe('V-IAE-001f: Agent Coordination', () => {
    it('should exchange signals between different managers', async () => {
      // Manager A sends
      const managerA = createInterAgentErrorManager({
        sharedErrorDir: TEST_DIR,
        inboxDir: TEST_INBOX,
        agentName: 'managerA'
      });

      // Manager B receives (same directory = shared state)
      const managerB = createInterAgentErrorManager({
        sharedErrorDir: TEST_DIR,
        inboxDir: TEST_INBOX,
        agentName: 'managerB'
      });

      await managerA.sendSignal({
        severity: 'critical',
        category: 'storage_error',
        message: 'Shared storage failing'
      });

      // Manager B should see the signal
      const signals = await managerB.getActiveSignals();
      expect(signals.length).toBeGreaterThan(0);
      expect(signals[0].sourceAgent).toBe('managerA');
      expect(signals[0].message).toBe('Shared storage failing');
    });

    it('should acknowledge and remove signals', async () => {
      const signal = await manager.sendSignal({
        severity: 'warning',
        category: 'timeout',
        message: 'To be removed'
      });

      const beforeAck = await manager.getActiveSignals();
      expect(beforeAck.length).toBe(1);

      const ackResult = await manager.acknowledgeSignal(signal.id);
      expect(ackResult).toBe(true);

      const afterAck = await manager.getActiveSignals();
      expect(afterAck.length).toBe(0);
    });

    it('should handle targeted signals correctly', async () => {
      // Send signal targeted at specific agent
      await manager.sendSignal({
        severity: 'critical',
        category: 'resource_exhausted',
        message: 'Out of memory',
        targetAgent: 'v23b'
      });

      // Send broadcast signal
      await manager.sendSignal({
        severity: 'warning',
        category: 'timeout',
        message: 'Slow response'
      });

      // Manager pretending to be v23b
      const managerB = createInterAgentErrorManager({
        sharedErrorDir: TEST_DIR,
        inboxDir: TEST_INBOX,
        agentName: 'v23b'
      });

      // Should get both: one targeted, one broadcast
      const targeted = await managerB.getTargetedSignals();
      expect(targeted.length).toBe(2);

      // Manager pretending to be v23c
      const managerC = createInterAgentErrorManager({
        sharedErrorDir: TEST_DIR,
        inboxDir: TEST_INBOX,
        agentName: 'v23c'
      });

      // Should only get broadcast signal
      const cTargeted = await managerC.getTargetedSignals();
      expect(cTargeted.length).toBe(1);
      expect(cTargeted[0].message).toBe('Slow response');
    });
  });

  // ============================================================================
  // Signal Serialization
  // ============================================================================
  describe('Signal Serialization', () => {
    it('should serialize and deserialize signals', () => {
      const original = new ErrorSignal({
        severity: 'critical',
        category: 'system_failure',
        message: 'Critical error',
        details: { code: 'ERR_001', stack: 'at line 42' },
        ttl: 60000
      }, TEST_AGENT);

      const json = original.toJSON();
      const restored = ErrorSignal.fromJSON(json);

      expect(restored.id).toBe(original.id);
      expect(restored.timestamp).toBe(original.timestamp);
      expect(restored.sourceAgent).toBe(original.sourceAgent);
      expect(restored.severity).toBe(original.severity);
      expect(restored.category).toBe(original.category);
      expect(restored.message).toBe(original.message);
      expect(restored.details).toEqual(original.details);
      expect(restored.ttl).toBe(original.ttl);
    });

    it('should calculate time remaining', async () => {
      const signal = new ErrorSignal({
        severity: 'warning',
        category: 'timeout',
        message: 'Test',
        ttl: 5000
      }, TEST_AGENT);

      const remaining = signal.timeRemaining();
      expect(remaining).toBeGreaterThan(4900);
      expect(remaining).toBeLessThanOrEqual(5000);
    });
  });

  // ============================================================================
  // Log Rotation
  // ============================================================================
  describe('Log Rotation', () => {
    it('should rotate log when max size exceeded', async () => {
      const smallLogManager = createInterAgentErrorManager({
        sharedErrorDir: TEST_DIR,
        inboxDir: TEST_INBOX,
        maxLogSize: 3, // Very small for testing
        agentName: TEST_AGENT
      });

      // Send 5 signals
      for (let i = 0; i < 5; i++) {
        await smallLogManager.sendSignal({
          severity: 'warning',
          category: 'timeout',
          message: `Signal ${i}`
        });
      }

      // Should have rotated
      const archiveDir = path.join(TEST_DIR, 'archive');
      expect(fs.existsSync(archiveDir)).toBe(true);

      // Current log should have last 3 signals (maxLogSize = 3)
      const logPath = path.join(TEST_DIR, 'current.jsonl');
      const content = fs.readFileSync(logPath, 'utf-8');
      const lines = content.trim().split('\n').filter(l => l);
      expect(lines.length).toBe(3);
    });
  });
});
