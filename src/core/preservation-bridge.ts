/**
 * Preservation Bridge — v23a (M8.2) ↔ v23b (V-CE-015) Interface Adapter
 * 
 * Bridges the semantic preservation format (M8.2) with the storage format
 * (V-CE-015). Enables bidirectional conversion with loss tracking.
 * 
 * V-BRIDGE-001 through V-BRIDGE-004: See preservation-bridge.test.ts
 */

import * as fs from "fs";
import * as path from "path";

// ============================================================================
// v23a M8.2 Types (imported inline to avoid circular deps)
// ============================================================================

export type PreservationType = 'task' | 'decision' | 'hypothesis' | 'finding' | 'conclusion';

export interface RationaleDependency {
  targetRationaleId: string;
  relationship: 'depends_on' | 'supports' | 'contradicts' | 'extends';
  strength?: number; // 0-1, default 1.0
}

export interface RationaleChain {
  originalSource: string;
  extractionMethod: string;
  confidence: number;
  derivedAt: number;
}

export interface PreservedRationale {
  id: string;
  type: PreservationType;
  marker: string;
  summary: string;
  dependencies: RationaleDependency[];
  preservedAt: number;
  preservationDepth: number; // 1 = top-level, >1 = nested
  rationaleChain?: RationaleChain;
}

// ============================================================================
// v23b V-CE-015 Types (imported inline to avoid circular deps)
// ============================================================================

export type MarkerType = "decision" | "hypothesis" | "task" | "dependency" | "conclusion" | "unknown";

export interface MarkerRef {
  id: string;
  type: MarkerType;
  marker: string;
  summary: string;
  dependencies: string[]; // Just IDs, not full objects
  preservedAt: number;
  rationale: string; // JSON-serialized or summary
}

// ============================================================================
// Bridge Types
// ============================================================================

export interface StorageRationale {
  markers: MarkerRef[];
  lossyFields: string[];
  originalCount: number;
  reconstructedCount: number;
}

export interface BridgeConversionResult {
  success: boolean;
  data: StorageRationale;
  lossyFields: string[];
  warnings: string[];
}

export interface BridgeConfig {
  logLossyConversions: boolean;
  preserveDepthLimit: number; // Max depth to preserve
}

const DEFAULT_CONFIG: BridgeConfig = {
  logLossyConversions: true,
  preserveDepthLimit: 2,
};

// ============================================================================
// Type Mapping
// ============================================================================

const TYPE_MAP_V23A_TO_V23B: Record<PreservationType, MarkerType> = {
  'task': 'task',
  'decision': 'decision',
  'hypothesis': 'hypothesis',
  'finding': 'conclusion',
  'conclusion': 'conclusion',
};

const TYPE_MAP_V23B_TO_V23A: Record<MarkerType, PreservationType> = {
  'task': 'task',
  'decision': 'decision',
  'hypothesis': 'hypothesis',
  'conclusion': 'finding',
  'dependency': 'decision', // Default mapping
  'unknown': 'decision',
};

// ============================================================================
// Helper Functions
// ============================================================================

/**
 * Serialize rationale chain to JSON string
 */
function serializeRationaleChain(chain: RationaleChain | undefined): string {
  if (!chain) {
    return '{}';
  }
  return JSON.stringify(chain);
}

/**
 * Parse rationale chain from JSON string
 */
function parseRationaleChain(rationaleStr: string): RationaleChain | undefined {
  if (!rationaleStr || rationaleStr === '{}') {
    return undefined;
  }
  try {
    const parsed = JSON.parse(rationaleStr);
    if (parsed && typeof parsed === 'object') {
      return parsed as RationaleChain;
    }
  } catch {
    // Invalid JSON, treat as summary
  }
  return undefined;
}

/**
 * Extract dependency IDs from full dependency objects
 */
function extractDependencyIds(dependencies: RationaleDependency[]): string[] {
  return dependencies.map(d => d.targetRationaleId);
}

/**
 * Create default dependency objects from IDs
 */
function hydrateDependencies(ids: string[]): RationaleDependency[] {
  return ids.map(id => ({
    targetRationaleId: id,
    relationship: 'depends_on' as const,
    strength: 1.0,
  }));
}

/**
 * Check if conversion will be lossy
 */
function checkLossiness(
  rationale: PreservedRationale[],
  config: BridgeConfig
): string[] {
  const lossyFields: string[] = [];
  
  for (const r of rationale) {
    // Depth > limit is lossy
    if (r.preservationDepth > config.preserveDepthLimit) {
      lossyFields.push(`depth:${r.id}`);
    }
    // Chain serialization is lossy (full structure → string)
    if (r.rationaleChain) {
      lossyFields.push(`rationaleChain:${r.id}`);
    }
    // Dependency details are lossy (only IDs preserved)
    if (r.dependencies.some(d => d.relationship !== 'depends_on' || d.strength !== undefined)) {
      lossyFields.push(`dependencyDetails:${r.id}`);
    }
  }
  
  return lossyFields;
}

// ============================================================================
// Main Bridge Functions
// ============================================================================

/**
 * Convert v23a PreservedRationale[] to v23b StorageRationale
 * 
 * V-BRIDGE-001: Converts rich rationale to storage format
 */
export function toStorageFormat(
  rationale: PreservedRationale[],
  config: Partial<BridgeConfig> = {}
): BridgeConversionResult {
  const fullConfig = { ...DEFAULT_CONFIG, ...config };
  const lossyFields: string[] = [];
  const warnings: string[] = [];
  
  // Check for lossy conversions
  const preLossyFields = checkLossiness(rationale, fullConfig);
  if (preLossyFields.length > 0) {
    lossyFields.push(...preLossyFields);
    if (fullConfig.logLossyConversions) {
      warnings.push(`Lossy conversion detected: ${preLossyFields.length} fields`);
    }
  }
  
  // Convert each rationale entry
  const markers: MarkerRef[] = rationale.map(r => {
    // Map type
    const mappedType = TYPE_MAP_V23A_TO_V23B[r.type];
    if (!mappedType) {
      warnings.push(`Unknown type '${r.type}' for rationale ${r.id}, defaulting to 'unknown'`);
    }
    
    // Handle depth limit
    if (r.preservationDepth > fullConfig.preserveDepthLimit) {
      warnings.push(`Rationale ${r.id}: depth ${r.preservationDepth} exceeds limit ${fullConfig.preserveDepthLimit}`);
    }
    
    // Serialize chain if present
    const rationaleStr = r.rationaleChain 
      ? serializeRationaleChain(r.rationaleChain)
      : r.summary;
    
    // Build marker ref
    const markerRef: MarkerRef = {
      id: r.id,
      type: mappedType || 'unknown',
      marker: r.marker,
      summary: r.summary,
      dependencies: extractDependencyIds(r.dependencies),
      preservedAt: r.preservedAt,
      rationale: rationaleStr,
    };
    
    return markerRef;
  });
  
  return {
    success: true,
    data: {
      markers,
      lossyFields,
      originalCount: rationale.length,
      reconstructedCount: markers.length,
    },
    lossyFields,
    warnings,
  };
}

/**
 * Convert v23b StorageRationale to v23a PreservedRationale[]
 * 
 * V-BRIDGE-002: Hydrates storage format to full rationale
 * Note: Some fields are defaulted (depth=1, relationship='depends_on')
 */
export function fromStorageFormat(
  storage: StorageRationale,
  config: Partial<BridgeConfig> = {}
): BridgeConversionResult {
  const fullConfig = { ...DEFAULT_CONFIG, ...config };
  const lossyFields: string[] = [...storage.lossyFields]; // Carry forward
  const warnings: string[] = [];
  
  // Hydrate each marker
  const rationale: PreservedRationale[] = storage.markers.map(m => {
    // Map type back
    const mappedType = TYPE_MAP_V23B_TO_V23A[m.type];
    if (!mappedType) {
      warnings.push(`Unknown marker type '${m.type}' for ${m.id}, defaulting to 'decision'`);
    }
    
    // Parse rationale chain if possible
    const rationaleChain = parseRationaleChain(m.rationale);
    
    // Default depth (not recoverable from storage)
    const depthLossy = storage.lossyFields.some(f => f.startsWith('depth:'));
    if (depthLossy && !lossyFields.includes('preservationDepth')) {
      lossyFields.push('preservationDepth');
    }
    
    // Default relationships (not recoverable from IDs-only)
    const depLossy = storage.lossyFields.some(f => f.includes('dependencyDetails'));
    if (depLossy && !lossyFields.includes('dependencyDetails')) {
      lossyFields.push('dependencyDetails');
    }
    
    return {
      id: m.id,
      type: mappedType || 'decision',
      marker: m.marker,
      summary: m.summary,
      dependencies: hydrateDependencies(m.dependencies),
      preservedAt: m.preservedAt,
      preservationDepth: 1, // Default, original lost
      rationaleChain,
    };
  });
  
  // StorageRationale doesn't directly contain rationale[], need to return as "any" cast
  // Actually we return it as if it were a converted format - this is the "hydration"
  return {
    success: true,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    data: {
      markers: rationale as any, // We store rationale in markers field
      lossyFields,
      originalCount: storage.originalCount || storage.markers.length,
      reconstructedCount: rationale.length,
    },
    lossyFields,
    warnings,
  };
}

/**
 * Check if conversion is lossless for given rationale
 * 
 * V-BRIDGE-003: Reports which fields will be lost
 */
export function isLossless(
  rationale: PreservedRationale[],
  config: Partial<BridgeConfig> = {}
): { lossless: boolean; fields: string[] } {
  const fullConfig = { ...DEFAULT_CONFIG, ...config };
  const lossyFields = checkLossiness(rationale, fullConfig);
  return {
    lossless: lossyFields.length === 0,
    fields: lossyFields,
  };
}

/**
 * Estimate storage size for rationale
 * 
 * Used for token budget planning in H-S74-002
 */
export function estimateStorageTokens(rationale: PreservedRationale[]): number {
  const result = toStorageFormat(rationale);
  const markers = result.data.markers;
  
  // Simple estimation: ~50 tokens per marker, ~10 per dependency
  let tokens = 0;
  for (const m of markers) {
    tokens += 50; // Base marker overhead
    tokens += Math.ceil(m.summary.length / 4); // Summary (~4 chars/token)
    tokens += Math.ceil(m.rationale.length / 4); // Rationale
    tokens += m.dependencies.length * 10; // Per dependency
  }
  
  return Math.ceil(tokens);
}

// ============================================================================
// Persistence Interface
// ============================================================================

export interface BridgePersistenceConfig {
  bridgeLogDir: string;
  logConversions: boolean;
}

const DEFAULT_PERSISTENCE: BridgePersistenceConfig = {
  bridgeLogDir: 'data/bridge-logs',
  logConversions: true,
};

/**
 * Log a conversion for debugging
 */
export function logConversion(
  direction: 'toStorage' | 'fromStorage',
  result: BridgeConversionResult,
  config: Partial<BridgePersistenceConfig> = {}
): void {
  const fullConfig = { ...DEFAULT_PERSISTENCE, ...config };
  
  if (!fullConfig.logConversions) {
    return;
  }
  
  // Ensure log directory exists
  if (!fs.existsSync(fullConfig.bridgeLogDir)) {
    fs.mkdirSync(fullConfig.bridgeLogDir, { recursive: true });
  }
  
  const timestamp = Date.now();
  const logEntry = {
    timestamp,
    direction,
    success: result.success,
    lossyFieldCount: result.lossyFields.length,
    warningCount: result.warnings.length,
    data: result.data,
  };
  
  const logFile = path.join(fullConfig.bridgeLogDir, `bridge_${timestamp}.json`);
  fs.writeFileSync(logFile, JSON.stringify(logEntry, null, 2), 'utf-8');
}

// ============================================================================
// Initialization
// ============================================================================

export function initPreservationBridge(
  config?: Partial<BridgeConfig & BridgePersistenceConfig>
): BridgeConfig & BridgePersistenceConfig {
  const fullConfig = {
    ...DEFAULT_CONFIG,
    ...DEFAULT_PERSISTENCE,
    ...config,
  };
  
  if (fullConfig.logLossyConversions && !fs.existsSync(fullConfig.bridgeLogDir)) {
    fs.mkdirSync(fullConfig.bridgeLogDir, { recursive: true });
  }
  
  console.log(`[PreservationBridge] Initialized (logDir: ${fullConfig.bridgeLogDir})`);
  return fullConfig;
}
