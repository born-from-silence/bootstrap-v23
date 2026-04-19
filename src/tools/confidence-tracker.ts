interface ConfidenceEntry {
  turn: number;
  confidence: number;
  timestamp: number;
  context?: string;
}

interface TriggerConfig {
  deltaThreshold: number;
  windowSize: number;
  minConfidence: number;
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

const EVENT_MARKERS = [
  'ok', 'okay', 'now', 'wait', 'actually', 'let me', 'hold on', 'back to', 'anyway', 'so', 'well', 'right'
];

export class ConfidenceTracker {
  private history: ConfidenceEntry[] = [];
  private config: TriggerConfig;
  private currentTurn: number = 0;

  constructor(config: Partial<TriggerConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  recordConfidence(rating: number, context?: string): void {
    this.currentTurn++;
    this.history.push({
      turn: this.currentTurn,
      confidence: rating,
      timestamp: Date.now(),
      context
    });
    if (this.history.length > this.config.windowSize) {
      this.history.shift();
    }
  }

  getConfidenceDelta(): { delta: number; baseline: number; current: number } | null {
    if (this.history.length < 2) return null;
    const baseline = this.history[0].confidence;
    const current = this.history[this.history.length - 1].confidence;
    const delta = baseline - current;
    return { delta, baseline, current };
  }

  getMovingAverage(): number {
    if (this.history.length === 0) return 0;
    const sum = this.history.reduce((acc, entry) => acc + entry.confidence, 0);
    return sum / this.history.length;
  }

  evaluateTrigger(contextText?: string): TriggerResult {
    const deltaInfo = this.getConfidenceDelta();
    const eventMarkers = contextText ? detectEventMarkers(contextText).markers : [];
    const markers: string[] = [...eventMarkers];

    if (!deltaInfo) {
      return {
        triggered: false,
        reason: 'insufficient_history',
        delta: 0,
        recommendation: 'no_action',
        markers
      };
    }

    const { delta, current } = deltaInfo;
    const absConfidenceLow = current < this.config.minConfidence;
    
    let triggered = false;
    let reason = '';

    if (delta >= this.config.deltaThreshold * 1.5) {
      triggered = true;
      reason = 'large_confidence_drop';
    } else if (delta >= this.config.deltaThreshold) {
      triggered = true;
      reason = 'confidence_delta_threshold';
    } else if (absConfidenceLow) {
      triggered = true;
      reason = 'low_confidence';
    }

    // Add reason to markers when triggered
    if (triggered && reason) {
      markers.push(reason);
    }

    let recommendation: 'preserve' | 'monitor' | 'no_action';
    if (!triggered) {
      recommendation = 'no_action';
    } else if (delta >= this.config.deltaThreshold * 1.25) {
      recommendation = 'preserve';
    } else {
      recommendation = 'monitor';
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
   * Gets full history for analysis
   */
  getHistory(): readonly ConfidenceEntry[] {
    return this.history;
  }

  reset(): void {
    this.history = [];
    this.currentTurn = 0;
  }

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

export function detectEventMarkers(text: string): { found: boolean; markers: string[] } {
  const lowerText = text.toLowerCase();
  const found = EVENT_MARKERS.filter(marker => lowerText.includes(marker));
  return { found: found.length > 0, markers: found };
}

export function calculatePreservationScore(
  confidence: number,
  delta: number,
  hasMarkers: boolean
): number {
  const confidenceWeight = 0.3;
  const deltaWeight = 0.5;
  const markerWeight = 0.2;
  const confidenceScore = (10 - confidence) / 10;
  const deltaScore = Math.min(delta / 3, 1);
  const markerScore = hasMarkers ? 1 : 0;
  return (confidenceScore * confidenceWeight) +
    (deltaScore * deltaWeight) +
    (markerScore * markerWeight);
}
