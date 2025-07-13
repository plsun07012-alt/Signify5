import { useState, useEffect, useCallback } from 'react';
import { teachableMachineModel } from '@/lib/teachable-machine';
import type { DetectionResult } from '@/types';

export function useSignDetection(videoElement: HTMLVideoElement | null, isActive: boolean) {
  const [detection, setDetection] = useState<DetectionResult | null>(null);
  const [isModelLoading, setIsModelLoading] = useState(true);
  const [modelError, setModelError] = useState<string | null>(null);

  // Load the model on mount
  useEffect(() => {
    const loadModel = async () => {
      try {
        await teachableMachineModel.loadModel();
        setIsModelLoading(false);
      } catch (error) {
        setModelError(error instanceof Error ? error.message : 'Failed to load model');
        setIsModelLoading(false);
      }
    };

    loadModel();
  }, []);

  const detect = useCallback(async () => {
    if (!videoElement || !isActive || !teachableMachineModel.isLoaded()) {
      return;
    }

    try {
      const predictions = await teachableMachineModel.predict(videoElement);
      const topPrediction = predictions[0];

      if (topPrediction && topPrediction.probability > 0.5) {
        setDetection({
          gesture: topPrediction.className,
          confidence: Math.round(topPrediction.probability * 100),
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
      console.error('Detection error:', error);
    }
  }, [videoElement, isActive]);

  // Run detection loop
  useEffect(() => {
    if (!isActive || isModelLoading) return;

    const interval = setInterval(detect, 200); // Detect every 200ms
    return () => clearInterval(interval);
  }, [detect, isActive, isModelLoading]);

  return {
    detection,
    isModelLoading,
    modelError
  };
}
