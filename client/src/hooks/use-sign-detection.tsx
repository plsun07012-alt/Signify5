import { useState, useEffect, useCallback } from 'react';
import { bimSignDetector } from '@/lib/teachable-machine';
import type { DetectionResult } from '@/types';

export function useSignDetection(videoElement: HTMLVideoElement | null, isActive: boolean) {
  const [detection, setDetection] = useState<DetectionResult | null>(null);
  const [isModelLoading, setIsModelLoading] = useState(true);
  const [modelError, setModelError] = useState<string | null>(null);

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
    if (!videoElement || !isActive || !bimSignDetector.isLoaded()) {
      return;
    }

    try {
      const result = await bimSignDetector.detectSign(videoElement);

      if (result) {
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
      } else {
        setDetection(null);
      }
    } catch (error) {
      console.error('BIM detection error:', error);
      setDetection(null);
    }
  }, [videoElement, isActive]);

  // Run detection loop with optimized frequency
  useEffect(() => {
    if (!isActive || isModelLoading) return;

    const interval = setInterval(detect, 300); // Detect every 300ms for better stability
    
    return () => {
      clearInterval(interval);
      // Reset detector when stopping
      if (bimSignDetector.isLoaded()) {
        bimSignDetector.reset();
      }
    };
  }, [detect, isActive, isModelLoading]);

  return {
    detection,
    isModelLoading,
    modelError
  };
}
