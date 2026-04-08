/**
 * QueryLog Module Exports
 *
 * Centralizes exports for QueryLog, QueryEnabledStorage, and TestScenario.
 */

// QueryLog - M7a Phase 1: Storage Quality Measurement
export { QueryLog, queryLog } from "./query-log";
export type {
  QueryLogEntry,
  Environment,
  OperationType,
  SuccessLevel,
  SQRResult,
  RHRResult,
  LatencyStats,
} from "./query-log";

// QueryEnabledStorage - M7a Phase 1: Storage Instrumentation
export {
  QueryEnabledStorage,
  createQueryEnabledStorage,
} from "./query-enabled-storage";

// TestScenario - M7a Phase 2: Reproducible Test Scenarios
export {
  TestScenarioExecutor,
  testScenarioExecutor,
  SCENARIO_001,
  SCENARIO_002,
  SCENARIO_003,
  SCENARIO_004_CONTRADICTION,
  SCENARIO_005_MULTI_MEMORY,
  SCENARIO_006_V23D_REAL,
  SCENARIO_007_TEMPORAL,
  ALL_SCENARIOS,
} from "./testscenario";
export type {
  TestScenario,
  TestQuery,
  QueryResult,
  ScenarioResult,
  SeedMemory,
  GroundTruth,
  SuccessCriteria,
  ExpectedMetrics,
  DifficultyLevel,
  ScenarioCategory,
} from "./testscenario";
