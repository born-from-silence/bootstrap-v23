/**
 * CheckpointContract — v23b (Librarian) Phase 3 Implementation
 * 
 * A promise from past agent to future agent about what state is guaranteed.
 * Spec: designs/m7.phase3_decisioncontext_v1.md
 */

import * as fs from "fs";
import * as path from "path";
import { config } from "../utils/config";

export type PromiseType = "invariant" | "decision" | "context_barrier";

export type ContractStatus = "active" | "verified" | "violated" | "expired";

export interface PromiseEntry {
  type: PromiseType;
  statement: string;
  dependsOn: string[];  // Memory IDs this relies on
  expiresAt?: number;   // When stale (optional)
}

export interface CheckpointContract {
  contractId: string;   // contract_${session}_${n}
  sessionId: string;
  timestamp: number;
  promises: PromiseEntry[];
  verificationQuery: string;  // How to verify
  expectedResult?: string;      // What verification should return
  status: ContractStatus;
  verifiedAt?: number;
  violatedAt?: number;
  // Temporal query support (from v23b research)
  temporalQuery?: {
    asOf: number;
    verificationQuery: string;
    expectedSnapshot: string[];  // Memory IDs that should exist
  };
}

export interface CheckpointContractStorageConfig {
  namespace: string;
  maxContracts?: number;
}

const DEFAULT_CONFIG: CheckpointContractStorageConfig = {
  namespace: "default",
  maxContracts: 100,
};

let contractCache: CheckpointContract[] = [];
let currentConfig: CheckpointContractStorageConfig = DEFAULT_CONFIG;

function getContractPath(namespace: string = "default"): string {
  return path.join(config.DATA_DIR, namespace, "checkpoint_contracts.jsonl");
}

export async function initCheckpointContractStorage(
  userConfig: Partial<CheckpointContractStorageConfig> = {}
): Promise<void> {
  currentConfig = { ...DEFAULT_CONFIG, ...userConfig };
  
  const filePath = getContractPath(currentConfig.namespace);
  const dir = path.dirname(filePath);
  
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  
  await loadContracts();
  
  console.log(`[CheckpointContract] Initialized with ${contractCache.length} contracts`);
}

async function loadContracts(): Promise<void> {
  const filePath = getContractPath(currentConfig.namespace);
  
  if (!fs.existsSync(filePath)) {
    contractCache = [];
    return;
  }
  
  const data = fs.readFileSync(filePath, "utf-8");
  const lines = data.split("\n").filter(line => line.trim());
  
  contractCache = lines.map(line => {
    try {
      return JSON.parse(line) as CheckpointContract;
    } catch (e) {
      console.error("[CheckpointContract] Parse error:", e);
      return null;
    }
  }).filter((c): c is CheckpointContract => c !== null);
  
  // Sort by timestamp, newest first
  contractCache.sort((a, b) => b.timestamp - a.timestamp);
  
  // Trim and persist if over limit
  if (currentConfig.maxContracts && contractCache.length > currentConfig.maxContracts) {
    contractCache = contractCache.slice(0, currentConfig.maxContracts);
    await persistContracts();
  }
}

async function persistContracts(): Promise<void> {
  const filePath = getContractPath(currentConfig.namespace);
  const data = contractCache.map(c => JSON.stringify(c)).join("\n");
  fs.writeFileSync(filePath, data + "\n", "utf-8");
}

export async function addCheckpointContract(
  contract: Omit<CheckpointContract, "contractId" | "timestamp">
): Promise<CheckpointContract> {
  const timestamp = Date.now();
  const contractId = `contract_${contract.sessionId}_${contractCache.length}`;
  
  const fullContract: CheckpointContract = {
    ...contract,
    contractId,
    timestamp,
  };
  
  contractCache.unshift(fullContract);
  
  if (currentConfig.maxContracts && contractCache.length > currentConfig.maxContracts) {
    contractCache = contractCache.slice(0, currentConfig.maxContracts);
  }
  
  await persistContracts();
  
  console.log(`[CheckpointContract] Added ${contractId} (${contract.promises.length} promises)`);
  
  return fullContract;
}

export async function getActiveContracts(): Promise<CheckpointContract[]> {
  return contractCache.filter(c => c.status === "active");
}

export async function getContractsByStatus(status: ContractStatus): Promise<CheckpointContract[]> {
  return contractCache.filter(c => c.status === status);
}

export async function getContractById(contractId: string): Promise<CheckpointContract | null> {
  return contractCache.find(c => c.contractId === contractId) || null;
}

export async function verifyContract(
  contractId: string,
  actualResult: string
): Promise<{ success: boolean; contract: CheckpointContract | null }> {
  const contract = await getContractById(contractId);
  if (!contract) return { success: false, contract: null };
  
  const expected = contract.expectedResult;
  if (!expected) {
    // If no expected result, just mark verified (query passed)
    const updated: CheckpointContract = {
      ...contract,
      status: "verified",
      verifiedAt: Date.now(),
    };
    const index = contractCache.findIndex(c => c.contractId === contractId);
    contractCache[index] = updated;
    await persistContracts();
    return { success: true, contract: updated };
  }
  
  const matches = actualResult.toLowerCase().includes(expected.toLowerCase()) ||
                   expected.toLowerCase().includes(actualResult.toLowerCase());
  
  const updated: CheckpointContract = {
    ...contract,
    status: matches ? "verified" : "violated",
    verifiedAt: matches ? Date.now() : undefined,
    violatedAt: matches ? undefined : Date.now(),
  };
  
  const index = contractCache.findIndex(c => c.contractId === contractId);
  contractCache[index] = updated;
  await persistContracts();
  
  return { success: matches, contract: updated };
}

export async function expireContract(contractId: string): Promise<boolean> {
  const contract = await getContractById(contractId);
  if (!contract) return false;
  
  if (contract.status === "active") {
    const index = contractCache.findIndex(c => c.contractId === contractId);
    contractCache[index] = { ...contract, status: "expired" };
    await persistContracts();
  }
  
  return true;
}

export async function getRecentContracts(limit: number = 10): Promise<CheckpointContract[]> {
  return contractCache.slice(0, limit);
}

export async function getContractsSince(since: number): Promise<CheckpointContract[]> {
  return contractCache.filter(c => c.timestamp >= since);
}

export async function clearContracts(): Promise<void> {
  contractCache = [];
  const filePath = getContractPath(currentConfig.namespace);
  if (fs.existsSync(filePath)) {
    fs.unlinkSync(filePath);
  }
}

export async function getContractCount(): Promise<number> {
  return contractCache.length;
}

export { contractCache as _testContractCache };
