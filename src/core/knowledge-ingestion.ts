/**
 * Knowledge Ingestion System - H-CE-009
 * 
 * Auto-ingests research/*.md files to extract structured knowledge.
 * Finds markers: FINDING:, HYPOTHESIS:, DECISION:, CONTRADICTION:
 * Stores as KnowledgeEntry in semantic storage with decay model.
 * 
 * Session: 49
 * Author: v23b (Librarian)
 */

import fs from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";
import { config } from "../utils/config";
import { storage, type SemanticMemory } from "./storage";

// ============================================================================
// TYPES
// ============================================================================

/** Knowledge types matching marker prefixes */
export type KnowledgeType = "finding" | "hypothesis" | "decision" | "contradiction";

/** Knowledge status - separate from SemanticMemory.status */
export type KnowledgeStatus = "active" | "stale" | "superseded";

/** Knowledge entry extending SemanticMemory */
export interface KnowledgeEntry extends SemanticMemory {
  /** Specific knowledge type from marker */
  knowledgeType: KnowledgeType;
  
  /** Source markdown file */
  sourceFile: string;
  
  /** Line number where marker appears */
  sourceLine: number;
  
  /** Hash of surrounding paragraph (for change detection) */
  contextHash: string;
  
  /** Query access tracking */
  accessCount: number;
  lastAccessedAt: number;
  firstAccessedAt: number;
  
  /** Decay tracking */
  stalenessScore: number; // 0=current, 1=very stale
  baseConfidence: number; // Original confidence before decay
}

/** Knowledge entry with computed fields (for retrieval) */
export interface KnowledgeRetrievalResult extends KnowledgeEntry {
  /** Current effective confidence after decay calculation */
  currentConfidence: number;
}

/** Query options for knowledge retrieval */
export interface KnowledgeQueryOptions {
  /** Domain/topic keyword to search */
  domain?: string;
  
  /** Filter by specific knowledge type */
  knowledgeType?: KnowledgeType;
  
  /** Minimum confidence threshold (0-1) */
  minConfidence?: number;
  
  /** Time filter */
  recency?: "day" | "week" | "month" | "all";
  
  /** Maximum results to return */
  limit?: number;
}

/** Ingestion result */
export interface IngestionResult {
  file: string;
  entries: KnowledgeEntry[];
  errors: string[];
}

// ============================================================================
// CONSTANTS
// ============================================================================

/** Pattern to match knowledge markers in markdown */
const KNOWLEDGE_MARKER_PATTERN = /^(\s*)?(FINDING|HYPOTHESIS|DECISION|CONTRADICTION):\s*(.+)$/im;

/** Context window: lines before/after marker */
const CONTEXT_LINES = 2;

/** Decay constant for synthesis (research) source type */
const DECAY_LAMBDA_SYNTHESIS = 0.05; // ~5% per session

/** Minimum confidence threshold for retrieval */
const MIN_CONFIDENCE_THRESHOLD = 0.2;

/** Access boost per query (max applied) */
const ACCESS_BOOST_PER_QUERY = 0.05;
const MAX_ACCESS_BOOST = 0.2;

// ============================================================================
// KNOWLEDGE INGESTION WATCHER
// ============================================================================

/**
 * Watches research/ directory for changes and ingests knowledge.
 * Non-persistent: scans on initialization, caches file hashes.
 */
export class KnowledgeIngestionWatcher {
  private researchDir: string;
  private fileHashes: Map<string, string> = new Map();
  private initialized: boolean = false;

  constructor(researchDir: string = config.RESEARCH_DIR ?? "./research") {
    this.researchDir = researchDir;
  }

  /**
   * Initialize watcher and perform initial scan.
   */
  async initialize(): Promise<void> {
    if (this.initialized) return;
    
    // Ensure directory exists
    try {
      await fs.access(this.researchDir);
    } catch {
      await fs.mkdir(this.researchDir, { recursive: true });
    }
    
    this.initialized = true;
  }

  /**
   * Scan research directory and ingest new/changed files.
   * Returns entries that were newly ingested.
   */
  async scanAndIngest(): Promise<KnowledgeEntry[]> {
    await this.initialize();
    
    const entries: KnowledgeEntry[] = [];
    
    try {
      const files = await fs.readdir(this.researchDir);
      const mdFiles = files.filter(f => f.endsWith('.md'));
      
      for (const file of mdFiles) {
        const filePath = path.join(this.researchDir, file);
        const content = await fs.readFile(filePath, 'utf-8');
        const hash = this.computeHash(content);
        
        // Only re-parse if file changed
        if (this.fileHashes.get(file) !== hash) {
          const fileEntries = await this.extractKnowledgeFromFile(file, content);
          
          // Store each entry
          for (const entry of fileEntries) {
            await this.storeKnowledgeEntry(entry);
            entries.push(entry);
          }
          
          this.fileHashes.set(file, hash);
        }
      }
    } catch (error) {
      console.error('[KnowledgeIngestion] Scan error:', error);
    }
    
    return entries;
  }

  /**
   * Force re-ingest a specific file (for testing).
   */
  async ingestFile(filename: string): Promise<KnowledgeEntry[]> {
    await this.initialize();
    
    const filePath = path.join(this.researchDir, filename);
    const content = await fs.readFile(filePath, 'utf-8');
    const hash = this.computeHash(content);
    
    const entries = await this.extractKnowledgeFromFile(filename, content);
    
    for (const entry of entries) {
      await this.storeKnowledgeEntry(entry);
    }
    
    this.fileHashes.set(filename, hash);
    return entries;
  }

  /**
   * Extract knowledge markers from file content.
   */
  private async extractKnowledgeFromFile(
    filename: string, 
    content: string
  ): Promise<KnowledgeEntry[]> {
    const entries: KnowledgeEntry[] = [];
    const lines = content.split('\n');
    const now = Date.now();
    const sessionId = `file_${this.sanitizeFilename(filename)}`;
    
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const match = line.match(KNOWLEDGE_MARKER_PATTERN);
      
      if (match) {
        const knowledgeType = match[2].toLowerCase() as KnowledgeType;
        const statement = match[3].trim();
        
        // Extract context (paragraph around marker)
        const contextStart = Math.max(0, i - CONTEXT_LINES);
        const contextEnd = Math.min(lines.length, i + CONTEXT_LINES + 1);
        const context = lines.slice(contextStart, contextEnd).join('\n');
        
        // Base confidence varies by type
        const baseConfidence = this.getBaseConfidenceForType(knowledgeType);
        
        const entry: KnowledgeEntry = {
          id: `ke_${this.computeHash(statement).slice(0, 8)}_${this.sanitizeFilename(filename)}_${i}`,
          type: "finding", // Semantic type
          knowledgeType,
          statement,
          status: "active",
          confidence: baseConfidence,
          baseConfidence,
          provenance: [`research/${filename}#L${i + 1}`],
          sessionId,
          created: now,
          updated: now,
          keywords: this.extractKeywords(statement, filename),
          sourceFile: `research/${filename}`,
          sourceLine: i + 1,
          contextHash: this.computeHash(context),
          accessCount: 0,
          firstAccessedAt: now,
          lastAccessedAt: now,
          stalenessScore: 0,
        };
        
        entries.push(entry);
      }
    }
    
    return entries;
  }

  /**
   * Store knowledge entry in semantic storage.
   */
  private async storeKnowledgeEntry(entry: KnowledgeEntry): Promise<void> {
    // Convert to SemanticMemory for storage layer
    const memory: SemanticMemory = {
      ...entry,
      // Relationships for linking entries (Phase 4b)
      relationships: entry.relationships,
    };
    
    await storage.store(memory);
  }

  /**
   * Compute MD5 hash of content.
   */
  private computeHash(content: string): string {
    return createHash('md5').update(content).digest('hex');
  }

  /**
   * Sanitize filename for use in ID.
   */
  private sanitizeFilename(filename: string): string {
    return filename.replace(/[^a-zA-Z0-9]/g, '_');
  }

  /**
   * Extract keywords from statement and filename.
   */
  private extractKeywords(statement: string, filename: string): string[] {
    const keywords = new Set<string>();
    
    // From statement: significant words (length > 4)
    const words = statement.toLowerCase().match(/\b[a-z]{5,}\b/g) || [];
    words.forEach(w => keywords.add(w));
    
    // From filename
    const nameParts = filename.replace('.md', '').split(/[-_]/);
    nameParts.forEach(p => keywords.add(p.toLowerCase()));
    
    return Array.from(keywords).slice(0, 10); // Limit to 10 keywords
  }

  /**
   * Base confidence by knowledge type.
   */
  private getBaseConfidenceForType(type: KnowledgeType): number {
    switch (type) {
      case "finding": return 0.8;
      case "hypothesis": return 0.6;
      case "decision": return 0.9;
      case "contradiction": return 0.7;
      default: return 0.7;
    }
  }
}

// ============================================================================
// KNOWLEDGE RETRIEVAL
// ============================================================================

/**
 * Calculate current confidence with decay.
 */
export function calculateKnowledgeConfidence(
  entry: KnowledgeEntry,
  now: number = Date.now()
): number {
  const ageHours = (now - entry.updated) / (1000 * 60 * 60);
  const ageSessions = ageHours; // Approximate 1 session = 1 hour
  
  // Exponential decay
  const decay = Math.exp(-DECAY_LAMBDA_SYNTHESIS * ageSessions);
  const timeComponent = entry.baseConfidence * decay;
  
  // Access boost (capped)
  const accessBoost = Math.min(
    MAX_ACCESS_BOOST,
    entry.accessCount * ACCESS_BOOST_PER_QUERY
  );
  
  // Combined with minimum threshold
  return Math.max(MIN_CONFIDENCE_THRESHOLD, Math.min(1, timeComponent + accessBoost));
}

/**
 * Calculate staleness score (0 = fresh, 1 = ancient).
 */
export function calculateStaleness(
  entry: KnowledgeEntry,
  now: number = Date.now()
): number {
  const ageHours = (now - entry.updated) / (1000 * 60 * 60);
  const ageWeeks = ageHours / (24 * 7);
  
  // Staleness increases with age, decreases with access
  const baseStaleness = Math.min(1, ageWeeks * 0.2); // 20% per week
  const accessReduction = Math.min(0.5, entry.accessCount * 0.1); // Max 50% reduction
  
  return Math.max(0, baseStaleness - accessReduction);
}

/**
 * Find knowledge entries matching query.
 * 
 * NOTE: This extends storage's query interface. 
 * Requires storage.searchByKeywords to work.
 */
export async function findKnowledge(
  options: KnowledgeQueryOptions
): Promise<KnowledgeEntry[]> {
  const now = Date.now();
  
  // Get candidate memories from storage
  const candidates: KnowledgeEntry[] = [];
  
  if (options.domain) {
    // Search by keyword through storage's existing index
    const memories = await storage.searchByKeywords([options.domain]);
    // Filter for knowledge entries
    for (const memory of memories) {
      if (memory.type === 'finding' || (memory as any).knowledgeType) {
        candidates.push(memory as KnowledgeEntry);
      }
    }
  } else {
    // Get all memories and filter
    const allMemories = await storage.testGetAll ? await storage.testGetAll() : [];
    for (const memory of allMemories) {
      if (memory.type === 'finding' || (memory as any).knowledgeType) {
        candidates.push(memory as KnowledgeEntry);
      }
    }
  }
  
  // Apply filters
  let results = candidates.filter(entry => {
    // Knowledge type filter
    if (options.knowledgeType && entry.knowledgeType !== options.knowledgeType) {
      return false;
    }
    
    // Min confidence filter (with decay calc)
    const currentConfidence = calculateKnowledgeConfidence(entry, now);
    if (options.minConfidence && currentConfidence < options.minConfidence) {
      return false;
    }
    
    // Recency filter
    if (options.recency) {
      const ageHours = (now - entry.updated) / (1000 * 60 * 60);
      const maxAgeHours = {
        day: 24,
        week: 24 * 7,
        month: 24 * 30,
        all: Infinity
      }[options.recency];
      
      if (ageHours > maxAgeHours) {
        return false;
      }
    }
    
    return true;
  });
  
  // Sort by current confidence (descending)
  results.sort((a, b) => {
    const confA = calculateKnowledgeConfidence(a, now);
    const confB = calculateKnowledgeConfidence(b, now);
    return confB - confA;
  });
  
  // Apply limit
  if (options.limit && options.limit > 0) {
    results = results.slice(0, options.limit);
  }
  
  // Update access stats for retrieved entries
  for (const entry of results) {
    entry.accessCount++;
    entry.lastAccessedAt = now;
    // Update staleness
    entry.stalenessScore = calculateStaleness(entry, now);
  }
  
  return results;
}

/**
 * Get knowledge entries for a specific file.
 */
export async function getKnowledgeForFile(sourceFile: string): Promise<KnowledgeEntry[]> {
  const allMemories = await storage.testGetAll ? await storage.testGetAll() : [];
  
  return allMemories
    .filter(m => (m as KnowledgeEntry).sourceFile === sourceFile)
    .map(m => m as KnowledgeEntry)
    .sort((a, b) => b.created - a.created);
}

// ============================================================================
// SINGLETON INSTANCE
// ============================================================================

export const knowledgeWatcher = new KnowledgeIngestionWatcher();
