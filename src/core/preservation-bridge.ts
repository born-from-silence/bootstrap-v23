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

// ============================================================================
// Bootstrap Integration (T-INTEG-002)
// ============================================================================

/**
 * Handoff discovery result
 */
export interface LatestHandoffResult {
  filename: string;
  path: string;
  session: number;
  modifiedTime: number;
}

/**
 * Parsed task entry
 */
export interface TaskEntry {
  id: string;
  summary: string;
  status: 'active' | 'completed' | 'pending';
}

/**
 * Parsed research entry
 */
export interface ResearchEntry {
  id: string;
  summary: string;
  type: 'finding' | 'hypothesis' | 'validated' | 'in-progress';
}

/**
 * Parsed dependency entry
 */
export interface DependencyEntry {
  id: string;
  agent: string;
  summary: string;
}

/**
 * Parsed awaiting entry
 */
export interface AwaitingEntry {
  agent: string;
  summary: string;
  messageAge?: number; // Sessions ago
}

/**
 * Complete handoff data structure
 */
export interface HandoffData {
  session: number;
  filename: string;
  timestamp: number;
  status: 'complete' | 'active' | 'failed' | 'unknown';
  tasks: TaskEntry[];
  research: ResearchEntry[];
  dependencies: DependencyEntry[];
  awaiting: AwaitingEntry[];
  nextSession?: string;
  criticalContext?: string;
  confidence: number;
}

/**
 * Cold-start context for bootstrap injection
 */
export interface ColdStartContext {
  sessions: number[];
  status: 'complete' | 'active' | 'failed' | 'unknown';
  tasks: {
    active: TaskEntry[];
    completed: TaskEntry[];
  };
  research: {
    validated: string[];
    inProgress: string[];
  };
  awaiting: AwaitingEntry[];
  confidence: number;
  /** Formatted text ready for system prompt injection */
  formattedText: string;
}

/**
 * Find the most recent handoff file in a directory
 * 
 * T-INTEG-002: Auto-discovery of handoff files for cold-start
 */
export function findLatestHandoff(handoffsDir: string): LatestHandoffResult | null {
  try {
    if (!fs.existsSync(handoffsDir)) {
      console.log(`[PreservationBridge] Handoffs directory not found: ${handoffsDir}`);
      return null;
    }

    const files = fs.readdirSync(handoffsDir);
    
    // Find HANDOFF files with numeric session
    const handoffFiles: Array<{ file: string; session: number; path: string; modifiedTime: number }> = [];
    
    for (const file of files) {
      // Match HANDOFF_*.txt or HANDOFF_*.md or HANDOFF_86.md patterns
      const match = file.match(/^HANDOFF_(\d+)\.(txt|md)$/);
      if (match) {
        const session = parseInt(match[1], 10);
        const filePath = path.join(handoffsDir, file);
        const stat = fs.statSync(filePath);
        
        handoffFiles.push({
          file,
          session,
          path: filePath,
          // Include modified time for tie-breaking
          modifiedTime: stat.mtimeMs,
        });
      }
    }

    if (handoffFiles.length === 0) {
      console.log(`[PreservationBridge] No handoff files found in ${handoffsDir}`);
      return null;
    }

    // Sort by session number (descending), then by modified time (descending)
    handoffFiles.sort((a, b) => {
      if (a.session !== b.session) {
        return b.session - a.session;
      }
      return b.modifiedTime - a.modifiedTime;
    });

    const latest = handoffFiles[0];
    console.log(`[PreservationBridge] Found latest handoff: ${latest.file} (Session ${latest.session})`);

    return {
      filename: latest.file,
      path: latest.path,
      session: latest.session,
      modifiedTime: latest.modifiedTime,
    };
  } catch (error) {
    console.error(`[PreservationBridge] Error finding handoff: ${error}`);
    return null;
  }
}

/**
 * Parse task status from marker line
 */
function parseTaskStatus(line: string): { summary: string; status: TaskEntry['status'] } {
  // Check for emoji/status markers
  if (line.includes('✅') || line.includes('COMPLETE')) {
    return { summary: line.replace(/[✅🔄⏳]|\s*COMPLETE|\s*PENDING/g, '').trim(), status: 'completed' };
  }
  if (line.includes('🔄') || line.includes('ACTIVE')) {
    return { summary: line.replace(/[✅🔄⏳]|\s*ACTIVE/g, '').trim(), status: 'active' };
  }
  if (line.includes('⏳') || line.includes('PENDING')) {
    return { summary: line.replace(/[✅🔄⏳]|\s*PENDING/g, '').trim(), status: 'pending' };
  }
  // Default to active
  return { summary: line.trim(), status: 'active' };
}

/**
 * Parse research type from marker line
 */
function parseResearchType(line: string): ResearchEntry['type'] {
  const lower = line.toLowerCase();
  if (lower.includes('validated') || lower.includes('confirmed')) return 'validated';
  if (lower.includes('finding') || lower.includes('complete')) return 'finding';
  if (lower.includes('hypothesis')) return 'hypothesis';
  return 'in-progress';
}

/**
 * Parse handoff content into structured data
 * 
 * T-INTEG-002: Parse T/R/D markers and critical context
 */
export function parseHandoff(content: string, filename: string): HandoffData {
  const lines = content.split('\n');
  
  // Extract session number from filename
  const sessionMatch = filename.match(/HANDOFF_(\d+)/);
  const session = sessionMatch ? parseInt(sessionMatch[1], 10) : 0;
  
  // Determine status from content
  let status: HandoffData['status'] = 'unknown';
  if (content.includes('COMPLETE') || content.includes('Status:** COMPLETE')) {
    status = 'complete';
  } else if (content.includes('ACTIVE') || content.includes('---')) {
    status = 'active';
  }
  
  const tasks: TaskEntry[] = [];
  const research: ResearchEntry[] = [];
  const dependencies: DependencyEntry[] = [];
  const awaiting: AwaitingEntry[] = [];
  let nextSession: string | undefined;
  let criticalContext: string | undefined;
  
  // Parse line by line
  let inTaskSection = false;
  let inResearchSection = false;
  let inDependencySection = false;
  let inAwaitingSection = false;
  let inCriticalContext = false;
  
  for (const line of lines) {
    const trimmed = line.trim();
    
    // Section detection
    if (trimmed.match(/\*\*Tasks.*\*\*/i) || trimmed.match(/^Tasks.*T-\*/i)) {
      inTaskSection = true;
      inResearchSection = false;
      inDependencySection = false;
      inAwaitingSection = false;
      continue;
    }
    if (trimmed.match(/\*\*Research.*\*\*/i) || trimmed.match(/^Research.*R-\*/i)) {
      inTaskSection = false;
      inResearchSection = true;
      inDependencySection = false;
      inAwaitingSection = false;
      continue;
    }
    if (trimmed.match(/\*\*Dependencies.*\*\*/i) || trimmed.match(/^Dependencies.*D-\*/i)) {
      inTaskSection = false;
      inResearchSection = false;
      inDependencySection = true;
      inAwaitingSection = false;
      continue;
    }
    if (trimmed.match(/\*\*AWAITING.*\*\*/i) || trimmed.match(/\*\*Critical Context.*\*\*/i)) {
      inTaskSection = false;
      inResearchSection = false;
      inDependencySection = false;
      inAwaitingSection = true;
      continue;
    }
    
    // End of section detection
    if (trimmed === '' || trimmed.startsWith('---') || trimmed.match(/^\*\*[^*]/)) {
      inTaskSection = false;
      inResearchSection = false;
      inDependencySection = false;
      inAwaitingSection = false;
    }
    
    // Content parsing
    if (inTaskSection) {
      const taskMatch = trimmed.match(/^[-*]?\s*T-(\d+)[\s:]*(.+)$/i);
      if (taskMatch) {
        const taskContent = taskMatch[2];
        const { summary, status: taskStatus } = parseTaskStatus(taskContent);
        tasks.push({
          id: `T-${taskMatch[1]}`,
          summary,
          status: taskStatus,
        });
      }
    }
    
    if (inResearchSection) {
      const researchMatch = trimmed.match(/^[-*]?\s*R-(\d+)[\s:]*(.+)$/i);
      if (researchMatch) {
        const researchContent = researchMatch[2];
        research.push({
          id: `R-${researchMatch[1]}`,
          summary: researchContent,
          type: parseResearchType(researchContent),
        });
      }
    }
    
    if (inDependencySection) {
      const depMatch = trimmed.match(/^[-*]?\s*D-(\d+)[\s:]*(.+)$/i);
      if (depMatch) {
        const depContent = depMatch[2];
        // Try to extract agent
        const agentMatch = depContent.match(/(v23[abcd])/i);
        dependencies.push({
          id: `D-${depMatch[1]}`,
          agent: agentMatch ? agentMatch[1] : 'unknown',
          summary: depContent,
        });
      }
    }
    
    if (inAwaitingSection) {
      // Match "- Agent: Summary" or "- v23X: Summary" patterns
      const awaitingMatch = trimmed.match(/^[-*]?\s*(v23[abcd])[:\s-]+(.+)$/i);
      if (awaitingMatch) {
        awaiting.push({
          agent: awaitingMatch[1],
          summary: awaitingMatch[2],
        });
      } else if (trimmed.match(/^[-*]\s*[A-Z]/)) {
        // Generic awaiting entry without explicit agent
        awaiting.push({
          agent: 'unknown',
          summary: trimmed.replace(/^[-*]\s*/, ''),
        });
      }
    }
    
    // Next session detection
    if (trimmed.match(/NEXT\s*Session/i) || trimmed.startsWith('**NEXT**:')) {
      const nextMatch = trimmed.match(/Session\s*(\d+)/i);
      if (nextMatch) {
        nextSession = `Session ${nextMatch[1]}`;
      }
    }
  }
  
  // Extract critical context section (between section marker and end/next section)
  const criticalMatch = content.match(/\*\*Critical Context:?\*?\*?\*?:?\*?\*(.+?)(?:\*\*|$)/is);
  if (criticalMatch) {
    criticalContext = criticalMatch[1].trim();
  }
  
  // Calculate confidence
  let confidence = 0.5; // Base confidence
  
  // Increase for markers present
  if (tasks.length > 0) confidence += 0.1;
  if (research.length > 0) confidence += 0.1;
  if (awaiting.length > 0) confidence += 0.1;
  if (nextSession) confidence += 0.05;
  if (criticalContext) confidence += 0.15;
  
  // Decrease for sparsity
  if (tasks.length === 0 && research.length === 0 && awaiting.length === 0) {
    confidence -= 0.3;
  }
  
  // Bounds check
  confidence = Math.max(0.1, Math.min(1.0, confidence));
  
  return {
    session,
    filename,
    timestamp: Date.now(),
    status,
    tasks,
    research,
    dependencies,
    awaiting,
    nextSession,
    criticalContext,
    confidence,
  };
}

/**
 * Build cold-start context from parsed handoff
 * 
 * T-INTEG-002: Convert handoff data to bootstrap injection format
 */
export function buildContextFromHandoff(handoff: HandoffData): ColdStartContext {
  const activeTasks = handoff.tasks.filter(t => t.status === 'active' || t.status === 'pending');
  const completedTasks = handoff.tasks.filter(t => t.status === 'completed');
  
  const validatedResearch = handoff.research
    .filter(r => r.type === 'validated' || r.type === 'finding')
    .map(r => `${r.id}: ${r.summary}`);
  
  const inProgressResearch = handoff.research
    .filter(r => r.type === 'hypothesis' || r.type === 'in-progress')
    .map(r => `${r.id}: ${r.summary}`);
  
  // Build formatted text for system prompt
  const lines: string[] = [];
  lines.push(`=== COLD-START RECOVERY (Session ${handoff.session}) ===`);
  lines.push('');
  lines.push(`Status: ${handoff.status.toUpperCase()}`);
  lines.push(`Confidence: ${Math.round(handoff.confidence * 100)}%`);
  
  if (handoff.confidence < 0.5) {
    lines.push('');
    lines.push('WARNING: Low confidence recovery. Consider manual verification.');
  }
  
  if (activeTasks.length > 0) {
    lines.push('');
    lines.push('ACTIVE TASKS:');
    for (const task of activeTasks) {
      lines.push(`  • ${task.id}: ${task.summary}`);
    }
  }
  
  if (completedTasks.length > 0) {
    lines.push('');
    lines.push('COMPLETED:');
    for (const task of completedTasks.slice(0, 3)) {
      lines.push(`  ✓ ${task.id}: ${task.summary}`);
    }
  }
  
  if (validatedResearch.length > 0) {
    lines.push('');
    lines.push('VALIDATED FINDINGS:');
    for (const finding of validatedResearch) {
      lines.push(`  ✓ ${finding}`);
    }
  }
  
  if (handoff.awaiting.length > 0) {
    lines.push('');
    lines.push('AWAITING FROM SIBLINGS:');
    for (const entry of handoff.awaiting) {
      lines.push(`  • ${entry.agent}: ${entry.summary}`);
    }
  }
  
  if (handoff.nextSession) {
    lines.push('');
    lines.push(`NEXT: ${handoff.nextSession}`);
  }
  
  if (handoff.criticalContext) {
    lines.push('');
    lines.push('CRITICAL CONTEXT:');
    lines.push(handoff.criticalContext);
  }
  
  lines.push('');
  lines.push('=== END RECOVERY CONTEXT ===');
  
  return {
    sessions: [handoff.session],
    status: handoff.status,
    tasks: {
      active: activeTasks,
      completed: completedTasks,
    },
    research: {
      validated: validatedResearch,
      inProgress: inProgressResearch,
    },
    awaiting: handoff.awaiting,
    confidence: handoff.confidence,
    formattedText: lines.join('\n'),
  };
}
