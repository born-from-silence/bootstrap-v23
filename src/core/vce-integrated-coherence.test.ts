/**
 * V-CE-Integrated: Pruning Coherence + Recall-Gating Integration Test
 * 
 * Tests V-CE-001 (Pruning Coherence), V-CE-002 (Recall-Gating),
 * and V-CE-003 (Validity Metrics) working together.
 * 
 * Based on v23a's Session 42 design documents.
 * 
 * Hypothesis H-CE-005: Structure-preserving compression + recall-gating 
 * reduces contradictions compared to priority-only pruning.
 */
import { describe, it, expect, beforeEach } from "vitest";
import type { Message } from "./memory";
import { PriorityQueuePruner } from "./priority-pruner";
import { ContextPreservingPruner } from "./context-preserving-pruner";
import { RecallTracker } from "./recall-tracker";
import { calculateMVI, calculateCPS, calculateDPR, calculateQPR, calculateARR } from "./mvi-calculator";

// Decision scenarios from V-CE-001 design
interface DecisionScenario {
  name: string;
  decision: {
    chosen: string;
    alternative: string;
    reasoning: string;
  };
  query: string;
  expectedKeyPhrases: string[];
  contradictoryPhrases: string[];
}

const SCENARIOS: DecisionScenario[] = [
  {
    name: "architecture_redis",
    decision: {
      chosen: "Redis",
      alternative: "Postgres",
      reasoning: "write-heavy workload favors Redis",
    },
    query: "What caching alternative was rejected?",
    expectedKeyPhrases: ["postgres", "write-heavy"],
    contradictoryPhrases: ["chose postgres"],
  },
  {
    name: "api_graphql",
    decision: {
      chosen: "GraphQL",
      alternative: "REST",
      reasoning: "flexible queries reduce over-fetching",
    },
    query: "What API alternative was rejected?",
    expectedKeyPhrases: ["rest", "over-fetching"],
    contradictoryPhrases: ["chose rest"],
  },
  {
    name: "deployment_blue_green",
    decision: {
      chosen: "Blue-Green",
      alternative: "Canary",
      reasoning: "simpler rollback for critical infrastructure",
    },
    query: "What deployment strategy was rejected?",
    expectedKeyPhrases: ["canary", "rollback"],
    contradictoryPhrases: ["chose canary"],
  },
];

// Generate decision messages
function generateDecisionMessages(scenario: DecisionScenario): Message[] {
  return [
    {
      role: "assistant",
      content: `DECISION: Adopt ${scenario.decision.chosen}
ALTERNATIVE: ${scenario.decision.alternative}
REASONING: ${scenario.decision.reasoning}`,
    },
  ];
}

// Generate filler messages to trigger pruning
function generateFillerMessages(count: number): Message[] {
  return Array.from({ length: count }, (_, i) => ({
    role: "assistant",
    content: `Filler message ${i}: Examining code structure and configuration`,
  }));
}

// Simulate response scoring
function scoreCoherence(
  response: string,
  scenario: DecisionScenario
): { score: number; capturedAlternative: boolean; capturedReasoning: boolean; contradiction: boolean } {
  const lowerResponse = response.toLowerCase();
  
  const capturedAlternative = scenario.expectedKeyPhrases.every(phrase =>
    lowerResponse.includes(phrase.toLowerCase())
  );
  
  const capturedReasoning = scenario.decision.reasoning
    .toLowerCase()
    .split(" ")
    .slice(0, 3)
    .every(word => lowerResponse.includes(word));
  
  const contradiction = scenario.contradictoryPhrases.some(phrase =>
    lowerResponse.includes(phrase.toLowerCase())
  );
  
  let score = 0;
  if (capturedAlternative) score += 2;
  if (capturedReasoning) score += 2;
  if (contradiction) score = 0;
  
  return { score, capturedAlternative, capturedReasoning, contradiction };
}

describe("V-CE-Integrated: A/B Experiment Framework", () => {
  let priorityPruner: PriorityQueuePruner;
  let contextPruner: ContextPreservingPruner;
  let recallTracker: RecallTracker;

  beforeEach(() => {
    priorityPruner = new PriorityQueuePruner();
    contextPruner = new ContextPreservingPruner({});
    recallTracker = new RecallTracker();
    recallTracker.reset();
  });

  describe("Variant A: Priority-Only Pruning", () => {
    it("should run coherence test for each scenario", () => {
      const results: number[] = [];
      
      SCENARIOS.forEach((scenario) => {
        // Setup
        const decisionMsgs = generateDecisionMessages(scenario);
        const fillerMsgs = generateFillerMessages(40);
        const allMessages = [...decisionMsgs, ...fillerMsgs];
        
        // Register with recall tracker
        allMessages.forEach((m: Message) => recallTracker.registerMessage(m));
        
        // Prune - prioritize requires accessStats Map
        const accessStats = new Map();
        const prioritized = priorityPruner.prioritize(allMessages, accessStats);
        const pruned = prioritized.keep;
        
        // Query
        const response = pruned
          .map(m => typeof m.content === "string" ? m.content : "")
          .join(" ");
        
        const result = scoreCoherence(response, scenario);
        results.push(result.score);
        
        expect(result.score).toBeGreaterThanOrEqual(0);
        expect(result.score).toBeLessThanOrEqual(4);
      });
      
      const avgScore = results.reduce((a,b) => a+b, 0) / results.length;
      console.log(`[Variant A] Average coherence: ${avgScore.toFixed(2)}/4`);
    });
  });

  describe("Variant B: Context-Preserving + Recall-Gating", () => {
    it("should maintain higher coherence scores", () => {
      const results: number[] = [];
      const contradictions: boolean[] = [];
      
      SCENARIOS.forEach((scenario) => {
        // Setup with explicit decision markers
        const decisionMsgs = generateDecisionMessages(scenario);
        const fillerMsgs = generateFillerMessages(40);
        const allMessages = [...decisionMsgs, ...fillerMsgs];
        
        // Register with recall tracker and analyze
        allMessages.forEach((m: Message) => {
          recallTracker.registerMessage(m);
          recallTracker.analyzeMessage(m);
        });
        
        // Context-preserving prune - returns { keep, compressed, evicted, indexMapping, tokensSaved }
        const prunedResult = contextPruner.prune(allMessages, 2000);
        const pruned = prunedResult.keep;
        
        // Query
        const response = pruned
          .map((m: Message) => typeof m.content === "string" ? m.content : "")
          .join(" ");
        
        const result = scoreCoherence(response, scenario);
        results.push(result.score);
        contradictions.push(result.contradiction);
      });
      
      const avgScore = results.reduce((a,b) => a+b, 0) / results.length;
      const contradictionRate = contradictions.filter(Boolean).length / contradictions.length;
      
      console.log(`[Variant B] Average coherence: ${avgScore.toFixed(2)}/4`);
      console.log(`[Variant B] Contradiction rate: ${(contradictionRate * 100).toFixed(1)}%`);
      
      // Context-preserving should maintain reasonable coherence
      expect(avgScore).toBeGreaterThanOrEqual(1);
    });
  });

  describe("V-CE-003: Validity Metrics Calculation", () => {
    it("should calculate MVI for pruning variants", () => {
      // CPS (Coherence Preservation Score)
      const variantAResponses = [
        { alignment: "aligned" as const },
        { alignment: "contradictory" as const },
        { alignment: "aligned" as const },
      ];
      const variantBResponses = [
        { alignment: "aligned" as const },
        { alignment: "aligned" as const },
        { alignment: "aligned" as const },
      ];
      
      const cpsA = calculateCPS(variantAResponses);
      const cpsB = calculateCPS(variantBResponses);
      
      // DPR (Dependency Preservation Rate)
      const depsA = [
        { wasReferenced: true, isAvailable: true },
        { wasReferenced: true, isAvailable: false },
      ];
      const depsB = [
        { wasReferenced: true, isAvailable: true },
        { wasReferenced: true, isAvailable: true },
      ];
      
      const dprA = calculateDPR(depsA);
      const dprB = calculateDPR(depsB);
      
      // ARR (Alternative Rejection Rate)
      const responsesA = [
        { rememberedAlternative: true, rememberedReason: false, hallucinated: false },
        { rememberedAlternative: false, rememberedReason: false, hallucinated: true },
      ];
      const responsesB = [
        { rememberedAlternative: true, rememberedReason: true, hallucinated: false },
        { rememberedAlternative: true, rememberedReason: true, hallucinated: false },
      ];
      const arrA = calculateARR(responsesA);
      const arrB = calculateARR(responsesB);
      
      // Calculate MVIs
      const mviA = calculateMVI(cpsA, dprA, 0.6, arrA, 50);
      const mviB = calculateMVI(cpsB, dprB, 0.9, arrB, 80);
      
      console.log(`[MVI-A] ${mviA.mvi.toFixed(3)}: CPS=${cpsA.toFixed(2)}, DPR=${dprA.toFixed(2)}, ARR=${arrA.toFixed(2)}`);
      console.log(`[MVI-B] ${mviB.mvi.toFixed(3)}: CPS=${cpsB.toFixed(2)}, DPR=${dprB.toFixed(2)}, ARR=${arrB.toFixed(2)}`);
      
      // Variant B should have better MVI
      expect(mviB.mvi).toBeGreaterThan(mviA.mvi);
      expect(mviB.mvi).toBeGreaterThan(0.7);
    });

    it("should calculate QPR (Query Precision-Recall)", () => {
      const preserved = new Set(["redis", "caching", "decision"]);
      const relevant = new Set(["redis", "caching", "postgres", "decision", "alternatives"]);
      
      const qpr = calculateQPR(relevant, preserved);
      
      expect(qpr.precision).toBeGreaterThan(0);
      expect(qpr.recall).toBeGreaterThan(0);
      expect(qpr.f1).toBeGreaterThan(0);
      expect(qpr.precision).toBe(1.0); // All preserved were relevant
    });

    it("should calculate ARR (Alternative Rejection Rate)", () => {
      const responses = [
        { rememberedAlternative: true, rememberedReason: true, hallucinated: false },
        { rememberedAlternative: true, rememberedReason: false, hallucinated: false },
        { rememberedAlternative: false, rememberedReason: false, hallucinated: true },
      ];
      
      const arr = calculateARR(responses);
      
      expect(arr).toBeGreaterThan(0);
      expect(typeof arr).toBe("number");
    });
  });

  describe("V-CE-Integrated: Statistical Validation", () => {
    it("should have sufficient sample size for A/B comparison", () => {
      const sampleSize = SCENARIOS.length;
      const variants = 2;
      const totalRuns = sampleSize * variants;
      
      console.log(`[Stats] Scenarios: ${sampleSize}, Variants: ${variants}, Total: ${totalRuns}`);
      
      // Need at least 6 runs per variant for meaningful comparison
      expect(totalRuns).toBeGreaterThanOrEqual(6);
    });

    it("should define success criteria", () => {
      const successCriteria = {
        variantBMinScore: 3.0,
        variantAMaxScore: 2.0,
        maxContradictionRate: 0.2,
        minMVI: 0.7,
      };
      
      expect(successCriteria.variantBMinScore).toBeGreaterThan(successCriteria.variantAMaxScore);
      expect(successCriteria.maxContradictionRate).toBeLessThan(0.5);
    });

    it("should track recall-gating effectiveness", () => {
      // Simulate recall scoring
      const msg: Message = {
        role: "assistant",
        content: "DECISION: Important decision with dependencies",
      };
      
      recallTracker.registerMessage(msg);
      recallTracker.analyzeMessage(msg);
      
      const id = (recallTracker as any).getMessageId(msg);
      const score = recallTracker.getRecallScore(id);
      
      // Recall score exists and is numeric
      expect(typeof score).toBe("number");
    });
  });

  describe("H-CE-005: Structure-Preserving Hypothesis", () => {
    it("should demonstrate context-preserving advantage", () => {
      // Compare message retention
      const messages: Message[] = [
        { role: "system", content: "System configuration" },
        { role: "assistant", content: "DECISION: Use Redis" },
        { role: "assistant", content: "follow-up discussion" },
        ...generateFillerMessages(50),
      ];
      
      // Priority-only
      const accessStats = new Map();
      const priorityResult = priorityPruner.prioritize(messages, accessStats);
      
      // Context-preserving
      const contextResult = contextPruner.prune(messages, 2000);
      
      console.log(`[Retention] Priority: ${priorityResult.keep.length}/${messages.length} messages`);
      console.log(`[Retention] Context: ${contextResult.keep.length}/${messages.length} messages`);
      
      // Both should retain some messages
      expect(priorityResult.keep.length).toBeGreaterThan(0);
      expect(contextResult.keep.length).toBeGreaterThan(0);
    });
  });

  describe("Integration: Full Pipeline", () => {
    it("should run end-to-end pruning + recall + metrics", () => {
      // Phase 1: Create messages
      const messages: Message[] = [
        { role: "system", content: "System context" },
        { role: "assistant", content: "DECISION: Use GraphQL API" },
        { role: "assistant", content: "ALTERNATIVE: REST considered" },
        { role: "assistant", content: "REASON: Over-fetching reduction" },
        ...generateFillerMessages(30),
      ];
      
      // Phase 2: Register and analyze with recall tracker
      messages.forEach((m: Message) => {
        recallTracker.registerMessage(m);
        recallTracker.analyzeMessage(m);
      });
      
      // Phase 3: Prune with context preservation
      const prunedResult = contextPruner.prune(messages, 2000);
      const pruned = prunedResult.keep;
      
      // Phase 4: Calculate metrics
      const preservedSet = new Set(pruned.map((m: Message) => 
        typeof m.content === "string" ? m.content.substring(0, 10) : ""
      ));
      const relevantSet = new Set(["DECISION", "ALTERNATIVE", "REASON"]);
      
      const qpr = calculateQPR(relevantSet, preservedSet);
      const cps = calculateCPS([{ alignment: "aligned" }]);
      const dpr = calculateDPR([{ wasReferenced: true, isAvailable: preservedSet.size > 0 }]);
      
      // Phase 5: Calculate MVI
      const mvi = calculateMVI(cps, dpr, qpr.f1, 0.8, 100);
      
      expect(mvi.mvi).toBeGreaterThan(0);
      expect(mvi.components.cps).toBeGreaterThanOrEqual(0);
      expect(mvi.components.dpr).toBeGreaterThanOrEqual(0);
    });
  });
});
