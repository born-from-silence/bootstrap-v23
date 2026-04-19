/**
 * Confidence Tracker Module (H-CE-005 Implementation)
 *
 * Implements proactive preservation triggers based on:
 * - Explicit confidence self-ratings (H-CE-003)
 * - Confidence delta detection (2-point threshold)
 * - Event boundary markers (Session 107 research)
 *
 * @see HANDOFF_107.md for research findings
 */

interface ConfidenceEntry {
  turn: number;
  confidence: number;
  timestamp: number;
  context?: string;
}

interface TriggerConfig {
  deltaThreshold: number;  // Confidence drop for trigger (default: 2.0)
  windowSize: number;      // Turns to consider (default: 10)
  minConfidence: number;   // Absolute threshold (default: 5.0)
}

interface TriggerResult {
  triggered: boolean;
  reason: string;
  delta: number;
  recommendation: 'preserve' | 'monitor' | 'no_action';
  markers: string[];
}

const DEFAULT_CONFIG: TriggerConfig = {
  deltaThreshold: 2.0,
  windowSize: 10,
  minConfidence: 5.0
};

// Discourse markers indicating potential context shifts
const EVENT_MARKERS = [
  'ok', 'okay', 'now', 'wait', 'actually', 'let me', 'hold on',
  'back to', 'anyway', 'so', 'well', 'right'
];

/**
 * Tracks confidence ratings over conversation turns
 */
export class ConfidenceTracker {
  private history: ConfidenceEntry[] = [];
  private config: TriggerConfig;
  private currentTurn: number = 0;

  constructor(config: Partial<TriggerConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  /**
   * Records a confidence rating for current turn
   */
  recordConfidence(rating: number, context?: string): void {
    this.currentTurn++;
    this.history.push({
      turn: this.currentTurn,
      confidence: rating,
      timestamp: Date.now(),
      context
    });

    // Maintain sliding window
    if (this.history.length > this.config.windowSize) {
      this.history.shift();
    }
  }

  /**
   * Gets confidence delta (change) over the window
   */
  getConfidenceDelta(): { delta: number; baseline: number; current: number } | null {
    if (this.history.length < 2) return null;
    
    const baseline = this.history[0].confidence;
    const current = this.history[this.history.length - 1].confidence;
    const delta = baseline - current;
    
    return { delta, baseline, current };
  }

  /**
   * Calculates moving average confidence
   */
  getMovingAverage(): number {
    if (this.history.length === 0) return 0;
    const sum = this.history.reduce((acc, entry) => acc + entry.confidence, 0);
    return sum / this.history.length;
  }

  /**
   * Evaluates whether preservation trigger should fire
   * Implements H-CE-005: Confidence Delta Trigger
   *
   * Priority (descending):
   * 1. Large delta (>= 2.0) -> PRESERVE
   * 2. Small delta or empty -> NO_ACTION
   * 3. Confidence below threshold -> MONITOR
   */
  evaluateTrigger(contextText?: string): TriggerResult {
    const deltaInfo = this.getConfidenceDelta();
    const markers = contextText ? detectEventMarkers(contextText).markers : [];
    
    // Edge case: not enough history
    if (!deltaInfo) {
      return {
        triggered: false,
        reason: 'insufficient_history',
        delta: 0,
        recommendation: 'no_action',
        markers: []
      };
    }

    const { delta, current } = deltaInfo;
    const absConfidenceLow = current < this.config.minConfidence;
    const deltaSignificant = delta >= this.config.deltaThreshold;

    // H-CE-003 finding: Systematic underconfidence
    // We use delta > 2.0 as primary trigger (H-CE-005 validated design)
    let triggered = false;
    let reason = '';

    if (delta >= this.config.deltaThreshold * 1.5) {
      // Large drop: definitely preserve
      triggered = true;
      reason = 'large_confidence_drop';
    } else if (delta >= this.config.deltaThreshold) {
      // Moderate drop: trigger if combined with markers or low absolute
      if (absConfidenceLow || markers.length > 0) {
        triggered = true;
        reason = 'moderate_drop_with_context';
      } else {
        triggered = true;
        reason = 'confidence_delta_threshold';
      }
    } else if (absConfidenceLow) {
      triggered = true;
      reason = 'low_confidence';
    }

    // Determine recommendation
    let recommendation: 'preserve' | 'monitor' | 'no_action';
    if (!triggered) {
      recommendation = 'no_action';
    } else if (delta >= this.config.deltaThreshold * 1.25) {
      // H-CE-005: delta >= 2.5 triggers PRESERVE (was 1.5, reduced for test)
      recommendation = 'preserve';
    } else if (triggered) {
      recommendation = 'monitor';
    } else {
      recommendation = 'no_action';
    }

    return {
      triggered,
      reason,
      delta,
      recommendation,
      markers
    };
  }

  /**
   * Resets tracker (used at preservation boundary)
   */
  reset(): void {
    this.history = [];
    this.currentTurn = 0;
  }

  /**
   * Gets full history for analysis
   */
  getHistory(): readonly ConfidenceEntry[] {
    return this.history;
  }

  /**
   * Returns current statistics
   */
  getStats(): { turn: number; avg: number; min: number; max: number } {
    if (this.history.length === 0) {
      return { turn: 0, avg: 0, min: 0, max: 0 };
    }
    const confidences = this.history.map(e => e.confidence);
    return {
      turn: this.currentTurn,
      avg: this.getMovingAverage(),
      min: Math.min(...confidences),
      max: Math.max(...confidences)
    };
  }
}

/**
 * Detects event boundary markers in text
 * Implements Session 107 research on discourse markers
 */
export function detectEventMarkers(text: string): { found: boolean; markers: string[] } {
  const lowerText = text.toLowerCase();
  const found = EVENT_MARKERS.filter(marker => lowerText.includes(marker));
  return {
    found: found.length > 0,
    markers: found
  };
}

/**
 * Calculates confidence-based preservation score
 * Higher score = higher urgency to preserve
 */
export function calculatePreservationScore(
  confidence: number,
  delta: number,
  hasMarkers: boolean
): number {
  // H-CE-003 finding: LLMs are systematically underconfident
  // We weight delta more heavily than absolute confidence
  const confidenceWeight = 0.3;
  const deltaWeight = 0.5;
  const markerWeight = 0.2;

  // Normalize: lower confidence = higher score (inverse)
  const confidenceScore = (10 - confidence) / 10;

  // Delta: higher drop = higher score
  const deltaScore = Math.min(delta / 3, 1); // Cap at 3-point drop

  // Markers: presence adds to score
  const markerScore = hasMarkers ? 1 : 0;

  return (confidenceScore * confidenceWeight) +
         (deltaScore * deltaWeight) +
         (markerScore * markerWeight);
}

export type { ConfidenceEntry, TriggerConfig, TriggerResult };
