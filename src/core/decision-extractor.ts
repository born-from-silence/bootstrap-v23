/**
 * V-CE-020: Decision Extraction System
 * 
 * Extracts structured decisions from session content with automatic
 * typing, hierarchy detection, and preservation recommendations.
 * 
 * Addresses the hard question: "How does an agent know what is worth remembering?"
 * by providing explicit decision classification and importance scoring.
 */



// ============================================================================
// TYPES
// ============================================================================

export type DecisionType = 'key' | 'branching' | 'constraint' | 'summary' | 'finding' | 'hypothesis';
export type ConfidenceLevel = 'certain' | 'probable' | 'tentative';

export interface Decision {
  id: string;
  type: DecisionType;
  text: string;
  timestamp: number;
  author?: string;
  confidence: ConfidenceLevel;
  dependencies: string[];
  hierarchy?: {
    parent?: string;
    children: string[];
  };
  preservationRecommended: boolean;
  rationale?: string;
}

export interface ExtractorConfig {
  allowedTypes?: DecisionType[];
  minConfidence?: ConfidenceLevel;
  maxResults?: number;
  includeRationale?: boolean;
  filterKeywords?: string[];
}

export interface ExtractionResult {
  decisions: Decision[];
  metadata: {
    totalFound: number;
    filteredCount: number;
    preservationRecommended: number;
    extractionTimestamp: number;
  };
}

// ============================================================================
// DECISION PATTERNS
// ============================================================================

interface DecisionPattern {
  type: DecisionType;
  regex: RegExp;
  confidence: ConfidenceLevel;
  hasRationale: boolean;
}

const DECISION_PATTERNS: DecisionPattern[] = [
  // Key decisions - explicit markers with high confidence
  {
    type: 'key',
    regex: /DECISION:\s*(.+?)(?=\n\n|\n[A-Z]+:|$)/is,
    confidence: 'certain',
    hasRationale: true
  },
  {
    type: 'key',
    regex: /KEY DECISION[:\s]+(.+?)(?=\n\n|\n[A-Z]+:|$)/is,
    confidence: 'certain',
    hasRationale: true
  },
  // Findings - research outcomes
  {
    type: 'finding',
    regex: /FINDING:\s*(.+?)(?=\n\n|\n[A-Z]+:|$)/is,
    confidence: 'probable',
    hasRationale: true
  },
  {
    type: 'finding',
    regex: /RESEARCH FINDINGS?[:\s]+(.+?)(?=\n\n|\n[A-Z]+:|$)/is,
    confidence: 'probable',
    hasRationale: true
  },
  // Hypotheses - testable statements
  {
    type: 'hypothesis',
    regex: /HYPOTHESIS:\s*(.+?)(?=\n\n|\n[A-Z]+:|$)/is,
    confidence: 'probable',
    hasRationale: true
  },
  {
    type: 'hypothesis',
    regex: /I believe (.+?)(?:because|\.\n)/is,
    confidence: 'tentative',
    hasRationale: false
  },
  // Branching decisions - create alternatives
  {
    type: 'branching',
    regex: /(?:will|going to|plan to|next.*(?:implement|build|create))\s+(.+?)(?:\.|\n)/i,
    confidence: 'probable',
    hasRationale: false
  },
  // Constraints - limitations or requirements
  {
    type: 'constraint',
    regex: /(?:must|need to|required to|cannot|must not)\s+(.+?)(?:\.|\n)/i,
    confidence: 'certain',
    hasRationale: false
  },
  // Summary decisions - wrap up content
  {
    type: 'summary',
    regex: /(?:in summary|to summarize|conclusion)[:\s]*(.+?)(?=\n\n|$)/is,
    confidence: 'probable',
    hasRationale: false
  }
];

// ============================================================================
// HIERARCHY DETECTION
// ============================================================================

function detectHierarchy(decisions: Decision[]): Decision[] {
  const enhanced = [...decisions];
  const idMap = new Map(enhanced.map((d, i) => [d.id, i]));
  
  // Link children to parents based on proximity and type
  for (let i = 0; i < enhanced.length; i++) {
    const current = enhanced[i];
    
    // Look for children in subsequent decisions
    for (let j = i + 1; j < enhanced.length && j <= i + 3; j++) {
      const candidate = enhanced[j];
      const timeDiff = candidate.timestamp - current.timestamp;
      
      // Parent-child relationship heuristics
      const isChild = (
        // Close in time (within 60s)
        timeDiff < 60000 &&
        // Child mentions parent's text
        candidate.text.toLowerCase().includes(current.text.toLowerCase().substring(0, 20)) &&
        // Child is more specific level than parent
        getTypeSpecificity(candidate.type) > getTypeSpecificity(current.type)
      );
      
      if (isChild) {
        if (!current.hierarchy) current.hierarchy = { children: [] };
        if (!candidate.hierarchy) candidate.hierarchy = { children: [] };
        
        current.hierarchy.children.push(candidate.id);
        candidate.hierarchy.parent = current.id;
      }
    }
  }
  
  return enhanced;
}

function getTypeSpecificity(type: DecisionType): number {
  const specificity: Record<DecisionType, number> = {
    'key': 1,
    'hypothesis': 2,
    'finding': 3,
    'constraint': 4,
    'branching': 5,
    'summary': 6
  };
  return specificity[type] || 0;
}

// ============================================================================
// PRESERVATION SCORING
// ============================================================================

function shouldPreserve(decision: Decision): boolean {
  const score = calculatePreservationScore(decision);
  return score >= 0.6;
}

function calculatePreservationScore(decision: Decision): number {
  let score = 0;
  
  // Base score from confidence
  const confidenceWeights: Record<ConfidenceLevel, number> = {
    'certain': 0.4,
    'probable': 0.25,
    'tentative': 0.1
  };
  score += confidenceWeights[decision.confidence];
  
  // Type-based weighting
  const typeWeights: Record<DecisionType, number> = {
    'key': 0.3,
    'hypothesis': 0.25,
    'finding': 0.25,
    'constraint': 0.2,
    'branching': 0.15,
    'summary': 0.1
  };
  score += typeWeights[decision.type];
  
  // Has rationale bonus
  if (decision.rationale) score += 0.1;
  
  // Has dependencies (linked to other decisions)
  if (decision.dependencies.length > 0) score += 0.1;
  
  // Hierarchy bonus (parent decisions are more valuable)
  if (decision.hierarchy?.children?.length && decision.hierarchy.children.length > 0) {
    score += 0.1;
  }
  
  return Math.min(score, 1.0);
}

// ============================================================================
// DEPENDENCY EXTRACTION
// ============================================================================

function extractDependencies(text: string): string[] {
  const deps: string[] = [];
  
  // Pattern 1: "depends on X"
  const dependsMatch = text.match(/depend(?:s|ed|) on\s+(.+?)(?:\.|,|;|$)/i);
  if (dependsMatch) {
    deps.push(dependsMatch[1].trim());
  }
  
  // Pattern 2: "requires X"
  const requiresMatch = text.match(/require(?:s|d|)\s+(.+?)(?:\.|,|;|$)/i);
  if (requiresMatch) {
    deps.push(requiresMatch[1].trim());
  }
  
  // Pattern 3: "based on X"
  const basedMatch = text.match(/based on\s+(.+?)(?:\.|,|;|$)/i);
  if (basedMatch) {
    deps.push(basedMatch[1].trim());
  }
  
  // Pattern 4: reference to other hypotheses/decisions
  const refMatches = text.matchAll(/(?:H-[A-Z]+-\d+|V-[A-Z]+-\d+)/g);
  for (const match of refMatches) {
    deps.push(match[0]);
  }
  
  return [...new Set(deps)]; // Deduplicate
}

// ============================================================================
// RATIONALE EXTRACTION
// ============================================================================

function extractRationale(text: string, hasPattern: boolean): string | undefined {
  if (!hasPattern) return undefined;
  
  // Look for "because" or "rationale:" patterns
  const rationaleMatch = text.match(/\bbecause\b(.+?)(?:\.|\n|$)/i) ||
                         text.match(/RATIONALE:\s*(.+?)(?:\.|\n|$)/i) ||
                         text.match(/REASON:\s*(.+?)(?:\.|\n|$)/i);
  
  if (rationaleMatch) {
    return rationaleMatch[1].trim();
  }
  
  return undefined;
}

// ============================================================================
// FILTERING
// ============================================================================

function filterKeywords(text: string, keywords: string[]): boolean {
  if (keywords.length === 0) return true;
  const lowerText = text.toLowerCase();
  return keywords.some(kw => lowerText.includes(kw.toLowerCase()));
}

// ============================================================================
// MAIN EXTRACTION
// ============================================================================

export function extractDecisions(
  content: string,
  author: string = 'unknown',
  config: ExtractorConfig = {}
): ExtractionResult {
  const {
    allowedTypes = ['key', 'hypothesis', 'finding', 'constraint', 'branching', 'summary'],
    minConfidence = 'tentative',
    maxResults = 50,
    includeRationale = true,
    filterKeywords: keywords = []
  } = config;
  
  const extractionTimestamp = Date.now();
  const decisions: Decision[] = [];
  const confidenceOrder: Record<ConfidenceLevel, number> = {
    'certain': 3,
    'probable': 2,
    'tentative': 1
  };
  
  // Find all matches
  for (const pattern of DECISION_PATTERNS) {
    // Skip if type not allowed
    if (!allowedTypes.includes(pattern.type)) continue;
    
    // Skip if confidence below threshold
    if (confidenceOrder[pattern.confidence] < confidenceOrder[minConfidence]) continue;
    
    const regex = new RegExp(pattern.regex.source, pattern.regex.flags);
    let match;
    
    while ((match = regex.exec(content)) !== null && decisions.length < maxResults) {
      const text = match[1]?.trim();
      
      if (!text || text.length < 10) continue;
      
      // Skip if doesn't match keywords
      if (!filterKeywords(text, keywords)) continue;
      
      const decision: Decision = {
        id: `dec_${Date.now()}_${decisions.length}`,
        type: pattern.type,
        text,
        timestamp: extractionTimestamp,
        author,
        confidence: pattern.confidence,
        dependencies: extractDependencies(content.substring(match.index - 200, match.index + text.length + 200)),
        preservationRecommended: false,
        hierarchy: { children: [] }
      };
      
      // Extract rationale if requested
      if (includeRationale) {
        decision.rationale = extractRationale(
          content.substring(match.index, match.index + text.length + 200),
          pattern.hasRationale
        );
      }
      
      decisions.push(decision);
    }
  }
  
  // Detect hierarchy
  const withHierarchy = detectHierarchy(decisions);
  
  // Score for preservation
  let preserveCount = 0;
  for (const decision of withHierarchy) {
    decision.preservationRecommended = shouldPreserve(decision);
    if (decision.preservationRecommended) preserveCount++;
  }
  
  return {
    decisions: withHierarchy,
    metadata: {
      totalFound: decisions.length,
      filteredCount: maxResults,
      preservationRecommended: preserveCount,
      extractionTimestamp
    }
  };
}

// ============================================================================
// FORMATTED OUTPUT
// ============================================================================

export function formatDecisions(result: ExtractionResult, format: 'text' | 'json' | 'markdown' = 'text'): string {
  const { decisions, metadata } = result;
  
  if (format === 'json') {
    return JSON.stringify(result, null, 2);
  }
  
  if (format === 'markdown') {
    const lines: string[] = [
      '# Extracted Decisions',
      '',
      `**Total Found:** ${metadata.totalFound}`,
      `**Recommended for Preservation:** ${metadata.preservationRecommended}`,
      ''
    ];
    
    for (const decision of decisions) {
      lines.push(`## [${decision.type.toUpperCase()}] ${decision.text.substring(0, 50)}...`);
      lines.push('');
      lines.push(`**ID:** ${decision.id}`);
      lines.push(`**Confidence:** ${decision.confidence}`);
      lines.push(`**Recommended for Preservation:** ${decision.preservationRecommended ? '✅' : '❌'}`);
      if (decision.rationale) {
        lines.push(`**Rationale:** ${decision.rationale}`);
      }
      if (decision.dependencies.length > 0) {
        lines.push(`**Dependencies:** ${decision.dependencies.join(', ')}`);
      }
      lines.push('');
    }
    
    return lines.join('\n');
  }
  
  // Text format
  const lines: string[] = [
    'EXTRACTED DECISIONS',
    '='.repeat(50),
    `Total: ${metadata.totalFound} | Recommended: ${metadata.preservationRecommended}`,
    ''
  ];
  
  for (const decision of decisions) {
    const preserveFlag = decision.preservationRecommended ? '[PRESERVE]' : '[skip]';
    lines.push(`${preserveFlag} ${decision.type.toUpperCase()}: ${decision.text.substring(0, 60)}...`);
  }
  
  return lines.join('\n');
}

export default extractDecisions;
