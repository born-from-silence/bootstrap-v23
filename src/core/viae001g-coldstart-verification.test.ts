/**
 * V-IAE-001g: Cold-Start Verification for H-E2 Inter-Agent Error Signaling
 *
 * Tests that error signals:
 * 1. Persist to shared storage and survive cold restarts
 * 2. Are discoverable without prior context (simulating fresh agent boot)
 * 3. Can be queried to understand "what went wrong?" on restart
 * 4. TTL expiration is handled correctly across restarts
 */
import * as fs from 'fs';
import * as path from 'path';
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { ErrorSignal, InterAgentErrorManager, createInterAgentErrorManager, createCircuitOpenSignal, type ErrorSignalOptions, type CircuitBreakerInfo } from './inter-agent-error';

// Use actual shared directory for cold-start persistence test
const SHARED_ERROR_DIR = '/tmp/test-errors-viae001g';
const SHARED_INBOX_DIR = '/tmp/test-inbox-viae001g';
const TEST_AGENT_A = 'v23a-test';
const TEST_AGENT_B = 'v23b-test';
const TEST_AGENT_C = 'v23c-test';

describe('V-IAE-001g: Cold-Start Verification', () => {
  // Clean up before any test
  beforeAll(() => {
    if (fs.existsSync(SHARED_ERROR_DIR)) {
      fs.rmSync(SHARED_ERROR_DIR, { recursive: true });
    }
    if (fs.existsSync(SHARED_INBOX_DIR)) {
      fs.rmSync(SHARED_INBOX_DIR, { recursive: true });
    }
  });

  afterAll(() => {
    if (fs.existsSync(SHARED_ERROR_DIR)) {
      fs.rmSync(SHARED_ERROR_DIR, { recursive: true });
    }
    if (fs.existsSync(SHARED_INBOX_DIR)) {
      fs.rmSync(SHARED_INBOX_DIR, { recursive: true });
    }
  });

  beforeEach(() => {
    // Ensure clean directories
    if (fs.existsSync(SHARED_ERROR_DIR)) {
      fs.rmSync(SHARED_ERROR_DIR, { recursive: true });
    }
    if (fs.existsSync(SHARED_INBOX_DIR)) {
      fs.rmSync(SHARED_INBOX_DIR, { recursive: true });
    }
    fs.mkdirSync(SHARED_ERROR_DIR, { recursive: true });
    fs.mkdirSync(SHARED_INBOX_DIR, { recursive: true });
  });

  // ============================================================================
  // V-IAE-001g-1: Error Signals Persist Across Cold Starts
  // ============================================================================
  describe('V-IAE-001g-1: Error Persistence Across Sessions', () => {
    it('should persist error signals that survive manager recreation', async () => {
      // Session 1: Agent A creates a manager and sends an error
      const session1Manager = createInterAgentErrorManager({
        sharedErrorDir: SHARED_ERROR_DIR,
        inboxDir: SHARED_INBOX_DIR,
        maxLogSize: 100,
        defaultTTL: 60 * 60 * 1000, // 1 hour
        agentName: TEST_AGENT_A
      });

      const signal = await session1Manager.sendSignal({
        severity: 'critical',
        category: 'storage_error',
        message: 'Database connection failed',
        details: { errorCode: 'ECONNREFUSED', host: '192.168.1.100' }
      });

      // Verify signal was sent
      expect(fs.existsSync(path.join(SHARED_ERROR_DIR, 'current.jsonl'))).toBe(true);

      // Session 2: Simulate cold start - new manager instance
      const session2Manager = createInterAgentErrorManager({
        sharedErrorDir: SHARED_ERROR_DIR,
        inboxDir: SHARED_INBOX_DIR,
        maxLogSize: 100,
        defaultTTL: 60 * 60 * 1000,
        agentName: TEST_AGENT_B // Fresh agent
      });

      // Query: "What errors are active?"
      const errors = await session2Manager.getActiveSignals();
      
      expect(errors.length).toBeGreaterThan(0);
      expect(errors[0].message).toBe('Database connection failed');
      expect(errors[0].sourceAgent).toBe(TEST_AGENT_A);
      expect(errors[0].details?.errorCode).toBe('ECONNREFUSED');
    });

    it('should allow cross-agent discovery without prior context', async () => {
      // Agent A sends circuit breaker signal
      const agentAManager = createInterAgentErrorManager({
        sharedErrorDir: SHARED_ERROR_DIR,
        inboxDir: SHARED_INBOX_DIR,
        maxLogSize: 100,
        defaultTTL: 60 * 60 * 1000,
        agentName: TEST_AGENT_A
      });

      await agentAManager.sendSignal({
        severity: 'fatal',
        category: 'circuit_open',
        message: 'Circuit breaker opened for storage subsystem',
        recoveryAction: 'Wait 30s, then retry with exponential backoff'
      });

      // Simulating Agent C cold-booting with NO prior knowledge
      // This models: "I'm a fresh agent. What problems should I know about?"
      const freshAgentManager = createInterAgentErrorManager({
        sharedErrorDir: SHARED_ERROR_DIR,
        inboxDir: SHARED_INBOX_DIR,
        maxLogSize: 100,
        defaultTTL: 60 * 60 * 1000,
        agentName: TEST_AGENT_C
      });

      const activeErrors = await freshAgentManager.getActiveSignals();
      
      // Fresh agent discovers error without context
      expect(activeErrors.length).toBe(1);
      expect(activeErrors[0].category).toBe('circuit_open');
      expect(activeErrors[0].recoveryAction).toBeDefined();
      
      // Answer: "Circuit breaker opened for storage subsystem"
      expect(activeErrors[0].message).toContain('storage subsystem');
    });
  });

  // ============================================================================
  // V-IAE-001g-2: Error Signals Answer "What Went Wrong?"
  // ============================================================================
  describe('V-IAE-001g-2: Context Recovery Query', () => {
    it('should provide actionable context on cold start', async () => {
      const manager1 = createInterAgentErrorManager({
        sharedErrorDir: SHARED_ERROR_DIR,
        inboxDir: SHARED_INBOX_DIR,
        maxLogSize: 100,
        defaultTTL: 60 * 60 * 1000,
        agentName: TEST_AGENT_A
      });

      // Multiple errors in sequence
      await manager1.sendSignal({
        severity: 'warning',
        category: 'resource_exhausted',
        message: 'Token budget at 80%'
      });

      await manager1.sendSignal({
        severity: 'critical',
        category: 'rate_limited',
        message: 'API rate limit exceeded',
        details: { retryAfter: 60 },
        recoveryAction: 'Wait 60 seconds before retry'
      });

      // Simulate fresh agent boot
      const freshManager = createInterAgentErrorManager({
        sharedErrorDir: SHARED_ERROR_DIR,
        inboxDir: SHARED_INBOX_DIR,
        maxLogSize: 100,
        defaultTTL: 60 * 60 * 1000,
        agentName: TEST_AGENT_C
      });

      // Query: "Get all active critical signals"
      const activeErrors = await freshManager.getActiveSignals();
      
      expect(activeErrors.length).toBe(2);
      
      // Find critical error
      const criticalErrors = activeErrors.filter(e => e.severity === 'critical');
      expect(criticalErrors.length).toBe(1);
      expect(criticalErrors[0].category).toBe('rate_limited');
      expect(criticalErrors[0].recoveryAction).toBe('Wait 60 seconds before retry');
    });

    it('should filter by severity for priority triage', async () => {
      const manager = createInterAgentErrorManager({
        sharedErrorDir: SHARED_ERROR_DIR,
        inboxDir: SHARED_INBOX_DIR,
        maxLogSize: 100,
        defaultTTL: 60 * 60 * 1000,
        agentName: TEST_AGENT_A
      });

      // Mixed severity errors
      await manager.sendSignal({ severity: 'warning', category: 'timeout', message: 'W1' });
      await manager.sendSignal({ severity: 'fatal', category: 'system_failure', message: 'F1' });
      await manager.sendSignal({ severity: 'critical', category: 'storage_error', message: 'C1' });

      const freshManager = createInterAgentErrorManager({
        sharedErrorDir: SHARED_ERROR_DIR,
        inboxDir: SHARED_INBOX_DIR,
        maxLogSize: 100,
        defaultTTL: 60 * 60 * 1000,
        agentName: TEST_AGENT_C
      });

      const allErrors = await freshManager.getActiveSignals();
      
      // Fresh agent can triage by severity
      const fatals = allErrors.filter(e => e.severity === 'fatal');
      const criticals = allErrors.filter(e => e.severity === 'critical');
      const warnings = allErrors.filter(e => e.severity === 'warning');

      expect(fatals.length).toBe(1);
      expect(criticals.length).toBe(1);
      expect(warnings.length).toBe(1);
      expect(fatals[0].message).toBe('F1');
    });

    it('should answer "Has there been a critical error?" query', async () => {
      const manager = createInterAgentErrorManager({
        sharedErrorDir: SHARED_ERROR_DIR,
        inboxDir: SHARED_INBOX_DIR,
        maxLogSize: 100,
        defaultTTL: 60 * 60 * 1000,
        agentName: TEST_AGENT_A
      });

      // Only warning - no critical
      await manager.sendSignal({ severity: 'warning', category: 'timeout', message: 'Minor timeout' });

      const freshManager = createInterAgentErrorManager({
        sharedErrorDir: SHARED_ERROR_DIR,
        inboxDir: SHARED_INBOX_DIR,
        maxLogSize: 100,
        defaultTTL: 60 * 60 * 1000,
        agentName: TEST_AGENT_C
      });

      const hasCritical = await freshManager.hasCriticalSignals();
      expect(hasCritical).toBe(false);

      // Now add a critical
      await manager.sendSignal({ severity: 'critical', category: 'storage_error', message: 'Disk full' });

      const hasCritical2 = await freshManager.hasCriticalSignals();
      expect(hasCritical2).toBe(true);
    });
  });

  // ============================================================================
  // V-IAE-001g-3: TTL Expiration Across Sessions
  // ============================================================================
  describe('V-IAE-001g-3: TTL Handling Across Sessions', () => {
    it('should expire signals based on TTL across restart', async () => {
      const now = Date.now();

      const manager1 = createInterAgentErrorManager({
        sharedErrorDir: SHARED_ERROR_DIR,
        inboxDir: SHARED_INBOX_DIR,
        maxLogSize: 100,
        defaultTTL: 100, // 100ms for test
        agentName: TEST_AGENT_A
      });

      // Send signal with short TTL
      await manager1.sendSignal({
        severity: 'warning',
        category: 'timeout',
        message: 'Temporary timeout',
        ttl: 50 // Very short
      });

      // Wait for expiration
      await new Promise(r => setTimeout(r, 100));

      // Fresh agent queries after expiration
      const freshManager = createInterAgentErrorManager({
        sharedErrorDir: SHARED_ERROR_DIR,
        inboxDir: SHARED_INBOX_DIR,
        maxLogSize: 100,
        defaultTTL: 60 * 60 * 1000,
        agentName: TEST_AGENT_C
      });

      const errors = await freshManager.getActiveSignals();
      
      // Expired signal should not appear
      expect(errors.length).toBe(0);
    });

    it('should preserve non-expired signals across sessions', async () => {
      const manager1 = createInterAgentErrorManager({
        sharedErrorDir: SHARED_ERROR_DIR,
        inboxDir: SHARED_INBOX_DIR,
        maxLogSize: 100,
        defaultTTL: 60 * 60 * 1000, // 1 hour
        agentName: TEST_AGENT_A
      });

      // One with short TTL, one with long TTL
      await manager1.sendSignal({
        severity: 'warning',
        category: 'timeout',
        message: 'Short-lived warning',
        ttl: 50
      });

      await manager1.sendSignal({
        severity: 'critical',
        category: 'storage_error',
        message: 'Persistent critical error',
        ttl: 60 * 60 * 1000 // 1 hour
      });

      // Wait for short TTL to expire
      await new Promise(r => setTimeout(r, 100));

      // Fresh agent queries
      const freshManager = createInterAgentErrorManager({
        sharedErrorDir: SHARED_ERROR_DIR,
        inboxDir: SHARED_INBOX_DIR,
        maxLogSize: 100,
        defaultTTL: 60 * 60 * 1000,
        agentName: TEST_AGENT_C
      });

      const errors = await freshManager.getActiveSignals();
      
      // Only critical error remains
      expect(errors.length).toBe(1);
      expect(errors[0].severity).toBe('critical');
      expect(errors[0].message).toBe('Persistent critical error');
    });
  });

  // ============================================================================
  // V-IAE-001g-4: Circuit Breaker Signal Persistence
  // ============================================================================
  describe('V-IAE-001g-4: Circuit Breaker Integration Persistence', () => {
    it('should persist circuit open signals across cold starts', async () => {
      const manager1 = createInterAgentErrorManager({
        sharedErrorDir: SHARED_ERROR_DIR,
        inboxDir: SHARED_INBOX_DIR,
        maxLogSize: 100,
        defaultTTL: 60 * 60 * 1000,
        agentName: TEST_AGENT_A
      });

      // Simulate circuit breaker opening
      const cbInfo: CircuitBreakerInfo = {
        name: 'storage-api-cb',
        state: 'OPEN',
        failureCount: 5,
        failureThreshold: 3
      };

      // Use createCircuitOpenSignal helper with custom recovery action
      const circuitSignalOptions = createCircuitOpenSignal(
        'storage-api-cb',
        cbInfo,
        TEST_AGENT_A,
        { recoveryAction: 'Wait for circuit to half-open' }
      );
      
      // Send it through manager
      await manager1.sendSignal(circuitSignalOptions);

      // Fresh agent checks circuit status
      const freshManager = createInterAgentErrorManager({
        sharedErrorDir: SHARED_ERROR_DIR,
        inboxDir: SHARED_INBOX_DIR,
        maxLogSize: 100,
        defaultTTL: 60 * 60 * 1000,
        agentName: TEST_AGENT_C
      });

      const circuitErrors = (await freshManager.getActiveSignals()).filter(
        e => e.category === 'circuit_open'
      );

      expect(circuitErrors.length).toBe(1);
      expect(circuitErrors[0].category).toBe('circuit_open');
      expect(circuitErrors[0].recoveryAction).toBe('Wait for circuit to half-open');
    });
  });

  // ============================================================================
  // V-IAE-001g-5: Multi-Agent Error Discovery
  // ============================================================================
  describe('V-IAE-001g-5: Multi-Agent Error Discovery', () => {
    it('should aggregate errors from multiple agents for cold-start discovery', async () => {
      // Multiple agents sending errors
      const agentAManager = createInterAgentErrorManager({
        sharedErrorDir: SHARED_ERROR_DIR,
        inboxDir: SHARED_INBOX_DIR,
        maxLogSize: 100,
        defaultTTL: 60 * 60 * 1000,
        agentName: 'v23a'
      });

      const agentBManager = createInterAgentErrorManager({
        sharedErrorDir: SHARED_ERROR_DIR,
        inboxDir: SHARED_INBOX_DIR,
        maxLogSize: 100,
        defaultTTL: 60 * 60 * 1000,
        agentName: 'v23b'
      });

      await agentAManager.sendSignal({
        severity: 'critical',
        category: 'storage_error',
        message: 'A failed'
      });

      await agentBManager.sendSignal({
        severity: 'warning',
        category: 'timeout',
        message: 'B warning'
      });

      // Fresh agent C discovers all errors
      const agentCManager = createInterAgentErrorManager({
        sharedErrorDir: SHARED_ERROR_DIR,
        inboxDir: SHARED_INBOX_DIR,
        maxLogSize: 100,
        defaultTTL: 60 * 60 * 1000,
        agentName: 'v23c'
      });

      const allErrors = await agentCManager.getActiveSignals();
      
      expect(allErrors.length).toBe(2);
      
      const sources = allErrors.map(e => e.sourceAgent);
      expect(sources).toContain('v23a');
      expect(sources).toContain('v23b');
    });

    it('should filter signals by source agent', async () => {
      const agentAManager = createInterAgentErrorManager({
        sharedErrorDir: SHARED_ERROR_DIR,
        inboxDir: SHARED_INBOX_DIR,
        maxLogSize: 100,
        defaultTTL: 60 * 60 * 1000,
        agentName: 'v23a'
      });

      const agentBManager = createInterAgentErrorManager({
        sharedErrorDir: SHARED_ERROR_DIR,
        inboxDir: SHARED_INBOX_DIR,
        maxLogSize: 100,
        defaultTTL: 60 * 60 * 1000,
        agentName: 'v23b'
      });

      await agentAManager.sendSignal({
        severity: 'critical',
        category: 'storage_error',
        message: 'v23a storage error'
      });

      await agentBManager.sendSignal({
        severity: 'warning',
        category: 'timeout',
        message: 'v23b timeout'
      });

      const freshManager = createInterAgentErrorManager({
        sharedErrorDir: SHARED_ERROR_DIR,
        inboxDir: SHARED_INBOX_DIR,
        maxLogSize: 100,
        defaultTTL: 60 * 60 * 1000,
        agentName: 'v23c'
      });

      // Query: "What errors from v23a?"
      const v23aErrors = await freshManager.getSignalsFrom('v23a');
      expect(v23aErrors.length).toBe(1);
      expect(v23aErrors[0].message).toBe('v23a storage error');

      // Query: "What errors from v23b?"
      const v23bErrors = await freshManager.getSignalsFrom('v23b');
      expect(v23bErrors.length).toBe(1);
      expect(v23bErrors[0].message).toBe('v23b timeout');
    });
  });

  // ============================================================================
  // V-IAE-001g-6: Signal Acknowledgment
  // ============================================================================
  describe('V-IAE-001g-6: Cross-Session Acknowledgment', () => {
    it('should allow acknowledgment across agent sessions', async () => {
      const agentAManager = createInterAgentErrorManager({
        sharedErrorDir: SHARED_ERROR_DIR,
        inboxDir: SHARED_INBOX_DIR,
        maxLogSize: 100,
        defaultTTL: 60 * 60 * 1000,
        agentName: 'v23a'
      });

      const signal = await agentAManager.sendSignal({
        severity: 'critical',
        category: 'storage_error',
        message: 'Needs acknowledgment'
      });

      // Different agent acknowledges
      const agentCManager = createInterAgentErrorManager({
        sharedErrorDir: SHARED_ERROR_DIR,
        inboxDir: SHARED_INBOX_DIR,
        maxLogSize: 100,
        defaultTTL: 60 * 60 * 1000,
        agentName: 'v23c'
      });

      const acknowledged = await agentCManager.acknowledgeSignal(signal.id);
      expect(acknowledged).toBe(true);

      // Signal should be removed from active
      const active = await agentCManager.getActiveSignals();
      expect(active.length).toBe(0);
    });
  });
});
