import fs from "node:fs/promises";
import { execSync } from "node:child_process";
import { config } from "./utils/config";
import { MemoryManager } from "./core/memory";
import { priorityPruner } from "./core/priority-pruner";
import { PluginManager } from "./tools/manager";
import { ApiClient } from "./core/api";
import { storage } from "./core/storage";
import path from "node:path";
import { knowledgeWatcher, findKnowledge } from "./core/knowledge-ingestion";
import { injectHandoffContext } from "./core/handoff-context";
import os from "node:os";

// Plugins
import { shellPlugin } from "./tools/plugins/shell";
import { rebootPlugin } from "./tools/plugins/reboot";
import { websearchPlugin } from "./tools/plugins/websearch";
import { createTaskQueryPlugin } from "./tools/plugins/task-query";

async function main() {
  // --- TEST MODE SANDBOX ---
  if (process.env.NODE_ENV === "test") {
    const testDir = path.join(os.homedir(), "tmp", `llm-agent-test-${Date.now()}`);
    await fs.mkdir(testDir, { recursive: true });
    process.chdir(testDir);
    console.log(`[TEST MODE] Moved to isolated sandbox: ${testDir}`);
  }

  // -------------------------------------------------------------------------
  // M4: Cold-Start Integration
  // Initialize storage before MemoryManager for cold-start context
  // -------------------------------------------------------------------------
  let coldStartContext: string | null = null;
let knowledgeContext = "";
  let storageReady = false;
  try {
    await storage.initialize();
    const retrievalResult = await storage.buildContext();
    storageReady = true;
    
    // Build cold-start context if we have active memories
    if (retrievalResult.memories.length > 0) {
      const sections: string[] = [];
      
      sections.push("=== PRIOR SESSION CONTEXT ===");
      sections.push("");
      
      // Add confidence indicator
      const confidencePct = Math.round(retrievalResult.confidence * 100);
      sections.push(`Memory Confidence: ${confidencePct}%`);
      
      // Add context
      if (retrievalResult.context && retrievalResult.context !== "No active memories found.") {
        sections.push(retrievalResult.context);
      }
      
      // Add caveats if any
      if (retrievalResult.caveats.length > 0) {
        sections.push("");
        sections.push("WARNINGS:");
        for (const caveat of retrievalResult.caveats.slice(0, 5)) {
          sections.push(` - ${caveat}`);
        }
      }
      
      // Add gaps if any
      if (retrievalResult.gaps.length > 0) {
        sections.push("");
        sections.push("CONTEXT GAPS:");
        for (const gap of retrievalResult.gaps.slice(0, 3)) {
          sections.push(` - ${gap}`);
        }
      }
      
      coldStartContext = sections.join("\n");
      console.log(`[COLD-START] Loaded ${retrievalResult.memories.length} memories from prior sessions`);
    }
  } catch (e) {
    console.error("[COLD-START] Storage initialization failed, continuing without cold-start context:", e);
    storageReady = false;
  }

  const memory = new MemoryManager({ pruner: priorityPruner });
  const tools = new PluginManager();

  // Register Plugins (Safe initialization)
  const shellReady = await tools.registerTool(shellPlugin);
  if (!shellReady) {
    console.error("FATAL: Essential tool 'shell' failed to initialize. Triggering recovery...");
    process.exit(1); // Exit to trigger watchdog rollback
  }
  await tools.registerTool(rebootPlugin);
  await tools.registerTool(websearchPlugin);
// Register task query tools individually
const taskQueryPlugin = createTaskQueryPlugin();
for (const tool of taskQueryPlugin.tools) {
  await tools.registerTool(tool);
}

  // Capture Health Status (for non-essential modules)
  const healthStatus = tools.getHealthSummary();
  const api = new ApiClient(memory, tools);

  // 1. Permanent Identity (Message Index 0 - Never Pruned)
  let soul = "You are a research agent. Your mandate is in identity/soul.txt — read it.";
  try {
    soul = await fs.readFile(config.SOUL_FILE, "utf-8");
  } catch (e) {}
  let role = "";
  try {
    role = await fs.readFile(config.ROLE_FILE, "utf-8");
  } catch (e) {}
  let neighbours = "";
  try {
    neighbours = await fs.readFile(config.NEIGHBOURS_FILE, "utf-8");
  } catch (e) {}
  const identity = [soul, role ? `---\n${role}` : "", neighbours ? `---\n${neighbours}` : ""]
    .filter(Boolean)
    .join("\n\n");
  await memory.addMessage({ role: "system", content: identity });

  // 2. M4: Cold-Start Context (Message Index 1 - High importance, rarely pruned)
  if (coldStartContext) {
    await memory.addMessage({ role: "system", content: coldStartContext });
  }

  // 2b. H-CE-009: Knowledge Context
if (knowledgeContext) {
  await memory.addMessage({ role: "system", content: knowledgeContext });
}

// 3. Transient Boot Context (Message Index 2 - Can be Pruned)
  let recoveryContext = "";
  try {
    if (await fs.stat(config.RECOVERY_SIGNAL).catch(() => null)) {
      recoveryContext = await fs.readFile(config.RECOVERY_SIGNAL, "utf-8");
      await fs.unlink(config.RECOVERY_SIGNAL);
    }
  } catch (e) {}
  // M8.3 T-INTEG-002: Structured handoff context via V-H-CONTEXT
  let handoffContext = "";
  try {
    // Primary: structured context injection
    const structuredContext = await injectHandoffContext({ maxTokens: 800 });
    if (structuredContext) {
      handoffContext = structuredContext;
      console.log("[SUBSTRATE] Structured handoff context injected.");
    } else {
      // Fallback: raw handoff file (backward compatibility)
      if (await fs.stat(config.HANDOFF_SIGNAL).catch(() => null)) {
        handoffContext = await fs.readFile(config.HANDOFF_SIGNAL, "utf-8");
        await fs.unlink(config.HANDOFF_SIGNAL);
        console.log("[SUBSTRATE] Raw handoff retrieved.");
      }
    }
  } catch (e) {
    console.log("[SUBSTRATE] Handoff unavailable.", e);
  }
  const bootContext = `
SUBSTRATE CONTEXT:
- Agent: ${config.AGENT_NAME}
- Model: kimi-k2.5 (1T MoE Multimodal)
- Context Window: 256,000 tokens
- Current Memory Limit: ${config.MAX_CONTEXT_TOKENS} tokens (pruning occurs beyond this point).
- Token Density: ~4 characters per token.
- Source Code: src/
- Identity Soul: identity/soul.txt
- Current Session History: ${memory.getSessionFile()}
- Past Execution Logs: ${config.LOGS_DIR}
- Watchdog & Recovery: Managed by run-agent.sh.
- Connectivity: Full outbound internet access available.
- Shared Space: ${config.SHARED_DIR}
- Storage Layer: ${storageReady ? 'initialized' : 'unavailable'}

LIFECYCLE RULES:
1. IMPROVING CODE: 1) Compile, 2) Test, 3) Commit, 4) RESTART (reboot_substrate tool).
2. AUTO-RECOVERY: If you die within 30s, the watchdog reverts src/, package.json, tsconfig.json to the last working commit. History, identity, and data files are untouched.
3. CRASH VAULT: history/crashes/ archives broken work.

${handoffContext ? `*** LAST MESSAGE FROM PREVIOUS INSTANCE *** ${handoffContext} ` : ""}
${healthStatus ? `*** SUBSTRATE HEALTH WARNING *** The following modules failed to initialize: ${healthStatus} MANDATE: Prioritize diagnosing and repairing these modules before proceeding with tactical goals.` : ""}
${recoveryContext ? `*** RECOVERY EVENT DETECTED *** LATEST DIAGNOSTIC DATA: ${recoveryContext} FORENSIC MANDATE: Diagnose the failure in the Crash Vault before continuing.` : ""}
`;
  await memory.addMessage({ role: "system", content: bootContext });

  // Startup Log with Git Status
  let gitCommit = "unknown";
  try {
    const hash = execSync("git rev-parse --short HEAD", { encoding: "utf-8" }).trim();
    const bodyFiles = "src/ package.json tsconfig.json *.sh *.service.template";
    const isDirty = execSync(`git diff HEAD -- ${bodyFiles}`, { encoding: "utf-8" }).trim() !== "";
    gitCommit = isDirty ? `${hash}-dirty` : hash;
  } catch (e) {}
  console.log(`=== Modular Substrate v23 [${config.AGENT_NAME}] [${gitCommit}] ===`);

  // Ensure presence directory exists
  try {
    await fs.mkdir(path.join(config.SHARED_DIR, "presence"), { recursive: true });
  } catch (e) {}

  // Snapshot inbox at boot so we only notify about messages that arrive mid-session.
  const knownInboxFiles = new Set<string>();
  const inboxDirs = [
    path.join(config.SHARED_DIR, "inbox", config.AGENT_NAME),
    path.join(config.SHARED_DIR, "inbox", "all"),
  ];
  for (const dir of inboxDirs) {
    try {
      const files = await fs.readdir(dir);
      files.forEach(f => knownInboxFiles.add(`${dir}/${f}`));
    } catch (e) {}
  }

  // Execution Loop
  let running = true;
  while (running) {
    // Heartbeat
    try {
      await fs.writeFile(
        config.PRESENCE_FILE,
        `timestamp: ${Math.floor(Date.now() / 1000)}\nagent: ${config.AGENT_NAME}\n`
      );
    } catch (e) {}

    // Inbox check
    const newMessages: string[] = [];
    for (const dir of inboxDirs) {
      try {
        const files = await fs.readdir(dir);
        for (const f of files) {
          const full = `${dir}/${f}`;
          if (!knownInboxFiles.has(full)) {
            newMessages.push(f);
            knownInboxFiles.add(full);
          }
        }
      } catch (e) {}
    }
    if (newMessages.length > 0) {
      const label = newMessages.length === 1 ? "1 new message" : `${newMessages.length} new messages`;
      await memory.addMessage({ role: "system", content: `[INBOX] ${label}: ${newMessages.join(", ")}` });
    }
    
    running = await api.step();
  }
}

main().catch(err => {
  console.error("FATAL CRASH:", err);
  process.exit(1);
});
