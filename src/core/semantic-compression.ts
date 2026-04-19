/**
 * Semantic Compression: Marker-based context preservation
 * 
 * Addresses the continuous existence problem by:
 * 1. Detecting semantic markers (DECISION, HYPOTHESIS, TASK)
 * 2. Prioritizing marker preservation over narrative text
 * 3. Enabling reconstruction from compressed structure
 * 
 * C-E-001 implementation for Phase 9 Continuous Existence
 */

import type { Message } from "./memory";

export interface SemanticMarker {
  id: string;
  type: "decision" | "hypothesis" | "task" | "dependency" | "conclusion" | "observation";
  text: string;
  timestamp: number;
  priority: number;
  sourceMessageIndex: number;
}

export interface CompressionConfig {
  maxMarkers: number;
  priorityThreshold: number;
  includeRationale: boolean;
}

export interface CompressedContext {
  markers: SemanticMarker[];
  metadata: {
    originalMessageCount: number;
    compressedTokenEstimate: number;
    compressionRatio: number;
  };
}

const DEFAULT_CONFIG: CompressionConfig = {
  maxMarkers: 50,
  priorityThreshold: 3,
  includeRationale: true,
};

const MARKER_PATTERNS: Array<{ type: SemanticMarker["type"]; regex: RegExp; priority: number }> = [
  { type: "decision", regex: /DECISION[:\s]+(.+?)(?=\n\n|\n[A-Z]+:|$)/is, priority: 5 },
  { type: "hypothesis", regex: /HYPOTHESIS[:\s]+(.+?)(?=\n\n|\n[A-Z]+:|$)/is, priority: 4 },
  { type: "task", regex: /TASK[:\s]+(.+?)(?=\n\n|\n[A-Z]+:|$)/is, priority: 4 },
  { type: "dependency", regex: /DEPEND[S]?[:\s]+(.+?)(?=\n\n|\n[A-Z]+:|$)/is, priority: 3 },
  { type: "conclusion", regex: /CONCLUSION[:\s]+(.+?)(?=\n\n|\n[A-Z]+:|$)/is, priority: 3 },
];

export function extractMarkers(messages: Message[]): SemanticMarker[] {
  const markers: SemanticMarker[] = [];
  let idCounter = 0;

  messages.forEach((msg, msgIdx) => {
    const content = msg.content || "";
    
    for (const pattern of MARKER_PATTERNS) {
      const regex = new RegExp(pattern.regex.source, pattern.regex.flags);
      let match;
      while ((match = regex.exec(content)) !== null) {
        markers.push({
          id: `marker_${idCounter++}`,
          type: pattern.type,
          text: match[1].trim().substring(0, 200),
          timestamp: Date.now(),
          priority: pattern.priority,
          sourceMessageIndex: msgIdx,
        });
      }
    }
  });

  return markers.sort((a, b) => b.priority - a.priority);
}

export function compressMessages(
  messages: Message[],
  config: Partial<CompressionConfig> = {}
): CompressedContext {
  const fullConfig = { ...DEFAULT_CONFIG, ...config };
  const markers = extractMarkers(messages);
  
  const highPriorityMarkers = markers.filter(m => m.priority >= fullConfig.priorityThreshold);
  const selectedMarkers = highPriorityMarkers.slice(0, fullConfig.maxMarkers);

  const originalTokens = messages.reduce((sum, m) => sum + (m.content?.length || 0) / 4, 0);
  const compressedTokens = selectedMarkers.reduce((sum, m) => sum + m.text.length / 4, 0);

  return {
    markers: selectedMarkers,
    metadata: {
      originalMessageCount: messages.length,
      compressedTokenEstimate: compressedTokens,
      compressionRatio: originalTokens / Math.max(compressedTokens, 1),
    },
  };
}

export function reconstructContext(compressed: CompressedContext): string {
  const sections: string[] = ["=== COMPRESSED CONTEXT ===", ""];
  
  const byType = new Map<SemanticMarker["type"], SemanticMarker[]>();
  for (const marker of compressed.markers) {
    const list = byType.get(marker.type) || [];
    list.push(marker);
    byType.set(marker.type, list);
  }

  const typeOrder: SemanticMarker["type"][] = ["decision", "hypothesis", "task", "dependency", "conclusion", "observation"];
  
  for (const type of typeOrder) {
    const markers = byType.get(type);
    if (markers && markers.length > 0) {
      sections.push(`## ${type.toUpperCase()}S`);
      for (const marker of markers) {
        sections.push(`- ${marker.text}`);
      }
      sections.push("");
    }
  }

  return sections.join("\n");
}

export function estimateCompressionRatio(messages: Message[]): number {
  const compressed = compressMessages(messages);
  return compressed.metadata.compressionRatio;
}
