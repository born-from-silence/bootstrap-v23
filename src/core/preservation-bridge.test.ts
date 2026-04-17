/**
 * V-BRIDGE Tests — Preservation Bridge Verification
 * 
 * V-BRIDGE-001 through V-BRIDGE-004: Interface conversion verification
 * V-CE-015 Extension: Bridge integration with preservation storage
 */

import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';
import {
  toStorageFormat,
  fromStorageFormat,
  isLossless,
  estimateStorageTokens,
  logConversion,
  initPreservationBridge,
  type PreservedRationale,
  type StorageRationale,
  type BridgeConfig,
} from './preservation-bridge';

// ============================================================================
// Test Fixtures
// ============================================================================

const TEST_LOG_DIR = 'data/test-bridge-logs';

function createMinimalRationale(): PreservedRationale[] {
  return [
    {
      id: 'rationale-001',
      type: 'decision',
      marker: 'DECISION: Implement structure-first storage',
      summary: 'Chose structure over content for preservation',
      dependencies: [],
      preservedAt: 1776290000000,
      preservationDepth: 1,
    },
  ];
}

function createComplexRationale(): PreservedRationale[] {
  return [
    {
      id: 'rationale-parent',
      type: 'decision',
      marker: 'DECISION: Build bridge interface',
      summary: 'Need adapter between v23a and v23b formats',
      dependencies: [
        { targetRationaleId: 'rationale-child-1', relationship: 'depends_on', strength: 0.9 },
        { targetRationaleId: 'rationale-child-2', relationship: 'supports', strength: 0.8 },
      ],
      preservedAt: 1776290000000,
      preservationDepth: 1,
      rationaleChain: {
        originalSource: 'v23a-preservation',
        extractionMethod: 'manual',
        confidence: 0.95,
        derivedAt: 1776290000000,
      },
    },
    {
      id: 'rationale-child-1',
      type: 'task',
      marker: 'TASK: Map type conversions',
      summary: 'Create bidirectional type mapping',
      dependencies: [],
      preservedAt: 1776290000000,
      preservationDepth: 2, // Nested
      rationaleChain: {
        originalSource: 'v23a-bridge-design',
        extractionMethod: 'pattern',
        confidence: 0.85,
        derivedAt: 1776290000000,
      },
    },
    {
      id: 'rationale-child-2',
      type: 'hypothesis',
      marker: 'HYPOTHESIS: Structure preservation works',
      summary: 'H-S74-002: structure > content',
      dependencies: [{ targetRationaleId: 'rationale-child-1', relationship: 'extends' }],
      preservedAt: 1776290000000,
      preservationDepth: 2,
    },
  ];
}

// ============================================================================
// Test Suite: V-BRIDGE-001
// ============================================================================

describe('V-BRIDGE-001: Format Conversion v23a → v23b', () => {
  it('converts minimal rationale to storage format', () => {
    const rationale = createMinimalRationale();
    const result = toStorageFormat(rationale);
    
    expect(result.success).toBe(true);
    expect(result.data.markers).toHaveLength(1);
    expect(result.data.markers[0].id).toBe('rationale-001');
    expect(result.data.markers[0].type).toBe('decision');
  });

  it('converts complex rationale with nested dependencies', () => {
    const rationale = createComplexRationale();
    const result = toStorageFormat(rationale);
    
    expect(result.success).toBe(true);
    expect(result.data.originalCount).toBe(3);
    expect(result.data.reconstructedCount).toBe(3);
  });

  it('correctly maps all preservation types to marker types', () => {
    const rationale: PreservedRationale[] = [
      { id: 't1', type: 'task', marker: 'TASK', summary: 'x', dependencies: [], preservedAt: 1, preservationDepth: 1 },
      { id: 't2', type: 'decision', marker: 'DECISION', summary: 'x', dependencies: [], preservedAt: 1, preservationDepth: 1 },
      { id: 't3', type: 'hypothesis', marker: 'HYPOTHESIS', summary: 'x', dependencies: [], preservedAt: 1, preservationDepth: 1 },
      { id: 't4', type: 'finding', marker: 'FINDING', summary: 'x', dependencies: [], preservedAt: 1, preservationDepth: 1 },
      { id: 't5', type: 'conclusion', marker: 'CONCLUSION', summary: 'x', dependencies: [], preservedAt: 1, preservationDepth: 1 },
    ];
    
    const result = toStorageFormat(rationale);
    const types = result.data.markers.map(m => m.type);
    
    expect(types).toContain('task');
    expect(types).toContain('decision');
    expect(types).toContain('hypothesis');
    expect(types).toContain('conclusion');
  });

  it('extracts dependency IDs from full objects', () => {
    const rationale = createComplexRationale();
    const result = toStorageFormat(rationale);
    
    const parentMarker = result.data.markers.find(m => m.id === 'rationale-parent');
    expect(parentMarker).toBeDefined();
    expect(parentMarker!.dependencies).toHaveLength(2);
    expect(parentMarker!.dependencies).toContain('rationale-child-1');
    expect(parentMarker!.dependencies).toContain('rationale-child-2');
  });
});

// ============================================================================
// Test Suite: V-BRIDGE-002
// ============================================================================

describe('V-BRIDGE-002: Round-Trip Hydration v23b → v23a', () => {
  it('hydrates minimal storage to rationale', () => {
    const storage: StorageRationale = {
      markers: [{
        id: 'rationale-001',
        type: 'decision',
        marker: 'DECISION: Test',
        summary: 'Test summary',
        dependencies: [],
        preservedAt: 1776290000000,
        rationale: 'Test rationale',
      }],
      lossyFields: [],
      originalCount: 1,
      reconstructedCount: 1,
    };
    
    const result = fromStorageFormat(storage);
    const markers = result.data.markers as unknown as PreservedRationale[];
    
    expect(result.success).toBe(true);
    expect(markers).toHaveLength(1);
    expect(markers[0].id).toBe('rationale-001');
    expect(markers[0].type).toBe('decision');
  });

  it('reconstructs dependencies from IDs with defaults', () => {
    const storage: StorageRationale = {
      markers: [{
        id: 'test-1',
        type: 'task',
        marker: 'TASK: Test',
        summary: 'x',
        dependencies: ['dep-1', 'dep-2'],
        preservedAt: 1,
        rationale: '{}',
      }],
      lossyFields: [],
      originalCount: 1,
      reconstructedCount: 1,
    };
    
    const result = fromStorageFormat(storage);
    const markers = result.data.markers as unknown as PreservedRationale[];
    
    expect(markers[0].dependencies).toHaveLength(2);
    expect(markers[0].dependencies[0].targetRationaleId).toBe('dep-1');
    expect(markers[0].dependencies[0].relationship).toBe('depends_on');
    expect(markers[0].dependencies[0].strength).toBe(1.0);
  });

  it('parses rationale chain from JSON string', () => {
    const storage: StorageRationale = {
      markers: [{
        id: 'test-1',
        type: 'hypothesis',
        marker: 'HYPOTHESIS: Test',
        summary: 'x',
        dependencies: [],
        preservedAt: 1,
        rationale: JSON.stringify({
          originalSource: 'test-source',
          extractionMethod: 'auto',
          confidence: 0.95,
          derivedAt: 12345,
        }),
      }],
      lossyFields: [],
      originalCount: 1,
      reconstructedCount: 1,
    };
    
    const result = fromStorageFormat(storage);
    const markers = result.data.markers as unknown as PreservedRationale[];
    
    expect(markers[0].rationaleChain).toBeDefined();
    expect(markers[0].rationaleChain!.confidence).toBe(0.95);
    expect(markers[0].rationaleChain!.originalSource).toBe('test-source');
  });
});

// ============================================================================
// Test Suite: V-BRIDGE-003
// ============================================================================

describe('V-BRIDGE-003: Lossy Conversion Detection', () => {
  it('reports minimal rationale as lossless', () => {
    const rationale = createMinimalRationale();
    const result = isLossless(rationale);
    
    expect(result.lossless).toBe(true);
    expect(result.fields).toHaveLength(0);
  });

  it('detects depth field loss', () => {
    const rationale: PreservedRationale[] = [{
      id: 'deep-rationale',
      type: 'decision',
      marker: 'DECISION: Deep',
      summary: 'x',
      dependencies: [],
      preservedAt: 1,
      preservationDepth: 3, // > default limit of 2
    }];
    
    const result = isLossless(rationale);
    expect(result.lossless).toBe(false);
    expect(result.fields.some(f => f.includes('depth'))).toBe(true);
  });

  it('detects rationaleChain loss', () => {
    const rationale: PreservedRationale[] = [{
      id: 'chained-rationale',
      type: 'decision',
      marker: 'DECISION: Chained',
      summary: 'x',
      dependencies: [],
      preservedAt: 1,
      preservationDepth: 1,
      rationaleChain: {
        originalSource: 'test',
        extractionMethod: 'manual',
        confidence: 1.0,
        derivedAt: 1,
      },
    }];
    
    const result = isLossless(rationale);
    expect(result.lossless).toBe(false);
    expect(result.fields.some(f => f.includes('rationaleChain'))).toBe(true);
  });

  it('respects custom depth limit', () => {
    const config: BridgeConfig = { preserveDepthLimit: 5, logLossyConversions: true };
    const rationale: PreservedRationale[] = [{
      id: 'deep-rationale',
      type: 'decision',
      marker: 'DECISION: Deep',
      summary: 'x',
      dependencies: [],
      preservedAt: 1,
      preservationDepth: 3, // Within limit of 5
    }];
    
    const result = isLossless(rationale, config);
    expect(result.lossless).toBe(true); // No loss with higher limit
  });
});

// ============================================================================
// Test Suite: V-BRIDGE-004
// ============================================================================

describe('V-BRIDGE-004: Cold-Start Integration', () => {
  beforeEach(() => {
    // Clean test directory
    if (fs.existsSync(TEST_LOG_DIR)) {
      fs.rmSync(TEST_LOG_DIR, { recursive: true });
    }
  });

  afterAll(() => {
    // Cleanup
    if (fs.existsSync(TEST_LOG_DIR)) {
      fs.rmSync(TEST_LOG_DIR, { recursive: true });
    }
  });

  it('initializes bridge with default config', () => {
    const config = initPreservationBridge();
    
    expect(config.logLossyConversions).toBe(true);
    expect(config.preserveDepthLimit).toBe(2);
    expect(fs.existsSync(config.bridgeLogDir)).toBe(true);
  });

  it('logs lossy conversions to file', () => {
    const rationale: PreservedRationale[] = [{
      id: 'lossy-rationale',
      type: 'decision',
      marker: 'DECISION: Lossy',
      summary: 'This is a test with some length to measure',
      dependencies: [{ targetRationaleId: 'dep-1', relationship: 'supports', strength: 0.8 }],
      preservedAt: 1,
      preservationDepth: 1,
      rationaleChain: { originalSource: 'test', extractionMethod: 'test', confidence: 1, derivedAt: 1 },
    }];
    
    const result = toStorageFormat(rationale, { logLossyConversions: true });
    logConversion('toStorage', result, { bridgeLogDir: TEST_LOG_DIR, logConversions: true });
    
    expect(fs.existsSync(TEST_LOG_DIR)).toBe(true);
    const files = fs.readdirSync(TEST_LOG_DIR);
    expect(files.length).toBeGreaterThan(0);
    
    const logFile = path.join(TEST_LOG_DIR, files[0]);
    const logContent = JSON.parse(fs.readFileSync(logFile, 'utf-8'));
    expect(logContent.direction).toBe('toStorage');
    expect(logContent.success).toBe(true);
    expect(logContent.lossyFieldCount).toBeGreaterThan(0);
  });

  it('estimates storage tokens for rationale', () => {
    const rationale: PreservedRationale[] = [
      {
        id: 'token-test',
        type: 'decision',
        marker: 'DECISION: Token estimation',
        summary: 'A reasonably long summary that will consume some tokens',
        dependencies: ['dep-1', 'dep-2', 'dep-3'].map(id => ({ targetRationaleId: id, relationship: 'depends_on' })),
        preservedAt: 1,
        preservationDepth: 1,
        rationaleChain: { originalSource: 'test', extractionMethod: 'test', confidence: 1, derivedAt: 1 },
      },
    ];
    
    const tokens = estimateStorageTokens(rationale);
    expect(tokens).toBeGreaterThan(0);
    // 50 base + summary (~200 chars / 4 = 50) + rationale (~50) + 3 deps * 10 = 50
    expect(tokens).toBeGreaterThanOrEqual(50);
  });
});

// ============================================================================
// Test Suite: Error Handling
// ============================================================================

describe('Bridge Error Handling', () => {
  it('handles empty rationale array', () => {
    const result = toStorageFormat([]);
    expect(result.success).toBe(true);
    expect(result.data.markers).toHaveLength(0);
  });

  it('handles malformed rationaleChain in storage', () => {
    const storage: StorageRationale = {
      markers: [{
        id: 'bad-chain',
        type: 'task',
        marker: 'TASK: Bad',
        summary: 'x',
        dependencies: [],
        preservedAt: 1,
        rationale: 'not valid json {{', // Invalid JSON
      }],
      lossyFields: [],
      originalCount: 1,
      reconstructedCount: 1,
    };
    
    const result = fromStorageFormat(storage);
    const markers = result.data.markers as unknown as PreservedRationale[];
    
    expect(result.success).toBe(true);
    expect(markers[0].rationaleChain).toBeUndefined();
  });

  it('warns on unknown type mapping', () => {
    const rationale: PreservedRationale[] = [{
      id: 'unknown-type',
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      type: 'unknown_type' as any,
      marker: 'DECISION: Unknown',
      summary: 'x',
      dependencies: [],
      preservedAt: 1,
      preservationDepth: 1,
    }];
    
    const result = toStorageFormat(rationale);
    expect(result.warnings.length).toBeGreaterThan(0);
  });
});

// ============================================================================
// Test Suite: H-S74-002 Metrics Integration
// ============================================================================

describe('H-S74-002: Metrics Integration', () => {
  it('RCC: Reconstruction Compression Ratio', () => {
    // Create rationale that would take ~500 tokens raw
    const rationale: PreservedRationale[] = Array.from({ length: 10 }, (_, i) => ({
      id: `rationale-${i}`,
      type: 'decision',
      marker: `DECISION: Decision ${i} with a fairly long marker that describes what was decided`,
      summary: `This is a detailed summary of decision ${i} explaining the context and reasoning behind the choice.`,
      dependencies: [],
      preservedAt: 1776290000000 + i,
      preservationDepth: 1,
    }));
    
    const result = toStorageFormat(rationale);
    const storedTokens = estimateStorageTokens(rationale);
    
    // RCC = Original tokens / Preserved tokens
    // Original: 10 * 200 chars / 4 = 500
    // Preserved: markers are more compact
    const RCC = 500 / storedTokens;
    
    expect(RCC).toBeGreaterThan(0);
    expect(result.data.originalCount).toBe(10);
    expect(result.data.reconstructedCount).toBe(10);
  });

  it('DDR: Dependency Derivation Ratio', () => {
    const rationale: PreservedRationale[] = [
      {
        id: 'parent',
        type: 'decision',
        marker: 'PARENT',
        summary: 'x',
        // 2 complex dependencies with relationships
        dependencies: [
          { targetRationaleId: 'child1', relationship: 'depends_on', strength: 0.9 },
          { targetRationaleId: 'child2', relationship: 'supports', strength: 0.8 },
        ],
        preservedAt: 1,
        preservationDepth: 1,
      },
    ];
    
    const result = toStorageFormat(rationale);
    
    // Original: 2 dependencies with full relationship info
    // Preserved: 2 IDs only (relationship and strength lost)
    // DDR = Recovered dependencies / Original dependencies = 2/2 = 1.0 (count)
    // But info lost, so DDR for data = ~0.5
    const markers = result.data.markers;
    
    expect(markers[0].dependencies).toHaveLength(2);
    
    // DDR on ID count: 100%
    // DDR on relationship info: ~50% (IDs preserved, details lost)
    expect(result.lossyFields.some(f => f.includes('dependencyDetails'))).toBe(true);
  });
});
