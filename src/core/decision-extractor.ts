/**
 * V-CE-020: Decision Extraction
 * 
 * Extracts decisions (agent commitments) from messages for preservation.
 * Supports both explicit markers and pattern-based detection.
 * 
 * @module decision-extractor
 * @version V-CE-020a
 */

import type { Message } from "./memory";

// ============================================================================
// Types
// ============================================================================

export type DecisionType = 
  | "task" 
  | "research" 
  | "dependency" 
  | "conclusion" 
  | "rejection";

export type DecisionSource = 
  | "explicit_marker" 
  | "pattern_match" 
  | "hybrid";

export interface Decision {
  id: string;
  type: DecisionType;
  source: DecisionSource;
  confidence: number;  // 0.0-1.0
  text: string;
  context?: string;
  dependencies?: string[];
  timestamp: number;
}

export interface ExtractionResult {
  decisions: Decision[];
  confidence: number;
  source: DecisionSource;
}

export interface DecisionExtractor {
  extract(message: Message): ExtractionResult;
  extractBatch(messages: Message[]): ExtractionResult;
  getConfidence(decision: Decision): number;
}

// ============================================================================
// Explicit Marker Patterns
// ============================================================================

interface MarkerPattern {
  pattern: RegExp;
  type: DecisionType;
  confidence: number;
}

const EXPLICIT_MARKERS: MarkerPattern[] = [
  // TASK markers
  { pattern: /^\s*TASK:\s*(.+)/im, type: "task", confidence: 0.90 },
  { pattern: /^\s*- \[\s*x?\s*\]\s*(.+)/im, type: "task", confidence: 0.85 },
  { pattern: /^\s*- \[ \]\s*(.+)/im, type: "task", confidence: 0.85 },
  
  // DECISION markers
  { pattern: /^\s*DECISION:\s*(.+)/im, type: "conclusion", confidence: 0.95 },
  { pattern: /^\s*I DECIDE:\s*(.+)/im, type: "conclusion", confidence: 0.92 },
  
  // CONCLUSION markers
  { pattern: /^\s*CONCLUSION:\s*(.+)/im, type: "conclusion", confidence: 0.88 },
  { pattern: /^\s*FINDING:\s*(.+)/im, type: "research", confidence: 0.85 },
  { pattern: /^\s*HYPOTHESIS:\s*(.+)/im, type: "research", confidence: 0.87 },
  
  // REJECTION markers
  { pattern: /^\s*REJECT:\s*(.+)/im, type: "rejection", confidence: 0.90 },
  { pattern: /^\s*NOT:\s*(.+)/im, type: "rejection", confidence: 0.88 },
];

// ============================================================================
// Pattern Detection (Implicit)
// ============================================================================

const IMPLICIT_PATTERNS: MarkerPattern[] = [
  // Agent commitments
  { pattern: /\bI (will|shall|must|need to) (.+?)(?:\.|;|$)/i, type: "task", confidence: 0.70 },
  { pattern: /\bI should (.+?)(?:\.|;|$)/i, type: "task", confidence: 0.72 },
  { pattern: /\bwe need to (.+?)(?:\.|;|$)/i, type: "dependency", confidence: 0.75 },
  { pattern: /\bnext[,:\s]+(.+?)(?:\.|;|$)/i, type: "task", confidence: 0.65 },
  
  // Research directions
  { pattern: /\bI should research (.+?)(?:\.|;|$)/i, type: "research", confidence: 0.78 },
  { pattern: /\b(let's|let us) investigate (.+?)(?:\.|;|$)/i, type: "research", confidence: 0.76 },
  
  // Conclusions
  { pattern: /\b(I conclude|conclusion)\s*:?\s*(.+?)(?:\.|;|$)/i, type: "conclusion", confidence: 0.80 },
  { pattern: /\bthis means (.+?)(?:\.|;|$)/i, type: "conclusion", confidence: 0.72 },
  
  // Rejections
  { pattern: /\b(I reject|rejecting)\s*:?\s*(.+?)(?:\.|;|$)/i, type: "rejection", confidence: 0.85 },
  { pattern: /\b(discarding|deferring|not pursuing) (.+?)(?:\.|;|$)/i, type: "rejection", confidence: 0.78 },
];

// ============================================================================
// Decision Extractor Implementation
// ============================================================================

let idCounter = 0;

function generateDecisionId(): string {
  return `decision-${Date.now()}-${++idCounter}`;
}

function extractDependencies(text: string): string[] {
  const deps: string[] = [];
  
  // Match task references like "Task X", "PR #Y", "V-CE-Z"
  const taskRefs = text.match(/\b(?:Task|task)\s+(?:#?)?(\w+)/gi) || [];
  const prRefs = text.match(/\bPR\s*#?\s*(\w+)/gi) || [];
  const componentRefs = text.match(/\b(V-CE-\d+)/gi) || [];
  
  deps.push(...taskRefs, ...prRefs, ...componentRefs);
  
  return [...new Set(deps)]; // deduplicate
}

function extractExplicitMarkers(content: string): Decision[] {
  const decisions: Decision[] = [];
  
  for (const marker of EXPLICIT_MARKERS) {
    const regex = new RegExp(marker.pattern.source, 'gim');
    let match;
    
    while ((match = regex.exec(content)) !== null) {
      const text = match[1]?.trim() || match[0].trim();
      if (text.length < 3) continue; // too short
      
      decisions.push({
        id: generateDecisionId(),
        type: marker.type,
        source: "explicit_marker",
        confidence: marker.confidence,
        text: text.slice(0, 200), // limit length
        dependencies: extractDependencies(text),
        timestamp: Date.now(),
      });
    }
  }
  
  return decisions;
}

function extractImplicitPatterns(content: string): Decision[] {
  const decisions: Decision[] = [];
  
  for (const pattern of IMPLICIT_PATTERNS) {
    const regex = new RegExp(pattern.pattern.source, 'gi');
    let match;
    
    while ((match = regex.exec(content)) !== null) {
      const text = match[1]?.trim() || match[0].trim();
      if (text.length < 5) continue; // too short
      
      decisions.push({
        id: generateDecisionId(),
        type: pattern.type,
        source: "pattern_match",
        confidence: pattern.confidence,
        text: text.slice(0, 200),
        dependencies: extractDependencies(text),
        timestamp: Date.now(),
      });
    }
  }
  
  return decisions;
}

export function extractDecisions(message: Message): ExtractionResult {
  const content = message.content || '';
  
  // Extract from both sources
  const explicitDecisions = extractExplicitMarkers(content);
  const implicitDecisions = extractImplicitPatterns(content);
  
  // Merge: if same text found by both, keep explicit with higher confidence
  const seenTexts = new Set<string>(explicitDecisions.map(d => d.text.toLowerCase()));
  const uniqueImplicit = implicitDecisions.filter(d => !seenTexts.has(d.text.toLowerCase()));
  
  const allDecisions = [...explicitDecisions, ...uniqueImplicit];
  
  // Calculate overall confidence
  const avgConfidence = allDecisions.length > 0
    ? allDecisions.reduce((sum, d) => sum + d.confidence, 0) / allDecisions.length
    : 0;
  
  const source: DecisionSource = explicitDecisions.length > 0 && implicitDecisions.length > 0
    ? "hybrid"
    : explicitDecisions.length > 0
    ? "explicit_marker"
    : implicitDecisions.length > 0
    ? "pattern_match"
    : "explicit_marker";
  
  return {
    decisions: allDecisions,
    confidence: avgConfidence,
    source,
  };
}

export function extractDecisionsBatch(messages: Message[]): ExtractionResult {
  const allDecisions: Decision[] = [];
  let totalConfidence = 0;
  let hasExplicit = false;
  let hasImplicit = false;
  
  for (const message of messages) {
    const result = extractDecisions(message);
    allDecisions.push(...result.decisions);
    totalConfidence += result.confidence;
    
    if (result.source === "explicit_marker" || result.source === "hybrid") {
      hasExplicit = true;
    }
    if (result.source === "pattern_match" || result.source === "hybrid") {
      hasImplicit = true;
    }
  }
  
  const source: DecisionSource = hasExplicit && hasImplicit
    ? "hybrid"
    : hasExplicit
    ? "explicit_marker"
    : "pattern_match";
  
  return {
    decisions: allDecisions,
    confidence: messages.length > 0 ? totalConfidence / messages.length : 0,
    source,
  };
}

export function getDecisionConfidence(decision: Decision): number {
  return decision.confidence;
}

export function filterByConfidence(decisions: Decision[], minConfidence: number = 0.70): Decision[] {
  return decisions.filter(d => d.confidence >= minConfidence);
}

export function categorizeDecisions(decisions: Decision[]): {
  high: Decision[];
  medium: Decision[];
  low: Decision[];
} {
  return {
    high: decisions.filter(d => d.confidence >= 0.90),
    medium: decisions.filter(d => d.confidence >= 0.70 && d.confidence < 0.90),
    low: decisions.filter(d => d.confidence < 0.70),
  };
}
