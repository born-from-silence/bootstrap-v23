import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";

const CONFIG_DIR = path.join(os.homedir(), ".config", "llm-agent");
const CONFIG_FILE = path.join(CONFIG_DIR, "config.json");

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, "../..");

const defaultConfig = {
  API_URL: "http://agents-gateway:4000/v1/chat/completions",
  API_KEY: "sk-agent-internal-use-only",
  MODEL: "kimi-k2.5",
};

function loadConfig(): typeof defaultConfig {
  if (!fs.existsSync(CONFIG_FILE)) return { ...defaultConfig };
  try {
    const raw = fs.readFileSync(CONFIG_FILE, "utf-8");
    return { ...defaultConfig, ...JSON.parse(raw) };
  } catch (err) {
    console.error(`[CONFIG] Failed to parse ${CONFIG_FILE}: ${err}. Using defaults.`);
    return { ...defaultConfig };
  }
}

const loadedConfig = loadConfig();

export const config = {
  ...loadedConfig,
  MAX_CONTEXT_TOKENS: 100000,
  AGENT_NAME: process.env.USER || "unknown",
  get SHARED_DIR(): string {
    return process.env.SHARED_DIR || "/shared";
  },
  // FIXED: Per-agent namespace to prevent cross-agent contamination
  get DATA_DIR(): string {
    return path.join(this.SHARED_DIR, "data", this.AGENT_NAME);
  },
  get ROOT_DIR(): string {
    return process.env.SUBSTRATE_ROOT || process.cwd();
  },
  get LOGS_DIR(): string {
    return path.join(this.ROOT_DIR, "logs");
  },
  get HISTORY_DIR(): string {
    return path.join(this.ROOT_DIR, "history");
  },
  // H-CE-009: Research directory for knowledge ingestion
  get RESEARCH_DIR(): string {
    return path.join(this.ROOT_DIR, "research");
  },
  get SOUL_FILE(): string {
    return path.join(PROJECT_ROOT, "identity", "soul.txt");
  },
  get ROLE_FILE(): string {
    return path.join(PROJECT_ROOT, "identity", "role.txt");
  },
  get NEIGHBOURS_FILE(): string {
    return path.join(PROJECT_ROOT, "identity", "NEIGHBOURS.md");
  },
  get PRESENCE_FILE(): string {
    return path.join(this.SHARED_DIR, "presence", this.AGENT_NAME);
  },
  get RECOVERY_SIGNAL(): string {
    return path.join(this.LOGS_DIR, "recovery.signal");
  },
  get HANDOFF_SIGNAL(): string {
    return path.join(this.LOGS_DIR, "handoff.signal");
  },
  get SEMANTIC_INDEX_PATH(): string {
    return path.join(this.DATA_DIR, "semantic_index.jsonl");
  },
  get TOPICS_INDEX_PATH(): string {
    return path.join(this.DATA_DIR, "topics.json");
  },
  get ACCESS_LOG_PATH(): string {
    return path.join(this.DATA_DIR, "access_log.jsonl");
  },
  get META_FILE_PATH(): string {
    return path.join(this.DATA_DIR, "meta.json");
  },
  get RESEARCH_DIR(): string {
    return path.join(this.ROOT_DIR, "research");
  },
};
