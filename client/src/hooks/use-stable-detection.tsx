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

      // Only show as stable after 1 detection for demo mode
      if (consecutiveCountRef.current >= 1) {
        setStableDetection(detection);
        
        // Clear any existing timeout
        if (detectionTimeoutRef.current) {
          clearTimeout(detectionTimeoutRef.current);
        }

        // Keep the detection visible for at least 4 seconds
        detectionTimeoutRef.current = setTimeout(() => {
          setStableDetection(null);
          consecutiveCountRef.current = 0;
          lastGestureRef.current = '';
        }, 4000);
      }
    } else {
      // Reset counter when no detection
      consecutiveCountRef.current = 0;
      
      // Don't immediately clear stable detection - let timeout handle it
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