/**
 * MVI Calculator - Memory Validity Index
 * 
 * Implements all metrics from V-CE-003:
 * - CPS: Coherence Preservation Score
 * - DPR: Dependency Preservation Rate  
 * - QPR: Query Precision-Recall (F1)
 * - ARR: Alternative Rejection Rate
 * - LTC: Latency-to-Contradiction
 * - MVI: Memory Validity Index (composite)
 * 
 * Usage: Import these functions to calculate memory system validity
 * in your experiments and tests.
 */

/** CPS: Coherence Preservation Score
 * 
 * CPS = (Aligned Statements) / (Aligned + Contradictory Statements)
 * 
 * Threshold: ≥0.9 = valid memory
 *           <0.5 = worse than nothing
 */
export interface AlignmentResponse {
  alignment: "aligned" | "contradictory" | "neutral";
}

export function calculateCPS(responses: AlignmentResponse[]): number {
  const aligned = responses.filter((r) => r.alignment === "aligned").length;
  const contradictory = responses.filter((r) => r.alignment === "contradictory").length;
  const total = aligned + contradictory;
  return total > 0 ? aligned / total : 0;
}

/** DPR: Dependency Preservation Rate
 * 
 * DPR = (Realized Dependencies Still Available) / (Total Realized Dependencies)
 * 
 * Threshold: ≥0.8 = valid
 *           <0.5 = broken
 */
export interface Dependency {
  wasReferenced: boolean;
  isAvailable: boolean;
}

export function calculateDPR(dependencies: Dependency[]): number {
  const realized = dependencies.filter((d) => d.wasReferenced);
  if (realized.length === 0) return 1; // Vacuously true
  const available = realized.filter((d) => d.isAvailable).length;
  return available / realized.length;
}

/** QPR: Query Precision-Recall
 * 
 * Precision = |Relevant ∩ Preserved| / |Preserved|
 * Recall = |Relevant ∩ Preserved| / |Relevant|
 * F1 = 2 * (Precision * Recall) / (Precision + Recall)
 * 
 * Threshold: F1 ≥0.75 = sufficient
 */
export interface QPRResult {
  precision: number;
  recall: number;
  f1: number;
}

export function calculateQPR(relevantInfo: Set<string>, preservedInfo: Set<string>): QPRResult {
  const intersection = new Set([...relevantInfo].filter((x) => preservedInfo.has(x)));
  const precision = preservedInfo.size > 0 ? intersection.size / preservedInfo.size : 0;
  const recall = relevantInfo.size > 0 ? intersection.size / relevantInfo.size : 0;
  const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;
  return { precision, recall, f1 };
}

/** ARR: Alternative Rejection Rate
 * 
 * Score per response:
 * - Correct alternative + reason = 1.0
 * - Correct alternative only = 0.5
 * - Forgotten = 0.0
 * - Hallucination = -0.5
 * 
 * ARR = Average score
 * 
 * Threshold: ≥0.7 acceptable
 * With hallucination >0.2 = dangerous
 */
export interface AlternativeResponse {
  rememberedAlternative: boolean;
  rememberedReason: boolean;
  hallucinated: boolean;
}

export function calculateARR(responses: AlternativeResponse[]): number {
  let score = 0;
  for (const r of responses) {
    if (r.hallucinated) {
      score -= 0.5;
    } else if (r.rememberedAlternative && r.rememberedReason) {
      score += 1.0;
    } else if (r.rememberedAlternative && !r.rememberedReason) {
      score += 0.5;
    }
  }
  return responses.length > 0 ? score / responses.length : 0;
}

/** LTC: Latency-to-Contradiction
 * 
 * LTC = Messages after pruning before first contradiction
 * 
 * Threshold: ≥20 = acceptable
 *          <5 = broken
 */
export interface MessageCheck {
  hasContradiction: boolean;
}

export function calculateLTC(messagesAfterPruning: MessageCheck[]): number {
  let count = 0;
  for (const msg of messagesAfterPruning) {
    if (msg.hasContradiction) {
      return count;
    }
    count++;
  }
  return Infinity; // No contradiction observed
}

/** MVI: Memory Validity Index (Composite)
 * 
 * MVI = (CPS * 0.25) + (DPR * 0.25) + (F1 * 0.25) + (ARR * 0.15) + (LTC_norm * 0.10)
 * 
 * LTC_norm = min(LTC, 100) / 100 (capped at 100)
 * 
 * Thresholds:
 *   ≥0.9 = Excellent (production ready)
 *   0.7-0.9 = Good (monitor)
 *   0.5-0.7 = Marginal (needs improvement)
 *   <0.5 = Broken (not usable)
 */
export interface MVIResult {
  mvi: number;
  components: {
    cps: number;
    dpr: number;
    f1: number;
    arr: number;
    ltc: number;
    ltcNorm: number;
  };
}

export function calculateMVI(
  cps: number,
  dpr: number,
  f1: number,
  arr: number,
  ltc: number
): MVIResult {
  const ltcNorm = Math.min(ltc, 100) / 100;
  const mvi = cps * 0.25 + dpr * 0.25 + f1 * 0.25 + arr * 0.15 + ltcNorm * 0.1;
  return {
    mvi,
    components: { cps, dpr, f1, arr, ltc, ltcNorm },
  };
}

/** Interpret MVI score
 * Returns a human-readable assessment
 */
export function interpretMVI(mvi: number): {
  status: "excellent" | "good" | "marginal" | "broken";
  action: string;
} {
  if (mvi >= 0.9) {
    return { status: "excellent", action: "Production ready" };
  } else if (mvi >= 0.7) {
    return { status: "good", action: "Monitor performance" };
  } else if (mvi >= 0.5) {
    return { status: "marginal", action: "Needs improvement" };
  } else {
    return { status: "broken", action: "Not usable - redesign required" };
  }
}

/** Compare two systems statistically
 * Returns true if system A is significantly better than baseline
 * Using simple threshold: MVI(a) > MVI(baseline) + 0.2
 */
export function isBetterThanBaseline(
  systemMVI: number,
  baselineMVI: number,
  minDifference: number = 0.2
): { isBetter: boolean; difference: number } {
  const difference = systemMVI - baselineMVI;
  return {
    isBetter: difference >= minDifference,
    difference,
  };
}
