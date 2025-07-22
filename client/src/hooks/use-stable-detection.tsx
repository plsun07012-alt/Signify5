import { useState, useEffect, useRef, useCallback } from 'react';
import type { DetectionResult } from '@/types';

export function useStableDetection() {
  const [stableDetection, setStableDetection] = useState<DetectionResult | null>(null);
  const [lastDetection, setLastDetection] = useState<DetectionResult | null>(null);
  const detectionTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const consecutiveCountRef = useRef<number>(0);
  const lastGestureRef = useRef<string>('');

  const processDetection = useCallback((detection: DetectionResult | null) => {
    console.log('Stable detection processing:', detection);
    setLastDetection(detection);

    if (detection) {
      console.log('Processing detection:', detection.gesture, 'previous:', lastGestureRef.current);
      // Check if it's the same gesture as before
      if (detection.gesture === lastGestureRef.current) {
        consecutiveCountRef.current += 1;
        console.log('Consecutive count increased to:', consecutiveCountRef.current);
      } else {
        consecutiveCountRef.current = 1;
        lastGestureRef.current = detection.gesture;
        console.log('New gesture detected, count reset to 1:', detection.gesture);
      }

      // STABLE DETECTION: Require 3 consecutive detections to prevent random changes
      if (consecutiveCountRef.current >= 3 && detection.confidence > 0.7) {
        console.log('STABLE detection achieved for:', detection.gesture);
        setStableDetection(detection);
        
        // Clear any existing timeout
        if (detectionTimeoutRef.current) {
          clearTimeout(detectionTimeoutRef.current);
        }

        // Keep the detection visible for 4 seconds
        detectionTimeoutRef.current = setTimeout(() => {
          console.log('Clearing stable detection after timeout');
          setStableDetection(null);
          consecutiveCountRef.current = 0;
          lastGestureRef.current = '';
        }, 4000);
      }
    } else {
      // When no detection, gradually reduce counter
      consecutiveCountRef.current = Math.max(0, consecutiveCountRef.current - 1);
      
      // If no detection for a while, clear the display
      if (consecutiveCountRef.current === 0 && detectionTimeoutRef.current) {
        clearTimeout(detectionTimeoutRef.current);
        detectionTimeoutRef.current = setTimeout(() => {
          console.log('Clearing stable detection due to no detection');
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