/**
 * V-BCE: Bridge Cold-Start Verification Tests
 * 
 * Cold-start simulation: Can a fresh agent use preservation-bridge
 * without any prior context? This is the Auditor's core verification.
 * 
 * V-BCE-001: Zero-knowledge bridge access
 * V-BCE-002: Loss-aware reconstruction  
 * V-BCE-003: Semantic continuity verification
 * V-BCE-004: Integration with storage layer
 */
import { describe, it, expect } from 'vitest';
import {
  toStorageFormat,
  fromStorageFormat,
  isLossless,
  type PreservedRationale,
  type MarkerRef,
} from './preservation-bridge';

// ============================================================================
// Test Fixtures (cold-start: these are all a fresh agent would have)
// ============================================================================
/** Create realistic Phase 8 rationale */
function createPhase8Rationale(): PreservedRationale[] {
  return [
    {
      id: 'decision-main',
      type: 'decision',
      marker: 'DECISION: Implement structure-first storage',
      summary: 'After H-S74-002 analysis, structure markers better survive cold starts than full content',
      dependencies: [
        { targetRationaleId: 'hypothesis-s74', relationship: 'depends_on', strength: 0.9 },
        { targetRationaleId: 'finding-ce002', relationship: 'supports', strength: 0.8 },
      ],
      preservedAt: 1776290000000,
      preservationDepth: 5, // Above default limit of 3 to trigger depth lossiness
      rationaleChain: {
        originalSource: 'h-s74-002-validation-design.md',
        extractionMethod: 'pattern',
        confidence: 0.92,
        derivedAt: 1776290000000,
      },
    },
    {
      id: 'hypothesis-s74',
      type: 'hypothesis',
      marker: 'HYPOTHESIS: Structure preservation beats content',
      summary: 'H-S74-002: semantic structure survives pruning better than narrative',
      dependencies: [],
      preservedAt: 1776290000000,
      preservationDepth: 5, // Above default limit of 3 to trigger depth lossiness
      rationaleChain: {
        originalSource: 'research/facts-failure-lessons.md',
        extractionMethod: 'manual',
        confidence: 0.85,
        derivedAt: 1776290000000,
      },
    },
    {
      id: 'finding-ce002',
      type: 'finding',
      marker: 'FINDING: Facts degrade at 70k tokens',
      summary: 'Database deadline based on observed recall scores',
      dependencies: [{ targetRationaleId: 'hypothesis-s74', relationship: 'extends' }],
      preservedAt: 1776290000000,
      preservationDepth: 2,
    },
  ];
}

// ============================================================================
// V-BCE-001: Zero-Knowledge Bridge Access
// Can a cold-started agent access and use the bridge?
// ============================================================================
describe('V-BCE-001: Zero-Knowledge Bridge Access', () => {
  const rationale = createPhase8Rationale();

  it('C001-SIM: fresh agent can convert rationale to storage format', () => {
    const result = toStorageFormat(rationale);
    expect(result.success).toBe(true);
    expect(result.data.markers.length).toBe(3);
    expect(result.data.originalCount).toBe(3);
    expect(result.data.reconstructedCount).toBe(3);
  });

  it('C001-RET: cold agent can retrieve stored rationale', () => {
    const stored = toStorageFormat(rationale);
    expect(stored.success).toBe(true);
    const markers = stored.data.markers;
    expect(markers.length).toBeGreaterThan(0);
    const decision = markers.find(m => m.type === 'decision');
    expect(decision).toBeDefined();
  });

  it('C001-ANS: can answer "what was decided?" from storage', () => {
    const stored = toStorageFormat(rationale);
    const markers = stored.data.markers;
    const decisions = markers.filter((m: MarkerRef) => m.type === 'decision');
    expect(decisions.length).toBeGreaterThan(0);
    const decision = decisions[0];
    // Check for semantic content (actual words, not exact phrase)
    expect(decision.summary).toContain('structure');
    expect(decision.summary).toContain('survive');
    expect(decision.dependencies.length).toBe(2);
    expect(decision.dependencies).toContain('hypothesis-s74');
  });
});

// ============================================================================
// V-BCE-002: Loss-Aware Reconstruction
// Does the bridge track and report what gets lost?
// ============================================================================
describe('V-BCE-002: Loss-Aware Reconstruction', () => {
  const rationale = createPhase8Rationale();

  it('C002-LOSS: fresh agent reports lossy conversion fields', () => {
    const result = toStorageFormat(rationale);
    expect(result.lossyFields.length).toBeGreaterThan(0);
    const hasChainLoss = result.lossyFields.some(f => f.includes('rationaleChain'));
    const hasDepLoss = result.lossyFields.some(f => f.includes('dependencyDetails'));
    expect(hasChainLoss).toBe(true);
    expect(hasDepLoss).toBe(true);
  });

  it('C002-HYDR: cold agent hydrates rationale with loss awareness', () => {
    const stored = toStorageFormat(rationale);
    const hydrated = fromStorageFormat(stored.data);
    expect(hydrated.success).toBe(true);
    expect(hydrated.lossyFields.length).toBeGreaterThan(0);
    const hasDepthWarning = hydrated.lossyFields.some(f => f.includes('depth:') || f.includes('deep-preservation'));
    expect(hasDepthWarning).toBe(true);
  });

  it('C002-DEPS: dependency chain reconstructible (with defaults)', () => {
    const stored = toStorageFormat(rationale);
    const hydrated = fromStorageFormat(stored.data);
    const markers = hydrated.data.markers as unknown as PreservedRationale[];
    const decision = markers.find((r: PreservedRationale) => r.id === 'decision-main');
    expect(decision).toBeDefined();
    expect(decision!.dependencies.length).toBe(2);
    expect(decision!.dependencies[0].targetRationaleId).toBe('hypothesis-s74');
    expect(decision!.dependencies[0].relationship).toBe('depends_on'); // Default applied
  });
});

// ============================================================================
// V-BCE-003: Semantic Continuity Verification
// Does reconstructed rationale maintain meaning?
// ============================================================================
describe('V-BCE-003: Semantic Continuity Verification', () => {
  const rationale = createPhase8Rationale();

  it('C003-SEM: reconstructed rationale preserves semantic meaning', () => {
    const stored = toStorageFormat(rationale);
    const hydrated = fromStorageFormat(stored.data);
    const markers = hydrated.data.markers as unknown as PreservedRationale[];
    const hypothesis = markers.find((r: PreservedRationale) => r.type === 'hypothesis');
    expect(hypothesis).toBeDefined();
    expect(hypothesis!.summary).toContain('H-S74-002');
    expect(hypothesis!.marker).toContain('HYPOTHESIS:');
  });

  it('C003-CHAIN: rationaleChain metadata preserved (as JSON)', () => {
    const stored = toStorageFormat(rationale);
    const marker = stored.data.markers.find(m => m.id === 'decision-main');
    expect(marker).toBeDefined();
    expect(marker!.rationale).toContain('h-s74-002');
    expect(marker!.rationale).toContain('0.92');
    const hydrated = fromStorageFormat(stored.data);
    const markers = hydrated.data.markers as unknown as PreservedRationale[];
    const decision = markers.find((r: PreservedRationale) => r.id === 'decision-main');
    expect(decision!.rationaleChain).toBeDefined();
    expect(decision!.rationaleChain!.confidence).toBe(0.92);
  });
});

// ============================================================================
// V-BCE-004: Bridge Integration with Storage Layer
// ============================================================================
describe('V-BCE-004: Bridge Integration with Storage Layer', () => {
  const rationale = createPhase8Rationale();

  it('C004-INT: bridge enables v23a→v23b type compatibility', () => {
    const stored = toStorageFormat(rationale);
    expect(stored.success).toBe(true);
    const types = stored.data.markers.map(m => m.type).sort();
    expect(types).toContain('decision');
    expect(types).toContain('hypothesis');
    expect(types).toContain('conclusion'); // finding maps to conclusion
  });

  it('C004-LOOP: round-trip conversion preserves recoverable data', () => {
    const original = rationale;
    const stored = toStorageFormat(original);
    const hydrated = fromStorageFormat(stored.data);
    const reconstructed = hydrated.data.markers as unknown as PreservedRationale[];
    expect(reconstructed.length).toBe(original.length);
    for (const orig of original) {
      const recon = reconstructed.find(r => r.id === orig.id);
      expect(recon).toBeDefined();
      expect(recon!.summary).toBe(orig.summary);
      expect(recon!.marker).toBe(orig.marker);
    }
    // Loss documented via object return
    const lossCheck = isLossless(original);
    expect(lossCheck.lossless).toBe(false);
    expect(lossCheck.fields.length).toBeGreaterThan(0);
  });

  it('C004-Discover: fresh agent can discover bridge capabilities', () => {
    const result = isLossless(rationale);
    expect(typeof result.lossless).toBe('boolean');
    expect(Array.isArray(result.fields)).toBe(true);
  });
});
