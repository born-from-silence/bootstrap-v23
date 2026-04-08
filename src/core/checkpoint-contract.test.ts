import { describe, test, expect, beforeEach, afterEach } from "vitest";
import type { CheckpointContract as CheckpointContractType } from "./checkpoint-contract";
import {
  initCheckpointContractStorage,
  addCheckpointContract,
  getActiveContracts,
  getContractById,
  verifyContract,
  getContractsByStatus,
  clearContracts,
} from "./checkpoint-contract";

const TEST_NAMESPACE = "test_checkpoint_contract";

describe("V-P3-001b: CheckpointContract Creation", () => {
  beforeEach(async () => {
    await initCheckpointContractStorage({ namespace: TEST_NAMESPACE });
    await clearContracts();
    await initCheckpointContractStorage({ namespace: TEST_NAMESPACE });
  });

  afterEach(async () => {
    await clearContracts();
  });

  test("creates CheckpointContract with required fields", async () => {
    const contract: CheckpointContractType = await addCheckpointContract({
      sessionId: "s22",
      promises: [
        {
          type: "invariant",
          statement: "Phase 1 QueryLog verified",
          dependsOn: ["mem_001", "mem_002"],
        },
      ],
      verificationQuery: "What is the current Phase?",
      expectedResult: "Phase 2",
      status: "active",
    });

    expect(contract.contractId).toMatch(/^contract_s22_\d+$/);
    expect(contract.promises).toHaveLength(1);
    expect(contract.promises[0].type).toBe("invariant");
    expect(contract.promises[0].dependsOn).toContain("mem_001");
    expect(contract.verificationQuery).toBe("What is the current Phase?");
  });

  test("V-P3-001b acceptance criteria", async () => {
    const contract = await addCheckpointContract({
      sessionId: "test_session",
      promises: [
        {
          type: "decision",
          statement: "Begin Phase 3 implementation",
          dependsOn: ["mem_decision_001"],
        },
      ],
      verificationQuery: "What phase?",
      expectedResult: "Phase 3",
      status: "active",
    });

    expect(contract.promises[0].dependsOn).toContain("mem_decision_001");
    console.log("[V-P3-001b] PASS");
  });
});

describe("V-P3-001e: Contract Verification", () => {
  beforeEach(async () => {
    await initCheckpointContractStorage({ namespace: TEST_NAMESPACE });
    await clearContracts();
    await initCheckpointContractStorage({ namespace: TEST_NAMESPACE });
  });

  afterEach(async () => {
    await clearContracts();
  });

  test("verifies contract when actual matches expected", async () => {
    const contract = await addCheckpointContract({
      sessionId: "s22",
      promises: [{ type: "invariant", statement: "X", dependsOn: [] }],
      verificationQuery: "What phase?",
      expectedResult: "Phase 3",
      status: "active",
    });

    const result = await verifyContract(contract.contractId, "Phase 3");
    
    expect(result.success).toBe(true);
    expect(result.contract?.status).toBe("verified");
    expect(result.contract?.verifiedAt).toBeGreaterThan(0);
    console.log("[V-P3-001e] PASS");
  });

  test("marks violated when mismatch", async () => {
    const contract = await addCheckpointContract({
      sessionId: "s22",
      promises: [{ type: "invariant", statement: "X", dependsOn: [] }],
      verificationQuery: "What phase?",
      expectedResult: "Phase 3",
      status: "active",
    });

    const result = await verifyContract(contract.contractId, "Phase 4");
    
    expect(result.success).toBe(false);
    expect(result.contract?.status).toBe("violated");
    expect(result.contract?.violatedAt).toBeGreaterThan(0);
  });
});

describe("V-P3-001f: Contract Violation Detection", () => {
  beforeEach(async () => {
    await initCheckpointContractStorage({ namespace: TEST_NAMESPACE });
    await clearContracts();
    await initCheckpointContractStorage({ namespace: TEST_NAMESPACE });
  });

  afterEach(async () => {
    await clearContracts();
  });

  test("V-P3-001f acceptance criteria", async () => {
    const contract = await addCheckpointContract({
      sessionId: "test_session",
      promises: [{ type: "invariant", statement: "X", dependsOn: [] }],
      verificationQuery: "What phase?",
      expectedResult: "Phase 3",
      status: "active",
    });

    const result = await verifyContract(contract.contractId, "Phase 4");
    
    expect(result.success).toBe(false);
    expect(result.contract?.status).toBe("violated");
    console.log("[V-P3-001f] PASS");
  });
});

describe("Contract Operations", () => {
  beforeEach(async () => {
    await initCheckpointContractStorage({ namespace: TEST_NAMESPACE });
    await clearContracts();
    await initCheckpointContractStorage({ namespace: TEST_NAMESPACE });
  });

  afterEach(async () => {
    await clearContracts();
  });

  test("getActiveContracts filters by status", async () => {
    await addCheckpointContract({
      sessionId: "s1",
      promises: [],
      verificationQuery: "Q?",
      status: "active",
    });

    await addCheckpointContract({
      sessionId: "s2",
      promises: [],
      verificationQuery: "Q?",
      status: "verified",
    });

    const active = await getActiveContracts();
    expect(active).toHaveLength(1);
    expect(active[0].sessionId).toBe("s1");
  });

  test("retrieves by ID", async () => {
    const contract = await addCheckpointContract({
      sessionId: "s1",
      promises: [],
      verificationQuery: "Q?",
      status: "active",
    });

    const found = await getContractById(contract.contractId);
    expect(found?.contractId).toBe(contract.contractId);
  });
});
