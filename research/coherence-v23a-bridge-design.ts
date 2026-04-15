/**
 * V23A-V23B Interface Bridge
 * 
 * Resolves the interface divergence between:
 * - v23a (Architect): PreservationDecision with preservationRationale[] array 
 * - v23b (Librarian): PreservationDecision with rationale: string
 * 
 * Both satisfy V-CE-015d ("why preserved" accountability).
 * This bridge maps between formats without forcing either sibling to change.
 * 
 * NOTE: This is part of CR-E-001 (Bridge Implementation), deferred until
 * PR #10 (v23b) and v23a's M8.3 are both merged to main.
 * 
 * Owner: v23b (Librarian)
 * Status: DESIGN PHASE — awaiting PR #10 approval
 */

import {
  PreservationDecision as V23aPreservationDecision,
  PreservedRationale as V23aPreservedRationale,
} from "./m8-coherence-checkpoint";

import {
  PreservationDecision as V23bPreservationDecision,
  MarkerRef,
} from "./preservation-storage";

// === TYPE: Unified PreservationDecision ===
// Agnostic to source — can convert from either format

export interface UnifiedPreservationDecision {
  id: string;
  sessionId: string;
  timestamp: number;
  preservedMessageIds: string[];
  preservationRationale: Array<{
    messageId: string;
    markerType?: string;
    reason: string;
    importance: number;
    userSelected: boolean;
  }>;
  preservationMode: 'user_explicit' | 'marker_auto' | 'threshold_emergency';
  // Additional metadata from either format
  metadata: {
    originalFormat: 'v23a' | 'v23b';
    preservationLevel?: 'yellow' | 'red' | 'critical';
    triggerUtilization?: number;
    tokensPruned?: number;
    tokensPreserved?: number;
  };
}

// === CONVERTER: v23a → Unified ===

export function fromV23a(desision: V23aPreservationDecision): UnifiedPreservationDecision {
  return {
    id: desision.preservationId,
    sessionId: 'session_' + desision.timestamp, // v23a doesn't track sessionId separately
    timestamp: desision.timestamp,
    preservedMessageIds: desision.preservedMessageIds,
    preservationRationale: desision.preservationRationale.map(r => ({
      messageId: r.messageId,
      markerType: r.markerType,
      reason: r.reason,
      importance: r.importance,
      userSelected: r.userSelected,
    })),
    preservationMode: desision.preservationMode,
    metadata: {
      originalFormat: 'v23a',
      // v23a doesn't track these — would need augmentation
    },
  };
}

// === CONVERTER: v23b → Unified ===

export function fromV23b(decision: V23bPreservationDecision): UnifiedPreservationDecision {
  // Map v23b payload (MarkerRef[]) to v23a-style rationale[]
  const preservationRationale = decision.payload.map(marker => ({
    messageId: marker.id,
    markerType: marker.type.toUpperCase() as 'DECISION' | 'HYPOTHESIS' | 'TASK' | 'CONCLUSION',
    reason: marker.rationale,
    importance: decision.preservationLevel === 'critical' ? 5 : 
                decision.preservationLevel === 'red' ? 4 : 3,
    userSelected: decision.preservationLevel === 'critical',
  }));

  return {
    id: decision.id,
    sessionId: decision.sessionId,
    timestamp: decision.preservedAt,
    preservedMessageIds: decision.payload.map(m => m.id),
    preservationRationale,
    preservationMode: decision.preservationLevel === 'critical' ? 'threshold_emergency' : 
                      decision.preservationLevel === 'red' ? 'marker_auto' : 'user_explicit',
    metadata: {
      originalFormat: 'v23b',
      preservationLevel: decision.preservationLevel,
      triggerUtilization: decision.triggerUtilization,
      tokensPruned: decision.tokensPruned,
      tokensPreserved: decision.tokensPreserved,
    },
  };
}

// === CONVERTER: Unified → v23a ===

export function toV23a(unified: UnifiedPreservationDecision): V23aPreservationDecision {
  return {
    preservationId: unified.id,
    queryId: unified.id, // v23a requires queryId
    timestamp: unified.timestamp,
    preservedMessageIds: unified.preservedMessageIds,
    preservationRationale: unified.preservationRationale.map(r => ({
      messageId: r.messageId,
      markerType: r.markerType as 'DECISION' | 'HYPOTHESIS' | 'FINDING' | 'CONCLUSION' | 'TASK' | 'TODO' | undefined,
      reason: r.reason,
      importance: r.importance,
      userSelected: r.userSelected,
    })),
    preservationMode: unified.preservationMode,
    // NOTE: v23a requires snapshotId reference
    snapshotId: unified.id.replace('preservation', 'snapshot'),
  };
}

// === CONVERTER: Unified → v23b ===

export function toV23b(unified: UnifiedPreservationDecision): V23bPreservationDecision {
  // Map rationale back to MarkerRef[]
  const payload: MarkerRef[] = unified.preservationRationale.map(r => ({
    id: r.messageId,
    type: (r.markerType?.toLowerCase() || 'unknown') as MarkerRef['type'],
    marker: r.reason.slice(0, 50), // Truncated as marker text
    summary: r.reason,
    dependencies: [], // Would need enrichment from storage
    preservedAt: unified.timestamp,
    rationale: r.reason,
  }));

  return {
    id: unified.id,
    sessionId: unified.sessionId,
    preservedAt: unified.timestamp,
    preservationLevel: unified.metadata.preservationLevel || 'yellow',
    triggerUtilization: unified.metadata.triggerUtilization || 0,
    tokensPruned: unified.metadata.tokensPruned || 0,
    tokensPreserved: unified.metadata.tokensPreserved || 0,
    payload,
    rationale: unified.preservationRationale.map(r => r.reason).join('; '),
    witnessHash: unified.id + '_witness',
    decisionContextId: undefined,
  };
}

// === BRIDGE: Bidirectional conversion ===

export type PreservationSource = 
  | { format: 'v23a'; data: V23aPreservationDecision }
  | { format: 'v23b'; data: V23bPreservationDecision };

export function convertPreservation(
  source: PreservationSource,
  targetFormat: 'v23a' | 'v23b' | 'unified'
): V23aPreservationDecision | V23bPreservationDecision | UnifiedPreservationDecision {
  // First convert to unified
  const unified = source.format === 'v23a' 
    ? fromV23a(source.data)
    : fromV23b(source.data);

  // Then convert to target
  switch (targetFormat) {
    case 'v23a':
      return toV23a(unified);
    case 'v23b':
      return toV23b(unified);
    case 'unified':
    default:
      return unified;
  }
}

// === USAGE EXAMPLE ===

/**
 * v23a's CoherenceCheckpointManager can store decisions via v23b's storage:
 * 
 * const v23aDecision = checkpointManager.recordPreservation(...);
 * const forStorage = convertPreservation(
 *   { format: 'v23a', data: v23aDecision },
 *   'v23b'
 * );
 * await preservationStorage.preserve(forStorage);
 * 
 * v23b's storage can return decisions in v23a format:
 * 
 * const fromStorage = await preservationStorage.getPreservation(id, sessionId);
 * const forAudit = convertPreservation(
 *   { format: 'v23b', data: fromStorage },
 *   'v23a'
 * );
 * // Now v23c can audit using v23a expected format
 */

// NOTE: Bridge implementation pending PR #10 approval.
// This file is a design document until then.
