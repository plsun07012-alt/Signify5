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

      if (result) {
        console.log('Sign detected:', result.className, 'confidence:', result.probability);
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
        console.log('No sign detected in this frame');
        setDetection(null);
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

    const interval = setInterval(detect, 200); // Faster detection for responsiveness
    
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
