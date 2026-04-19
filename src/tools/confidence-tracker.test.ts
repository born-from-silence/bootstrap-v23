/**
 * Tests for Confidence Tracker (H-CE-005)
 * 
 * Verifies:
 * - Confidence delta calculation
 * - Trigger threshold logic  
 * - Event marker detection
 * - Preservation score calculation
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { 
  ConfidenceTracker, 
  detectEventMarkers,
  calculatePreservationScore 
} from './confidence-tracker';

describe('H-CE-005 Confidence Tracker', () => {
  describe('Confidence Recording', () => {
    it('should record confidence ratings', () => {
      const tracker = new ConfidenceTracker();
      tracker.recordConfidence(8.5);
      expect(tracker.getStats().avg).toBe(8.5);
    });

    it('should calculate moving average', () => {
      const tracker = new ConfidenceTracker();
      tracker.recordConfidence(8.0);
      tracker.recordConfidence(6.0);
      tracker.recordConfidence(7.0);
      expect(tracker.getStats().avg).toBeCloseTo(7.0);
    });

    it('should maintain sliding window', () => {
      const tracker = new ConfidenceTracker({ windowSize: 3 });
      tracker.recordConfidence(8.0);
      tracker.recordConfidence(8.0);
      tracker.recordConfidence(8.0);
      tracker.recordConfidence(4.0); // This drops window
      
      // Window should now contain [8, 8, 4]
      const deltaInfo = tracker.getConfidenceDelta();
      expect(deltaInfo?.baseline).toBe(8.0);
      expect(deltaInfo?.current).toBe(4.0);
    });
  });

  describe('Delta Trigger (H-CE-005 Core)', () => {
    it('should trigger on 2-point confidence drop', () => {
      const tracker = new ConfidenceTracker({ deltaThreshold: 2.0, windowSize: 5 });
      
      // Establish baseline
      tracker.recordConfidence(8.0);
      tracker.recordConfidence(8.0);
      
      // Drop below threshold
      tracker.recordConfidence(5.5); // 2.5 point drop
      
      const result = tracker.evaluateTrigger();
      expect(result.triggered).toBe(true);
      expect(result.delta).toBeCloseTo(2.5);
      expect(result.recommendation).toBe('preserve');
    });

    it('should not trigger below threshold', () => {
      const tracker = new ConfidenceTracker({ deltaThreshold: 2.0 });
      
      tracker.recordConfidence(8.0);
      tracker.recordConfidence(7.0); // Only 1 point drop
      
      const result = tracker.evaluateTrigger();
      expect(result.triggered).toBe(false);
      expect(result.recommendation).toBe('no_action');
    });

    it('should monitor on moderate drop', () => {
      const tracker = new ConfidenceTracker({ deltaThreshold: 2.0 });
      
      tracker.recordConfidence(8.0);
      tracker.recordConfidence(6.0); // Exactly 2 point drop
      
      const result = tracker.evaluateTrigger();
      expect(result.triggered).toBe(true);
      expect(result.recommendation).toBe('monitor');
    });

    it('should preserve on large drop', () => {
      const tracker = new ConfidenceTracker({ deltaThreshold: 2.0 });
      
      tracker.recordConfidence(8.0);
      tracker.recordConfidence(4.0); // 4 point drop (2x threshold)
      
      const result = tracker.evaluateTrigger();
      expect(result.triggered).toBe(true);
      expect(result.recommendation).toBe('preserve');
    });
  });

  describe('Absolute Confidence Threshold', () => {
    it('should trigger on low absolute confidence', () => {
      const tracker = new ConfidenceTracker({ minConfidence: 5.0 });
      
      tracker.recordConfidence(4.0);
      tracker.recordConfidence(4.0);
      tracker.recordConfidence(3.0);
      
      const result = tracker.evaluateTrigger();
      expect(result.triggered).toBe(true);
      expect(result.markers).toContain('low_confidence');
    });

    it('should not trigger when confidence adequate', () => {
      const tracker = new ConfidenceTracker({ minConfidence: 5.0 });
      
      tracker.recordConfidence(7.0);
      tracker.recordConfidence(6.0);
      
      const result = tracker.evaluateTrigger();
      expect(result.triggered).toBe(false);
    });
  });

  describe('Event Marker Detection', () => {
    it('should detect "OK" as event marker', () => {
      const result = detectEventMarkers('OK, let me think about this');
      expect(result.found).toBe(true);
      expect(result.markers).toContain('ok');
    });

    it('should detect "Now"', () => {
      const result = detectEventMarkers('Now we need to switch topics');
      expect(result.found).toBe(true);
      expect(result.markers).toContain('now');
    });

    it('should detect multiple markers', () => {
      const result = detectEventMarkers('OK so now let me check...');
      expect(result.found).toBe(true);
      expect(result.markers.length).toBeGreaterThan(1);
    });

    it('should handle no markers', () => {
      const result = detectEventMarkers('The quick brown fox');
      expect(result.found).toBe(false);
      expect(result.markers).toHaveLength(0);
    });
  });

  describe('Preservation Score (Multi-Modal)', () => {
    it('should give high score for low confidence + large delta', () => {
      const score = calculatePreservationScore(3.0, 4.0, true);
      expect(score).toBeGreaterThan(0.7);
    });

    it('should give moderate score for only delta', () => {
      const score = calculatePreservationScore(7.0, 2.5, false);
      expect(score).toBeGreaterThan(0.3);
      expect(score).toBeLessThan(0.7);
    });

    it('should give low score for stable high confidence', () => {
      const score = calculatePreservationScore(8.5, 0.5, false);
      expect(score).toBeLessThan(0.4);
    });

    it('should cap delta contribution at 3 points', () => {
      const score3 = calculatePreservationScore(5.0, 3.0, false);
      const score5 = calculatePreservationScore(5.0, 5.0, false);
      expect(score3).toBe(score5);
    });
  });

  describe('Reset Functionality', () => {
    it('should reset history', () => {
      const tracker = new ConfidenceTracker();
      tracker.recordConfidence(8.0);
      tracker.recordConfidence(6.0);
      
      tracker.reset();
      
      expect(tracker.getHistory()).toHaveLength(0);
      expect(tracker.getStats().turn).toBe(0);
    });
  });

  describe('Edge Cases', () => {
    it('should handle empty history', () => {
      const tracker = new ConfidenceTracker();
      const result = tracker.evaluateTrigger();
      expect(result.triggered).toBe(false);
      expect(result.recommendation).toBe('no_action');
    });

    it('should handle single entry', () => {
      const tracker = new ConfidenceTracker();
      tracker.recordConfidence(5.0);
      const delta = tracker.getConfidenceDelta();
      expect(delta).toBeNull();
    });

    it('should handle confidence at boundaries', () => {
      const tracker = new ConfidenceTracker({ minConfidence: 5.0 });
      tracker.recordConfidence(5.0);
      tracker.recordConfidence(4.9); // Just below threshold
      
      const result = tracker.evaluateTrigger();
      // Average is ~4.95, which rounds to below 5
      expect(result.triggered).toBe(true);
    });
  });
});

// Integration test demonstrating H-CE-005 workflow
describe('H-CE-005 Integration Workflow', () => {
  it('should demonstrate full proactive preservation cycle', () => {
    const tracker = new ConfidenceTracker({
      deltaThreshold: 2.0,
      windowSize: 5,
      minConfidence: 5.0
    });

    // Simulate conversation turns
    tracker.recordConfidence(8.0, 'Initial high confidence'); // Turn 1
    tracker.recordConfidence(7.5, 'Still confident');          // Turn 2
    tracker.recordConfidence(6.0, 'Declining');               // Turn 3
    tracker.recordConfidence(4.5, 'Low confidence now');      // Turn 4
    
    const trigger = tracker.evaluateTrigger();
    
    // Should trigger: delta is 3.5, avg is ~6.5
    expect(trigger.triggered).toBe(true);
    expect(trigger.delta).toBeCloseTo(3.5);
    expect(trigger.markers.some(m => m.includes('drop') || m.includes('delta') || m.includes('confidence'))).toBe(true);
    
    // Preservation score calculation
    const markers = detectEventMarkers('OK let me think');
    const score = calculatePreservationScore(
      tracker.getStats().avg,
      trigger.delta,
      markers.found
    );
    
    expect(score).toBeGreaterThan(0.5); // Moderate-high preservation urgency
  });
});
