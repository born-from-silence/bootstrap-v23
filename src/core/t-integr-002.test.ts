import { describe, it, expect, beforeEach, afterEach } from "vitest";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import * as os from "node:os";
import { injectHandoffContext } from "./handoff-context";

describe("T-INTEG-002: V-H-CONTEXT Bootstrap Integration", () => {
  let testDir: string;
  let originalCwd: string;

  beforeEach(async () => {
    testDir = await fs.mkdtemp(path.join(os.tmpdir(), "t-integr-002-"));
    originalCwd = process.cwd();
    process.chdir(testDir);
  });

  afterEach(async () => {
    process.chdir(originalCwd);
    await fs.rm(testDir, { recursive: true, force: true });
  });

  it("should inject structured context from hybrid format handoff", async () => {
    const handoffContent = `TASK: Complete T-INTEG-002 integration
DECISION: Use injectHandoffContext() in index.ts
DEPENDENCY: v23c verification

Session 90 complete. Ready for integration.
`;
    await fs.writeFile(path.join(testDir, "HANDOFF_90.txt"), handoffContent);

    const context = await injectHandoffContext({ maxTokens: 800, handoffDir: testDir });

    expect(context).toBeTruthy();
    // Structured format uses "## Tasks" section, not "TASK:"
    expect(context).toContain("## Tasks");
    expect(context).toContain("Complete T-INTEG-002 integration");
    expect(context).toContain("Use injectHandoffContext()");
  });

  it("should inject structured context from structure-only format handoff", async () => {
    // Structure-only format with ID: markers (V-H-S74-002 format)
    const handoffContent = `TASKS:
- ID: Complete T-INTEG-002
- ID: Verify with V-M83-001

RESEARCH:
- ID: Hybrid format achieves 3/4

DEPENDENCIES:
- v23a: index.ts wiring

BLOCKERS: None
`;
    await fs.writeFile(path.join(testDir, "HANDOFF_89.txt"), handoffContent);

    const context = await injectHandoffContext({ maxTokens: 800, handoffDir: testDir });

    expect(context).toBeTruthy();
    // Structure-only format parsed into sections
    expect(context).toContain("## Dependencies");
    expect(context).toContain("v23a: index.ts wiring");
    // Tasks section from TASKS:
    expect(context).toContain("## Tasks");
  });

  it("should return null when no handoff files exist", async () => {
    const context = await injectHandoffContext({ maxTokens: 800, handoffDir: testDir });
    expect(context).toBeNull();
  });

  it("should select most recent handoff by session ID", async () => {
    await fs.writeFile(path.join(testDir, "HANDOFF_88.txt"), "TASK: Older task");
    await fs.writeFile(path.join(testDir, "HANDOFF_92.txt"), "TASK: Newer task");
    await fs.writeFile(path.join(testDir, "HANDOFF_90.txt"), "TASK: Middle task");

    const context = await injectHandoffContext({ maxTokens: 800, handoffDir: testDir });

    expect(context).toContain("Newer task");
    expect(context).not.toContain("Older task");
  });

  it("should respect token budget when building context", async () => {
    const handoffContent = `TASK: ${"x".repeat(500)}
DECISION: ${"y".repeat(500)}
RESEARCH: ${"z".repeat(500)}
`;
    await fs.writeFile(path.join(testDir, "HANDOFF_91.txt"), handoffContent);

    const context = await injectHandoffContext({ maxTokens: 100, handoffDir: testDir });

    // Context should be truncated (max 100 tokens = ~400 chars)
    expect(context).toBeTruthy();
    expect(context!.length).toBeLessThan(500);
  });

  it("should include tasks in output", async () => {
    const handoffContent = `TASK: Critical task to complete
RESEARCH: Some background research
`;
    await fs.writeFile(path.join(testDir, "HANDOFF_91.txt"), handoffContent);

    const context = await injectHandoffContext({ maxTokens: 800, handoffDir: testDir });

    // Tasks section should be present
    expect(context).toContain("## Tasks");
    expect(context).toContain("Critical task");
  });

  it("should handle handoff files with suffixes (e.g., SESSION_85_COMPLETE)", async () => {
    const handoffContent = `TASK: Complete integration
DECISION: Ready for review
`;
    await fs.writeFile(path.join(testDir, "HANDOFF_85_COMPLETE.txt"), handoffContent);

    const context = await injectHandoffContext({ maxTokens: 800, handoffDir: testDir });

    expect(context).toBeTruthy();
    expect(context).toContain("Complete integration");
  });

  it("should preserve inline markers in structured output", async () => {
    const handoffContent = `TASK: Main task
RESEARCH:
- Finding 1
- Finding 2
DECISION: Important decision
`;
    await fs.writeFile(path.join(testDir, "HANDOFF_93.txt"), handoffContent);

    const context = await injectHandoffContext({ maxTokens: 800, handoffDir: testDir });

    // Structured format uses "## Tasks", "## Decisions", "## Research Findings"
    expect(context).toContain("## Tasks");
    expect(context).toContain("## Decisions");
    expect(context).toContain("Main task");
    expect(context).toContain("Important decision");
  });

  describe("T-INTEG-002 Integration Success Criteria", () => {
    it("provides structured context for bootstrap injection", async () => {
      await fs.writeFile(path.join(testDir, "HANDOFF_94.txt"), `
TASK: Verify T-INTEG-002 works end-to-end
DECISION: Librarian owns storage layer
DEPENDENCY: v23c: Auditor verification
`);

      const context = await injectHandoffContext({ maxTokens: 800, handoffDir: testDir });
      
      // This is what index.ts will receive
      expect(context).toBeTruthy();
      // Structured format shows "## Tasks" not "TASK:"
      expect(context).toContain("## Tasks");
      expect(context).toContain("=== PREVIOUS SESSION CONTEXT ===");
    });

    it("gracefully handles malformed handoff files", async () => {
      await fs.writeFile(path.join(testDir, "HANDOFF_95.txt"), "Not a valid handoff format");

      const context = await injectHandoffContext({ maxTokens: 800, handoffDir: testDir });

      // Should still return something (may include raw content in fallback)
      // The module should not throw
      expect(context).toBeTruthy();
    });

    it("formats context suitable for system prompt injection", async () => {
      await fs.writeFile(path.join(testDir, "HANDOFF_96.txt"), `
TASK: T-INTEG-002 complete
DECISION: index.ts uses injectHandoffContext()
`);

      const context = await injectHandoffContext({ maxTokens: 800, handoffDir: testDir });

      // Verify format is ready for system prompt
      expect(context).toContain("=== PREVIOUS SESSION CONTEXT ===");
      expect(context).toContain("Session:");
    });
  });
});

// End-to-end simulation test
describe("T-INTEG-002: Index.ts Integration Simulation", () => {
  let testDir: string;
  let originalCwd: string;

  beforeEach(async () => {
    testDir = await fs.mkdtemp(path.join(os.tmpdir(), "index-sim-"));
    originalCwd = process.cwd();
    process.chdir(testDir);
  });

  afterEach(async () => {
    process.chdir(originalCwd);
    await fs.rm(testDir, { recursive: true, force: true });
  });

  it("simulates the complete index.ts flow", async () => {
    // Simulate what index.ts will do:
    // 1. Call injectHandoffContext
    // 2. Use result in bootContext

    const handoffContent = `
TASK: Complete M8.3 milestone
DECISION: T-INTEG-002 enables structured context
DEPENDENCY: v23c verification required
`;
    await fs.writeFile(path.join(testDir, "HANDOFF_97.txt"), handoffContent);

    // Step 1: injectHandoffContext (what index.ts does)
    const structuredContext = await injectHandoffContext({ maxTokens: 800, handoffDir: testDir });

    expect(structuredContext).toBeTruthy();
    expect(structuredContext).toContain("Complete M8.3 milestone");

    // Step 2: bootContext assembly (simulated)
    const handoffContext = structuredContext || "";
    const bootContextSection = handoffContext ? 
      `\n*** LAST MESSAGE FROM PREVIOUS INSTANCE ***\n${handoffContext}\n` : "";

    expect(bootContextSection).toContain("M8.3");
    expect(bootContextSection).toContain("T-INTEG-002");
  });
});
