import { useState, useEffect, useCallback, useRef } from 'react';
import { bimSignDetector } from '@/lib/teachable-machine';
import type { DetectionResult } from '@/types';

interface ConfidenceScore {
  score: number;
  lastUpdate: number;
}

export function useSignDetection(videoElement: HTMLVideoElement | null, isActive: boolean) {
  const [detection, setDetection] = useState<DetectionResult | null>(null);
  const [isModelLoading, setIsModelLoading] = useState(true);
  const [modelError, setModelError] = useState<string | null>(null);
  
  // Time-weighted confidence accumulator for fast gesture detection
  const confidenceAccumulator = useRef<Map<string, ConfidenceScore>>(new Map());
  const DECAY_TIME = 400; // ms - confidence decays over this period
  const CONFIRM_THRESHOLD = 1.0; // accumulated score needed to confirm gesture (lowered for better responsiveness)

  // Load the enhanced BIM detector on mount
  useEffect(() => {
    const loadModel = async () => {
      try {
        await bimSignDetector.loadModel();
        setIsModelLoading(false);
      } catch (error) {
        setModelError(error instanceof Error ? error.message : 'Failed to load BIM detection model');
        setIsModelLoading(false);
      }
    };

    loadModel();
  }, []);

  const detect = useCallback(async () => {
    if (!videoElement || !isActive) {
      console.log('Detection skipped - video:', !!videoElement, 'active:', isActive);
      return;
    }
    
    if (!bimSignDetector.isLoaded()) {
      console.log('Detection skipped - model not loaded');
      return;
    }

    try {
      console.log('Running detection on video element...');
      const result = await bimSignDetector.detectSign(videoElement);

      const now = Date.now();

      if (result) {
        console.log('Sign detected:', result.className, 'confidence:', result.probability);
        
        // Apply time decay to all accumulated scores
        const decayedScores = new Map<string, ConfidenceScore>();
        confidenceAccumulator.current.forEach((scoreData, gesture) => {
          const age = now - scoreData.lastUpdate;
          const decayFactor = Math.max(0, 1 - (age / DECAY_TIME));
          const decayedScore = scoreData.score * decayFactor;
          
          if (decayedScore > 0.1) { // Keep score if still meaningful
            decayedScores.set(gesture, { score: decayedScore, lastUpdate: scoreData.lastUpdate });
          }
        });
        
        // Add current detection's confidence to accumulator
        const currentScore = decayedScores.get(result.className);
        const newScore = (currentScore?.score || 0) + result.probability;
        decayedScores.set(result.className, { score: newScore, lastUpdate: now });
        
        confidenceAccumulator.current = decayedScores;
        
        console.log(`📊 Confidence accumulator: ${result.className}=${newScore.toFixed(2)} (threshold: ${CONFIRM_THRESHOLD})`);
        
        // Confirm gesture if accumulated score exceeds threshold
        if (newScore >= CONFIRM_THRESHOLD) {
          console.log(`✅ CONFIRMED: ${result.className} (score: ${newScore.toFixed(2)})`);
          setDetection({
            gesture: result.className,
            confidence: Math.round(result.probability * 100),
            bounds: {
              x: 25,
              y: 30,
              width: 50,
              height: 40
            }
          });
          
          // Reset accumulator after confirmation
          confidenceAccumulator.current.clear();
        } else {
          console.log(`⏳ Accumulating: ${result.className} needs ${(CONFIRM_THRESHOLD - newScore).toFixed(2)} more`);
        }
      } else {
        console.log('No sign detected in this frame');
        // Don't clear detection immediately - let it persist briefly
      }
    } catch (error) {
      console.error('BIM detection error:', error);
      console.error('Error details:', error);
      setDetection(null);
    }
  }, [videoElement, isActive]);

  // Run detection loop with optimized frequency and stability
  useEffect(() => {
    if (!isActive || isModelLoading) return;

    const interval = setInterval(detect, 120); // Increased to ~8 FPS for fast gesture detection
    
    return () => {
      clearInterval(interval);
      // Reset detector when stopping
      if (bimSignDetector.isLoaded()) {
        bimSignDetector.reset();
      }
    };
  }, [detect, isActive, isModelLoading]);

  // Add stability to detection - keep showing detection for longer
  useEffect(() => {
    if (!detection) return;

    const timeout = setTimeout(() => {
      // Keep detection visible for at least 2 seconds
    }, 2000);

    return () => clearTimeout(timeout);
  }, [detection]);

  return {
    detection,
    isModelLoading,
    modelError
  };
}
