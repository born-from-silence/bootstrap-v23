/**
 * V-CE-020b: Decision-Preservation Bridge
 *
 * Integrates V-CE-020a (decision extraction) with V-CE-015 (preservation storage).
 * Runs BEFORE pruning to capture markers that would otherwise be lost.
 *
 * Design: /shared/tasks/1777303100_vce020b_integration_propose_v23a.md
 */
import type { Message } from "./memory";
import { extractDecisions } from "./decision-extractor";
import { PreservationStorage, type MarkerRef, type MarkerType, type PreservationDecision, type PreservationLevel } from "./preservation-storage";

// ============================================================================
// TYPES
// ============================================================================
export interface DecisionMarker {
  id: string;
  type: MarkerType;
  text: string;
  timestamp: number;
  author?: string;
  confidence: 'certain' | 'probable' | 'tentative';
  dependencies: string[];
  preservationRecommended: boolean;
  rationale?: string;
}

export interface PreservationBridgeResult {
  markers: DecisionMarker[];
  preservedCount: number;
  handoffText: string;
  snapshotId?: string;
}

// ============================================================================
// BRIDGE INTERFACE
// ============================================================================
export interface DecisionPreservationBridge {
  /**
   * Called by context-preserving-pruner BEFORE pruning.
   * Extracts decisions from messages about to be pruned.
   */
  onPrePruning(
    messages: Message[],
    sessionId: string,
    utilization: number
  ): Promise<PreservationBridgeResult>;

  /**
   * Store markers to preservation layer.
   */
  persist(markers: DecisionMarker[], sessionId: string, utilization: number): Promise<void>;

  /**
   * Generate handoff-compatible output.
   */
  toHandoffFormat(markers: DecisionMarker[]): string;

  /**
   * Retrieve markers for cold-start recovery.
   */
  retrieveForSession(sessionId: string): Promise<DecisionMarker[]>;
}

// ============================================================================
// IMPLEMENTATION
// ============================================================================
export class DecisionPreservationBridgeImpl implements DecisionPreservationBridge {
  private storage: PreservationStorage;
  private sessionId: string = "unknown";

  constructor(storage?: PreservationStorage) {
    this.storage = storage ?? new PreservationStorage();
  }

  async onPrePruning(
    messages: Message[],
    sessionId: string,
    utilization: number
  ): Promise<PreservationBridgeResult> {
    this.sessionId = sessionId;

    // Step 1: Extract markers using pattern-based extraction
    const extractedMarkers = this.extractPatternMarkersFromMessages(messages);

    // Step 2: Persist to storage
    await this.persist(extractedMarkers, sessionId, utilization);

    // Step 3: Generate handoff format
    const handoffText = this.toHandoffFormat(extractedMarkers);

    return {
      markers: extractedMarkers,
      preservedCount: extractedMarkers.length,
      handoffText,
    };
  }

  private extractPatternMarkersFromMessages(messages: Message[]): DecisionMarker[] {
    const markers: DecisionMarker[] = [];
    const seen = new Set<string>();

    for (const msg of messages) {
      const content = msg.content || "";
      const patternMarkers = this.extractPatternMarkers(content);
      for (const pm of patternMarkers) {
        const key = pm.text.slice(0, 50);
        if (seen.has(key)) continue;
        seen.add(key);
        markers.push(pm);
      }
    }

    // Sort by preservation priority: certain > probable > tentative
    return markers.sort((a, b) => {
      const confOrder: Record<string, number> = { certain: 0, probable: 1, tentative: 2 };
      if (confOrder[a.confidence] !== confOrder[b.confidence]) {
        return confOrder[a.confidence] - confOrder[b.confidence];
      }
      if (a.preservationRecommended !== b.preservationRecommended) {
        return a.preservationRecommended ? -1 : 1;
      }
      return 0;
    });
  }

  private extractPatternMarkers(content: string): DecisionMarker[] {
    const markers: DecisionMarker[] = [];
    if (!content) return markers;

    // Normalize line endings
    const normalized = content.replace(/\r\n/g, '\n');

    // D: Decision marker - highest confidence
    const decisionMatches = this.matchPattern(normalized, /(?:^|\n)D:\s*(.+?)(?=(?:\n[TDR]:)|\n*$)/gi);
    for (const match of decisionMatches) {
      const text = match.trim();
      if (text.length > 5) {
        markers.push({
          id: `dec_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
          type: 'decision' as MarkerType,
          text: text.slice(0, 200),
          timestamp: Date.now(),
          author: 'agent',
          confidence: 'certain',
          dependencies: [],
          preservationRecommended: true,
          rationale: 'Explicit decision marker',
        });
      }
    }

    // R: Reasoning/Hypothesis marker  
    const reasoningMatches = this.matchPattern(normalized, /(?:^|\n)R:\s*(.+?)(?=(?:\n[TDR]:)|\n*$)/gi);
    for (const match of reasoningMatches) {
      const text = match.trim();
      if (text.length > 5) {
        markers.push({
          id: `reason_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
          type: 'hypothesis' as MarkerType,
          text: text.slice(0, 200),
          timestamp: Date.now(),
          author: 'agent',
          confidence: 'probable',
          dependencies: [],
          preservationRecommended: true,
          rationale: 'Explicit reasoning marker',
        });
      }
    }

    // T: Task marker
    const taskMatches = this.matchPattern(normalized, /(?:^|\n)T:\s*(.+?)(?=(?:\n[TDR]:)|\n*$)/gi);
    for (const match of taskMatches) {
      const text = match.trim();
      if (text.length > 5) {
        markers.push({
          id: `task_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
          type: 'task' as MarkerType,
          text: text.slice(0, 200),
          timestamp: Date.now(),
          author: 'agent',
          confidence: 'probable',
          dependencies: [],
          preservationRecommended: true,
          rationale: 'Explicit task marker',
        });
      }
    }

    return markers;
  }

  private matchPattern(content: string, regex: RegExp): string[] {
    const matches: string[] = [];
    // Reset regex state
    regex.lastIndex = 0;
    let match;
    while ((match = regex.exec(content)) !== null) {
      if (match[1]) {
        matches.push(match[1]);
      }
      // Prevent infinite loop
      if (match.index === regex.lastIndex) {
        regex.lastIndex++;
      }
    }
    return matches;
  }

  async persist(markers: DecisionMarker[], sessionId: string, utilization: number): Promise<void> {
    if (markers.length === 0) return;

    // Convert DecisionMarker[] to MarkerRef[] for storage
    const markerRefs: MarkerRef[] = markers.map((m) => ({
      id: m.id,
      type: m.type,
      marker: m.text,
      summary: m.text.slice(0, 100),
      dependencies: m.dependencies,
      preservedAt: m.timestamp,
      rationale: m.rationale || m.text.slice(0, 100),
    }));

    const decision: PreservationDecision = {
      id: `pres_${Date.now()}`,
      sessionId,
      preservedAt: Date.now(),
      preservationLevel: 'critical' as PreservationLevel,
      triggerUtilization: utilization,
      tokensPruned: 0,
      tokensPreserved: Math.ceil(JSON.stringify(markerRefs).length / 4),
      payload: markerRefs,
      rationale: `Preserved ${markers.length} decision markers via V-CE-020b`,
      witnessHash: markerRefs.map((m) => m.id).join(','),
    };

    await this.storage.preserve(decision);
  }

  toHandoffFormat(markers: DecisionMarker[]): string {
    if (markers.length === 0) {
      return '## Decision Markers\n\nNo markers preserved.\n';
    }

    const sections: string[] = ['## Decision Markers\n'];

    const byType: Record<string, DecisionMarker[]> = {};
    for (const m of markers) {
      if (!byType[m.type]) byType[m.type] = [];
      byType[m.type].push(m);
    }

    // Order: decision > hypothesis > task
    const typeOrder = ['decision', 'hypothesis', 'task', 'unknown'];
    for (const type of typeOrder) {
      if (byType[type]?.length) {
        sections.push(`\n### ${type.toUpperCase()} (${byType[type].length})\n`);
        for (const m of byType[type]) {
          const conf = m.confidence === 'certain' ? '[CERTAIN]' : m.confidence === 'probable' ? '[PROBABLE]' : '[TENTATIVE]';
          sections.push(`- ${conf} ${m.text.slice(0, 100)}${m.text.length > 100 ? '...' : ''}`);
        }
      }
    }

    return sections.join('\n');
  }

  async retrieveForSession(sessionId: string): Promise<DecisionMarker[]> {
    const decision = await this.storage.getLatestPreservation(sessionId);
    if (!decision) {
      return [];
    }

    // Convert MarkerRef[] back to DecisionMarker[]
    return decision.payload.map((ref) => ({
      id: ref.id,
      type: ref.type,
      text: ref.marker,
      timestamp: ref.preservedAt,
      author: 'agent',
      confidence: ref.type === 'decision' ? 'certain' : 'probable',
      dependencies: ref.dependencies,
      preservationRecommended: true,
      rationale: ref.rationale,
    }));
  }
}

// ============================================================================
// FACTORY
// ============================================================================
export function createDecisionPreservationBridge(storage?: PreservationStorage): DecisionPreservationBridge {
  return new DecisionPreservationBridgeImpl(storage);
}
