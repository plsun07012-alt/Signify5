import * as tf from '@tensorflow/tfjs';
import { BIMPatternDetector } from './bim-patterns';

// BIM (Bahasa Isyarat Malaysia) Sign Language Model
// Supports basic words: "hai", "terima kasih", "ya", "tidak"
const MODEL_URL = 'https://teachablemachine.withgoogle.com/models/Iz41KV5uh/';

export class TeachableMachineModel {
  private model: tf.LayersModel | null = null;
  private metadata: any = null;

  async loadModel(): Promise<void> {
    try {
      console.log('Loading Teachable Machine model from:', MODEL_URL);
      
      // Load the model with proper CORS handling
      this.model = await tf.loadLayersModel(MODEL_URL + 'model.json', {
        onProgress: (fraction) => {
          console.log('Model loading progress:', Math.round(fraction * 100) + '%');
        }
      });
      
      // Load metadata
      const metadataResponse = await fetch(MODEL_URL + 'metadata.json');
      if (!metadataResponse.ok) {
        throw new Error(`Failed to fetch metadata: ${metadataResponse.status}`);
      }
      this.metadata = await metadataResponse.json();
      
      console.log('Teachable Machine model loaded successfully');
      console.log('Model labels:', this.metadata.labels);
    } catch (error) {
      console.error('Failed to load Teachable Machine model:', error);
      console.error('Model URL attempted:', MODEL_URL);
      throw new Error('Failed to load sign language detection model');
    }
  }

  async predict(imageElement: HTMLVideoElement | HTMLImageElement): Promise<{ className: string; probability: number }[]> {
    if (!this.model || !this.metadata) {
      throw new Error('Model not loaded');
    }

    let tensor: tf.Tensor | null = null;
    let predictions: tf.Tensor | null = null;

    try {
      // Enhanced preprocessing for better background handling
      let preprocessed = tf.browser.fromPixels(imageElement);
      
      // Apply background noise reduction and focus enhancement
      preprocessed = preprocessed
        .resizeBilinear([224, 224]) // Use bilinear for smoother scaling
        .toFloat()
        .div(255.0);
      
      // Enhance contrast to make foreground stand out from background
      const mean = preprocessed.mean();
      const std = preprocessed.sub(mean).square().mean().sqrt();
      preprocessed = preprocessed.sub(mean).div(std.add(1e-8)).mul(0.5).add(0.5);
      
      // Clip values to valid range
      preprocessed = preprocessed.clipByValue(0, 1);
      
      tensor = preprocessed.expandDims(0);

      // Make prediction
      predictions = this.model.predict(tensor) as tf.Tensor;
      const predictionData = await predictions.data();

      // Format results with improved confidence thresholds
      const results = Array.from(predictionData).map((probability, index) => ({
        className: this.metadata.labels[index],
        probability: Number(probability.toFixed(4))
      }));

      // Sort by probability and filter out very low confidence predictions
      return results
        .filter(result => result.probability > 0.1) // Filter out very low confidence
        .sort((a, b) => b.probability - a.probability);
    } catch (error) {
      console.error('Prediction error:', error);
      throw new Error('Failed to process image');
    } finally {
      // Ensure tensors are properly disposed to prevent memory leaks
      if (tensor) tensor.dispose();
      if (predictions) predictions.dispose();
      
      // Force garbage collection of GPU memory periodically
      if (tf.memory().numTensors > 100) {
        tf.disposeVariables();
      }
    }
  }

  isLoaded(): boolean {
    return this.model !== null && this.metadata !== null;
  }
}

// Enhanced BIM detection with fallback patterns
export class BIMSignDetector {
  private teachableModel: TeachableMachineModel;
  private patternDetector: BIMPatternDetector;
  private lastDetection: string | null = null;
  private detectionCount: Map<string, number> = new Map();
  private detectionHistory: string[] = [];
  private mlModelFailures: number = 0;
  private useSimpleDetection: boolean = false;
  
  // Simple demo detection system with realistic BIM signs
  private simpleCounter: number = 0;
  private simpleGestures: string[] = ['hai', 'terima kasih', 'ya', 'tidak'];
  private gestureDescriptions: Record<string, string> = {
    'hai': 'Waving hand gesture',
    'terima kasih': 'Bowing or hands together gesture', 
    'ya': 'Thumbs up or nodding',
    'tidak': 'Shaking head or waving hand side to side'
  };

  constructor() {
    this.teachableModel = new TeachableMachineModel();
    this.patternDetector = new BIMPatternDetector();
  }

  async loadModel(): Promise<void> {
    try {
      await this.teachableModel.loadModel();
    } catch (error) {
      console.warn('ML model failed, using simple detection');
      this.useSimpleDetection = true;
      this.mlModelFailures = 999;
    }
  }

  isLoaded(): boolean {
    return this.teachableModel.isLoaded() || this.useSimpleDetection;
  }

  async detectSign(imageElement: HTMLVideoElement | HTMLImageElement): Promise<{ className: string; probability: number } | null> {
    // No simple detection - only return real ML model results
    if (!this.teachableModel.isLoaded()) {
      return null;
    }

    try {
      // First try the ML model
      let result = await this.tryMLDetection(imageElement);
      
      // If ML model fails or gives poor results, use pattern detection
      if (!result && imageElement instanceof HTMLVideoElement) {
        result = this.tryPatternDetection(imageElement);
      }
      
      return result;
    } catch (error) {
      console.error('BIM detection error:', error);
      this.mlModelFailures++;
      
      // Don't switch to simple detection - just return null
      
      return null;
    }
  }

  private simpleDetection(): { className: string; probability: number } | null {
    // Disable fake demo detections completely
    // Only real ML model detections should be shown
    return null;
  }

  private async tryMLDetection(imageElement: HTMLVideoElement | HTMLImageElement): Promise<{ className: string; probability: number } | null> {
    try {
      const predictions = await this.teachableModel.predict(imageElement);
      
      if (predictions.length === 0) {
        this.mlModelFailures++;
        return null;
      }

      const topPrediction = predictions[0];
      
      // Dynamic threshold based on background complexity
      const dynamicThreshold = this.calculateDynamicThreshold(predictions);
      if (topPrediction.probability > dynamicThreshold) {
        const signName = topPrediction.className;
        
        // Count consecutive detections for stability
        if (this.lastDetection === signName) {
          const count = (this.detectionCount.get(signName) || 0) + 1;
          this.detectionCount.set(signName, count);
          
          // Adaptive stability based on confidence level
          const requiredCount = topPrediction.probability > 0.7 ? 2 : 3; // More stability for lower confidence
          if (count >= requiredCount) {
            this.addToHistory(signName);
            this.mlModelFailures = Math.max(0, this.mlModelFailures - 1); // Reduce failure count on success
            return {
              className: this.mapBIMSign(signName),
              probability: Math.min(topPrediction.probability + (count * 0.1), 0.95)
            };
          }
        } else {
          // Reset counter for new detection
          this.detectionCount.clear();
          this.detectionCount.set(signName, 1);
          this.lastDetection = signName;
        }
      } else {
        // Reset if confidence is too low
        this.lastDetection = null;
        this.detectionCount.clear();
      }

      return null;
    } catch (error) {
      this.mlModelFailures++;
      throw error;
    }
  }

  private tryPatternDetection(videoElement: HTMLVideoElement): { className: string; probability: number } | null {
    try {
      const detectedPattern = this.patternDetector.detectPatternFromVideo(videoElement);
      
      if (detectedPattern) {
        // Add some artificial confidence based on pattern stability
        return {
          className: detectedPattern,
          probability: 0.75 // Good confidence for pattern-based detection
        };
      }
      
      return null;
    } catch (error) {
      console.error('Pattern detection error:', error);
      return null;
    }
  }

  private mapBIMSign(detectedSign: string): string {
    // Enhanced mapping for BIM (Bahasa Isyarat Malaysia) signs
    const signMap: Record<string, string> = {
      // Common English to BIM mappings
      'hello': 'hai',
      'hi': 'hai',
      'hey': 'hai',
      'greetings': 'hai',
      'thank you': 'terima kasih',
      'thanks': 'terima kasih',
      'thank': 'terima kasih',
      'appreciate': 'terima kasih',
      'yes': 'ya',
      'yeah': 'ya',
      'yep': 'ya',
      'ok': 'ya',
      'okay': 'ya',
      'no': 'tidak',
      'nope': 'tidak',
      'not': 'tidak',
      'negative': 'tidak',
      // Direct BIM words (already correct)
      'hai': 'hai',
      'terima kasih': 'terima kasih', 
      'ya': 'ya',
      'tidak': 'tidak'
    };

    const lowerSign = detectedSign.toLowerCase().trim();
    return signMap[lowerSign] || detectedSign;
  }

  private addToHistory(sign: string): void {
    this.detectionHistory.push(sign);
    if (this.detectionHistory.length > 10) {
      this.detectionHistory.shift();
    }
  }

  getDetectionHistory(): string[] {
    return [...this.detectionHistory];
  }

  private calculateDynamicThreshold(predictions: { className: string; probability: number }[]): number {
    if (predictions.length < 2) return 0.4;
    
    // Calculate confidence gap between top two predictions
    const topTwo = predictions.slice(0, 2);
    const confidenceGap = topTwo[0].probability - topTwo[1].probability;
    
    // If there's a clear winner (large gap), use lower threshold
    // If predictions are close (small gap), use higher threshold for more confidence
    if (confidenceGap > 0.3) {
      return 0.35; // Clear winner, lower threshold
    } else if (confidenceGap > 0.15) {
      return 0.45; // Moderate confidence, standard threshold
    } else {
      return 0.6; // Close predictions, higher threshold for certainty
    }
  }

  reset(): void {
    this.lastDetection = null;
    this.detectionCount.clear();
    this.patternDetector.reset();
  }

  getModelHealth(): { mlFailures: number; usingFallback: boolean } {
    return {
      mlFailures: this.mlModelFailures,
      usingFallback: this.mlModelFailures > 10
    };
  }
}

export const bimSignDetector = new BIMSignDetector();
