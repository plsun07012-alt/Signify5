import { useState, useEffect, useRef, useCallback } from 'react';
import type { DetectionResult } from '@/types';

export function useStableDetection() {
  const [stableDetection, setStableDetection] = useState<DetectionResult | null>(null);
  const [lastDetection, setLastDetection] = useState<DetectionResult | null>(null);
  const detectionTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const consecutiveCountRef = useRef<number>(0);
  const lastGestureRef = useRef<string>('');

  const processDetection = useCallback((detection: DetectionResult | null) => {
    setLastDetection(detection);

    if (detection) {
      // Check if it's the same gesture as before
      if (detection.gesture === lastGestureRef.current) {
        consecutiveCountRef.current += 1;
      } else {
        consecutiveCountRef.current = 1;
        lastGestureRef.current = detection.gesture;
      }

      // Require 2 consecutive detections for more stability
      if (consecutiveCountRef.current >= 2) {
        setStableDetection(detection);
        
        // Clear any existing timeout
        if (detectionTimeoutRef.current) {
          clearTimeout(detectionTimeoutRef.current);
        }

        // Keep the detection visible for 2.5 seconds, then clear
        detectionTimeoutRef.current = setTimeout(() => {
          setStableDetection(null);
          consecutiveCountRef.current = 0;
          lastGestureRef.current = '';
        }, 2500);
      }
    } else {
      // When no detection, gradually reduce counter
      consecutiveCountRef.current = Math.max(0, consecutiveCountRef.current - 1);
      
      // If no detection for a while, clear the display
      if (consecutiveCountRef.current === 0 && detectionTimeoutRef.current) {
        clearTimeout(detectionTimeoutRef.current);
        detectionTimeoutRef.current = setTimeout(() => {
          setStableDetection(null);
          lastGestureRef.current = '';
        }, 1500); // Clear after 1.5 seconds of no detection
      }
    }
  }, []);

  useEffect(() => {
    return () => {
      if (detectionTimeoutRef.current) {
        clearTimeout(detectionTimeoutRef.current);
      }
    };
  }, []);

  return {
    stableDetection,
    lastDetection,
    processDetection
  };
}