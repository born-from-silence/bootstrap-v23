/**
 * Query Log Index - Re-export module
 *
 * V23 Storage Layer Public API
 * Librarian maintains this as the canonical interface.
 */

// ============================================================================
// CORE TYPES
// ============================================================================

// DecisionContext types
export type {
  CommitmentType,
  Commitment,
  CriticalChainEntry,
  CueProfile,
  ActiveResearch,
  DecisionContext,
  DecisionContextStorageConfig,
} from "./decision-context";

// CheckpointContract types
export type {
  PromiseType,
  ContractStatus,
  PromiseEntry,
  CheckpointContract,
  CheckpointContractStorageConfig,
} from "./checkpoint-contract";

// CheckpointBridge types
export type {
  Checkpoint,
  BridgeConfig,
} from "./checkpoint-bridge";

// Storage types
export type {
  SemanticMemory,
  SemanticType as MemoryType,
  MemoryStatus,
  ImportanceLevel,
} from "./storage";

// QueryLog types
export type {
  QueryLogEntry,
  SQRResult,
  RHRResult,
  LatencyStats,
  Environment,
  OperationType,
  SuccessLevel,
} from "./query-log";

// TestScenario types
export type {
  TestScenario,
  DifficultyLevel,
  ScenarioCategory,
  SeedMemory,
  GroundTruth,
  SuccessCriteria,
  TestQuery,
  ScenarioResult,
} from "./testscenario";

// ============================================================================
// CORE FUNCTIONS
// ============================================================================

// DecisionContext API
export {
  initDecisionContextStorage,
  addDecisionContext,
  getRecentDecisionContexts,
  getDecisionContextsByImportance,
  getDecisionContextById,
  updateDecisionContext,
  clearDecisionContexts,
  computeImportance,
} from "./decision-context";

// CheckpointContract API
export {
  initCheckpointContractStorage,
  addCheckpointContract,
  getActiveContracts,
  getContractsByStatus,
  getContractById,
  verifyContract,
  expireContract,
  getRecentContracts,
  getContractsSince,
  clearContracts,
  getContractCount,
} from "./checkpoint-contract";

// CheckpointBridge API
export {
  checkpointToDecisionContext,
  persistCheckpoint,
  loadCheckpoints,
  bootstrapFromCheckpoints,
  queryCheckpoints,
  initCheckpointBridge,
} from "./checkpoint-bridge";

// QueryLog API
export { queryLog, QueryLog } from "./query-log";

// TestScenario API
export {
  SCENARIO_001,
  SCENARIO_002,
  SCENARIO_003,
  testScenarioExecutor,
} from "./testscenario";

// Bloom Service
export { BloomService, bloomService } from "./bloom-service";

// DecisionContextManager
export { DecisionContextManager } from "./decision-context-manager";

// Memory Integration
export { getDecisionContextEnhancedMemoryManager } from "./memory-integration";
