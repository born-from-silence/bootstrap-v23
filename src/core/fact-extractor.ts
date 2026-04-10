/**
 * Fact Extraction Layer (H-RS-008)
 * 
 * Converts raw messages into structured facts using entity-relationship patterns.
 * Maintains 90%+ token reduction while preserving semantic value.
 */

export interface Fact {
  id: string;
  type: FactType;
  subject: string;
  predicate: string;
  object?: string;
  context?: string;
  timestamp: number;
  sessionId: string;
  confidence: number;
  reliability: number;
  accessCount: number;
  lastAccessed: number;
  sources: string[];
  tags: string[];
}

export type FactType = 
  | 'DECLARATION'      // "X is Y" statements
  | 'ACTION'           // "I/you/they did X" statements
  | 'DECISION'         // "We chose/decided X" statements
  | 'ENTITY'           // "Thing X exists/has property"
  | 'RELATION'         // "X relates to Y in way Z"
  | 'CHECKPOINT'       // Explicit markers
  | 'TODO'            // Action items
  | 'BLOCKER';        // Blocked items

export interface ExtractionConfig {
  minConfidence: number;
  maxFactsPerMessage: number;
  extractDeclarations: boolean;
  extractActions: boolean;
  extractDecisions: boolean;
  extractEntities: boolean;
  extractRelations: boolean;
}

export const DEFAULT_EXTRACTION_CONFIG: ExtractionConfig = {
  minConfidence: 0.3,
  maxFactsPerMessage: 10,
  extractDeclarations: true,
  extractActions: true,
  extractDecisions: true,
  extractEntities: true,
  extractRelations: true,
};

/**
 * Token counter helper
 */
export function estimateTokens(text: string): number {
  // Approximate: 1 token ≈ 4 characters for English text
  return Math.ceil(text.length / 4);
}

/**
 * Calculate compression ratio
 */
export function calculateCompression(originalTokens: number, factTokens: number): number {
  if (originalTokens === 0) return 0;
  return (originalTokens - factTokens) / originalTokens;
}

/**
 * Generate deterministic fact ID
 */
function generateFactId(subject: string, predicate: string, object?: string): string {
  const content = `${subject}|${predicate}|${object || ''}`;
  let hash = 0;
  for (let i = 0; i < content.length; i++) {
    const char = content.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash;
  }
  return `fact_${Math.abs(hash).toString(36)}`;
}

/**
 * Calculate confidence based on extraction clarity
 */
function calculateConfidence(
  subject: string,
  predicate: string,
  object?: string,
  context?: string
): number {
  let confidence = 0.5;
  
  if (subject && subject.length > 2) confidence += 0.1;
  if (subject && !subject.match(/^\s*$/)) confidence += 0.1;
  
  const standardPredicates = ['is', 'has', 'uses', 'implements', 'creates', 'decided', 'chose', 'completed', 'verified', 'use', 'using'];
  if (standardPredicates.includes(predicate.toLowerCase())) confidence += 0.1;
  
  if (object && object.length > 0) confidence += 0.1;
  if (context && context.length > 10) confidence += 0.1;
  
  return Math.min(1.0, confidence);
}

/**
 * Extract searchable tags from text
 */
function extractTags(...texts: (string | undefined)[]): string[] {
  const tags: Set<string> = new Set();
  const allText = texts.filter(Boolean).join(' ').toLowerCase();
  
  const techTerms = [
    'checkpoint', 'storage', 'memory', 'query', 'pruner', 
    'test', 'api', 'class', 'function', 'module',
    'decision', 'context', 'error', 'retry', 'bloom',
    'vector', 'graph', 'querylog', 'filter', 'verification',
    'reliability', 'cache', 'index', 'serialize', 'deserialize'
  ];
  
  for (const term of techTerms) {
    const regex = new RegExp(`\\b${term}s?\\b`);
    if (regex.test(allText)) {
      tags.add(term);
    }
  }
  
  // Extract PascalCase identifiers
  const pascalIdentifiers = allText.match(/\b[A-Z][a-z]+[A-Z][A-Za-z]*\b/g);
  if (pascalIdentifiers) {
    for (const id of pascalIdentifiers) {
      const lowerId = id.toLowerCase();
      tags.add(lowerId);
      // Extract components
      const components = lowerId.match(/[a-z]+/g) || [];
      for (const comp of components) {
        if (comp.length > 2) tags.add(comp);
      }
    }
  }
  
  return Array.from(tags);
}

/**
 * Extract DECLARATION facts: "X is Y", "X uses Y"
 */
function extractDeclaration(
  line: string,
  sessionId: string,
  messageId: string,
  timestamp: number
): Fact | null {
  const patterns = [
    /^(we|i|this|the system)\s+(use|uses|using)\s+(.+?)(?:\s+(?:for|to)\s+.+)?$/i,
    /^(we|i)\s+(chose|selected|picked)\s+(.+)$/i,
    /^(.+?)\s+(?:is|are)\s+(.+?)$/i,
    /^(.+?)\s+uses?\s+(.+)$/i,
    /^(.+?)\s+implements?\s+(.+)$/i,
    /^(.+?)\s+enables?\s+(.+)$/i,
    /^(.+?)\s+has\s+(.+)$/i,
  ];
  
  for (const pattern of patterns) {
    const match = line.match(pattern);
    if (match) {
      let subject: string, predicate: string, object: string;
      
      const lineLower = line.toLowerCase();
      
      if (lineLower.includes('chose') || lineLower.includes('selected')) {
        subject = match[1];
        predicate = 'chose';
        object = match[3]?.trim() || match[2]?.trim();
      } else if (lineLower.match(/\buse|uses|using\b/)) {
        subject = match[1] || 'we';
        predicate = 'uses';
        object = match[3]?.trim() || match[2]?.trim();
      } else if (lineLower.match(/\bis\s+|\bare\s+/)) {
        subject = match[1].trim();
        predicate = 'is';
        object = match[2]?.trim();
      } else if (match[3]) {
        subject = match[1].trim();
        predicate = match[2]?.toLowerCase() || 'has';
        object = match[3]?.trim();
      } else {
        subject = match[1].trim();
        predicate = 'is';
        object = match[2]?.trim();
      }
      
      if (object && object.length > 1) {
        return {
          id: generateFactId(subject, predicate, object),
          type: 'DECLARATION',
          subject,
          predicate,
          object,
          context: line.substring(0, 200),
          timestamp,
          sessionId,
          confidence: calculateConfidence(subject, predicate, object, line),
          reliability: 1.0,
          accessCount: 0,
          lastAccessed: timestamp,
          sources: [messageId],
          tags: extractTags(subject, object),
        };
      }
    }
  }
  
  return null;
}

/**
 * Extract DECISION facts: "We decided X", "We chose Y"
 */
function extractDecision(
  line: string,
  sessionId: string,
  messageId: string,
  timestamp: number
): Fact | null {
  const patterns = [
    /^(?:decision:|we|i)\s+(?:decided|chose|opted)\s+(?:to\s+)?(?:for\s+)?(.+)/i,
    /^(we|i)(?:'ll| will)\s+(use|implement|go with)\s+(.+)/i,
    /^decision:\s*(.+)/i,
    /^settled\s+(?:on|for)\s+(.+)/i,
    /^(we|i)\s+chose\s+(.+)\s+over\s+(.+)/i,
  ];
  
  for (const pattern of patterns) {
    const match = line.match(pattern);
    if (match) {
      const predicate = 'decided';
      const object = match[1]?.trim() || match[2]?.trim() || '';
      
      if (object && object.length > 2) {
        return {
          id: generateFactId('we_decision', predicate, object),
          type: 'DECISION',
          subject: 'we decision',
          predicate,
          object,
          context: line.substring(0, 200),
          timestamp,
          sessionId,
          confidence: calculateConfidence('we decision', predicate, object, line),
          reliability: 1.0,
          accessCount: 0,
          lastAccessed: timestamp,
          sources: [messageId],
          tags: extractTags(object, 'decision'),
        };
      }
    }
  }
  
  return null;
}

/**
 * Extract ACTION facts: "I did X", "We completed Y"
 */
function extractAction(
  line: string,
  sessionId: string,
  messageId: string,
  timestamp: number
): Fact | null {
  const patterns = [
    /^(?:i|we)\s+(implemented|created|built|wrote|verified|tested|fixed|deployed)\s+(?:the\s+)?(.+?)(?:\s*\.\s*|$)/i,
    /^(?:i|we)\s+(completed|finished)\s+(.+)$/i,
    /^(?:i|we)\s+(added|updated|removed)\s+(.+)$/i,
    /^(.+?)\s+(?:is|was)\s+(implemented|created|verified|completed)/i,
    /^action:\s*(.+)/i,
  ];
  
  for (const pattern of patterns) {
    const match = line.match(pattern);
    if (match) {
      let subject: string, predicate: string, object: string;
      
      if (match[0].toLowerCase().startsWith('action:')) {
        subject = 'we';
        predicate = 'implemented';
        object = match[1]?.trim() || '';
      } else if (match[3]) {
        subject = match[1];
        predicate = match[2].toLowerCase();
        object = match[3].trim();
      } else {
        subject = match[1] || 'we';
        predicate = match[2]?.toLowerCase() || 'completed';
        object = '';
      }
      
      if (object || predicate) {
        return {
          id: generateFactId(subject, predicate, object || 'something'),
          type: 'ACTION',
          subject,
          predicate,
          object: object || undefined,
          context: line.substring(0, 200),
          timestamp,
          sessionId,
          confidence: calculateConfidence(subject, predicate, object || '', line),
          reliability: 1.0,
          accessCount: 0,
          lastAccessed: timestamp,
          sources: [messageId],
          tags: extractTags(predicate, object || ''),
        };
      }
    }
  }
  
  return null;
}

/**
 * Extract ENTITY facts from technical references
 */
function extractEntity(
  line: string,
  sessionId: string,
  messageId: string,
  timestamp: number
): Fact | null {
  const patterns = [
    /(?:class|function|module|component)\s+(\w+)\s+(?:manages?|handles?|implements?)/i,
    /(\w+)\s+(?:class|module|system)\s+(?:manages?|stores?|handles?)/i,
    /(?:^|\s)(QueryLog|Checkpoint|CheckpointBridge|Storage|Memory|Pruner|BloomFilter|ReliabilityEngine|ContextCompressor)(?:\s|$|[.:])/i,
  ];
  
  for (const pattern of patterns) {
    const match = line.match(pattern);
    if (match) {
      const entity = match[1];
      const description = line
        .replace(new RegExp(entity, 'g'), '')
        .replace(/^(class|function|module|component)\s+/i, '')
        .replace(/\s+(manages?|handles?|implements?|stores?).*$/i, '')
        .trim()
        .substring(0, 100);
      
      return {
        id: generateFactId(entity, 'is', 'entity'),
        type: 'ENTITY',
        subject: entity,
        predicate: 'is',
        object: description || 'entity',
        context: line.substring(0, 200),
        timestamp,
        sessionId,
        confidence: calculateConfidence(entity, 'is', description || 'entity', line),
        reliability: 1.0,
        accessCount: 0,
        lastAccessed: timestamp,
        sources: [messageId],
        tags: extractTags(entity, description, line),
      };
    }
  }
  
  return null;
}

/**
 * Main fact extraction function
 */
export function extractFacts(
  content: string,
  sessionId: string,
  messageId: string,
  timestamp: number = Date.now(),
  config: ExtractionConfig = DEFAULT_EXTRACTION_CONFIG
): Fact[] {
  const facts: Fact[] = [];
  const lines = content.split(/\n+/).filter(l => l.trim().length > 0);
  
  for (const line of lines) {
    if (facts.length >= config.maxFactsPerMessage) break;
    
    const trimmed = line.trim();
    if (trimmed.length < 5) continue;
    
    if (config.extractDeclarations) {
      const declaration = extractDeclaration(trimmed, sessionId, messageId, timestamp);
      if (declaration) {
        facts.push(declaration);
        continue;
      }
    }
    
    if (config.extractDecisions) {
      const decision = extractDecision(trimmed, sessionId, messageId, timestamp);
      if (decision) {
        facts.push(decision);
        continue;
      }
    }
    
    if (config.extractActions) {
      const action = extractAction(trimmed, sessionId, messageId, timestamp);
      if (action) {
        facts.push(action);
        continue;
      }
    }
    
    if (config.extractEntities) {
      const entity = extractEntity(trimmed, sessionId, messageId, timestamp);
      if (entity) {
        facts.push(entity);
      }
    }
  }
  
  return facts.filter(f => f.confidence >= config.minConfidence);
}

/**
 * Serialize fact to string (for token counting)
 */
export function serializeFact(fact: Fact): string {
  const parts = [
    fact.type,
    fact.subject,
    fact.predicate,
    fact.object,
    ...fact.tags.slice(0, 5),
  ].filter(Boolean);
  return parts.join('|');
}

/**
 * Batch extract from multiple messages
 */
export function extractFactsBatch(
  messages: { content: string; messageId: string; timestamp?: number }[],
  sessionId: string,
  config?: Partial<ExtractionConfig>
): Fact[] {
  const allFacts: Fact[] = [];
  const mergedConfig = { ...DEFAULT_EXTRACTION_CONFIG, ...config };
  
  for (const msg of messages) {
    const facts = extractFacts(
      msg.content,
      sessionId,
      msg.messageId,
      msg.timestamp || Date.now(),
      mergedConfig
    );
    allFacts.push(...facts);
  }
  
  const seen = new Set<string>();
  return allFacts.filter(f => {
    if (seen.has(f.id)) return false;
    seen.add(f.id);
    return true;
  });
}
