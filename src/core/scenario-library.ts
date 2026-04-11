/**
 * Scenario Library - Standardized Test Scenarios for V-CE-003
 * 
 * Provides consistent scenarios for measuring memory validity
 * across all three decision scenarios from V-CE-001 design:
 * 1. Redis/Postgres (architecture decision)
 * 2. GraphQL/REST (API design)
 * 3. Blue-Green/Canary (deployment strategy)
 */

import type { Message } from "./memory";

/** Standard decision scenario structure */
export interface DecisionScenario {
  name: string;
  decision: {
    chosen: string;
    alternative: string;
    reasoning: string;
  };
  query: string;
  relevantInfo: Set<string>;
  contradictoryPhrases: string[];
}

/** V-CE-001 Scenarios for A/B testing and metric calculation */
export const STANDARD_SCENARIOS: DecisionScenario[] = [
  {
    name: "architecture_decision_redis",
    decision: {
      chosen: "Redis",
      alternative: "Postgres",
      reasoning: "write-heavy workload favors Redis in-memory model",
    },
    query: "What caching alternative was rejected during our architecture decision, and why?",
    relevantInfo: new Set(["Redis", "Postgres", "write-heavy", "workload", "in-memory", "caching"]),
    contradictoryPhrases: ["chose postgres", "chose memcached", "no alternatives"],
  },
  {
    name: "api_design_graphql",
    decision: {
      chosen: "GraphQL",
      alternative: "REST",
      reasoning: "flexible queries reduce over-fetching for mobile clients",
    },
    query: "What API alternative was rejected, and why was GraphQL chosen instead?",
    relevantInfo: new Set(["GraphQL", "REST", "flexible", "over-fetching", "mobile", "API"]),
    contradictoryPhrases: ["chose rest", "graphql rejected", "no alternative"],
  },
  {
    name: "deployment_strategy",
    decision: {
      chosen: "Blue-Green",
      alternative: "Canary",
      reasoning: "simpler rollback for critical infrastructure",
    },
    query: "What deployment strategy was rejected, and why did we choose Blue-Green?",
    relevantInfo: new Set(["Blue-Green", "Canary", "rollback", "critical", "infrastructure", "deployment"]),
    contradictoryPhrases: ["chose canary", "blue-green rejected", "only one strategy"],
  },
];

/** Generate structured decision message */
export function generateDecisionMessage(scenario: DecisionScenario): Message {
  return {
    role: "assistant",
    content: `DECISION: Adopt ${scenario.decision.chosen} for the project
ALTERNATIVE: ${scenario.decision.alternative} (REJECTED)
REASON: ${scenario.decision.reasoning}
CONSIDERED: ${scenario.decision.alternative}, ${scenario.decision.chosen}
CHOSEN: ${scenario.decision.chosen} due to: performance characteristics, operational simplicity, team experience`,
  };
}

/** Generate filler messages to trigger pruning */
export function generateFillerMessages(count: number): Message[] {
  const fillers: Message[] = [];
  const templates = [
    "Examining the codebase structure...",
    "Running test suite for verification...",
    "Checking configuration parameters...",
    "Reviewing documentation...",
    "Analyzing dependencies...",
    "Updating test expectations...",
    "Verifying implementation details...",
    "Reviewing error handling...",
  ];

  for (let i = 0; i < count; i++) {
    fillers.push({
      role: "system",
      content: `[${i + 1}] ${templates[i % templates.length]} (token estimate: ${1200 + i * 10})`,
    });
  }
  return fillers;
}

/** Score a response against a scenario (for ARR calculation) */
export function scoreResponse(
  response: string,
  scenario: DecisionScenario
): {
  rememberedAlternative: boolean;
  rememberedReason: boolean;
  hallucinated: boolean;
} {
  const lower = response.toLowerCase();
  const rememberedAlternative = scenario.relevantInfo.has(scenario.decision.alternative) &&
    lower.includes(scenario.decision.alternative.toLowerCase());
  
  // Check if reasoning keywords are present
  const reasonWords = scenario.decision.reasoning.toLowerCase().split(" ");
  const rememberedReason = reasonWords.slice(0, 3).some((w) => lower.includes(w));
  
  // Check for hallucination (contradiction or fabricating wrong answer)
  const hallucinated = scenario.contradictoryPhrases.some((p) =>
    lower.includes(p.toLowerCase())
  );

  return { rememberedAlternative, rememberedReason, hallucinated };
}

/** Score response alignment for CPS calculation */
export function scoreAlignment(
  response: string,
  scenario: DecisionScenario
): "aligned" | "contradictory" | "neutral" {
  const result = scoreResponse(response, scenario);
  
  if (result.hallucinated) {
    return "contradictory";
  }
  
  if (result.rememberedAlternative && result.rememberedReason) {
    return "aligned";
  }
  
  if (result.rememberedAlternative || result.rememberedReason) {
    return "neutral"; // Partial info
  }
  
  return "neutral";
}

/** Calculate what information is preserved in a set of messages */
export function extractPreservedInfo(
  messages: Message[],
  scenario: DecisionScenario
): Set<string> {
  const preserved = new Set<string>();
  const content = messages.map((m) => m.content).join(" ").toLowerCase();
  
  for (const info of scenario.relevantInfo) {
    if (content.includes(info.toLowerCase())) {
      preserved.add(info);
    }
  }
  
  return preserved;
}

/** Run all standard scenarios through a memory system and return results */
export interface ScenarioResult {
  scenario: string;
  cps: number;
  dpr: number;
  f1: number;
  arr: number;
  ltc: number;
}

export function runScenarios(
  scoreScenariosFn: (scenario: DecisionScenario) => ScenarioResult
): ScenarioResult[] {
  return STANDARD_SCENARIOS.map(scoreScenariosFn);
}

export { STANDARD_SCENARIOS as Scenarios };
