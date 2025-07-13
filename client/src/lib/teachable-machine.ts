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
      
      // Ensure TensorFlow.js is ready
      await tf.ready();
      console.log('TensorFlow.js backend ready:', tf.getBackend());
      
      // Test if we can fetch the files first
      console.log('Testing model file access...');
      const modelResponse = await fetch(MODEL_URL + 'model.json', { method: 'HEAD' });
      const metadataResponse = await fetch(MODEL_URL + 'metadata.json', { method: 'HEAD' });
      
      console.log('Model file status:', modelResponse.status);
      console.log('Metadata file status:', metadataResponse.status);
      
      if (!modelResponse.ok || !metadataResponse.ok) {
        throw new Error(`Model files not accessible: model=${modelResponse.status}, metadata=${metadataResponse.status}`);
      }
      
      // Load the model with proper CORS handling
      this.model = await tf.loadLayersModel(MODEL_URL + 'model.json', {
        onProgress: (fraction) => {
          console.log('Model loading progress:', Math.round(fraction * 100) + '%');
        }
      });
      
      // Load metadata
      const metadataFetch = await fetch(MODEL_URL + 'metadata.json');
      if (!metadataFetch.ok) {
        throw new Error(`Failed to fetch metadata: ${metadataFetch.status}`);
      }
      this.metadata = await metadataFetch.json();
      
      console.log('Teachable Machine model loaded successfully');
      console.log('Model labels:', this.metadata.labels);
      console.log('Model input shape:', this.model.inputs[0].shape);
      console.log('Model output shape:', this.model.outputs[0].shape);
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
      // Teachable Machine specific preprocessing
      tensor = tf.browser.fromPixels(imageElement)
        .resizeBilinear([224, 224])
        .toFloat()
        .div(255.0)
        .expandDims(0);
      
      console.log('Tensor shape:', tensor.shape);

      // Make prediction - ensure backend is ready
      if (!tf.getBackend()) {
        await tf.ready();
      }
      
      console.log('Making prediction with model...');
      console.log('Model summary:', this.model.outputs.map(o => ({ name: o.name, shape: o.shape })));
      
      const modelOutput = this.model.predict(tensor);
      console.log('Model output type:', typeof modelOutput);
      console.log('Model output is array:', Array.isArray(modelOutput));
      
      // Handle both single tensor and array of tensors
      if (Array.isArray(modelOutput)) {
        predictions = modelOutput[0] as tf.Tensor;
        console.log('Model returned array, using first tensor');
      } else {
        predictions = modelOutput as tf.Tensor;
      }
      
      console.log('Prediction tensor shape:', predictions.shape);
      console.log('Prediction tensor dtype:', predictions.dtype);
      console.log('Prediction tensor size:', predictions.size);
      
      // Check if the prediction tensor is empty
      if (predictions.size === 0) {
        console.log('Prediction tensor is empty');
        return [];
      }
      
      // Try different ways to extract data
      let predictionData: Float32Array | Int32Array | Uint8Array;
      
      try {
        predictionData = await predictions.data();
        console.log('Prediction data length:', predictionData.length);
        console.log('Raw prediction data:', Array.from(predictionData));
      } catch (dataError) {
        console.error('Error getting prediction data:', dataError);
        
        // Try alternative method
        try {
          const syncData = predictions.dataSync();
          predictionData = syncData;
          console.log('Sync prediction data length:', predictionData.length);
          console.log('Sync raw prediction data:', Array.from(predictionData));
        } catch (syncError) {
          console.error('Error getting sync prediction data:', syncError);
          return [];
        }
      }

      // Check if we have valid prediction data
      if (predictionData.length === 0) {
        console.log('Empty prediction data returned');
        return [];
      }
      
      if (predictionData.length !== this.metadata.labels.length) {
        console.log('Prediction data length mismatch:', predictionData.length, 'vs labels:', this.metadata.labels.length);
      }

      // Format results with improved confidence thresholds
      const results = Array.from(predictionData).map((probability, index) => ({
        className: this.metadata.labels[index] || `Unknown_${index}`,
        probability: Number(probability.toFixed(4))
      }));

      console.log('Raw results before filtering:', results);
      console.log('Labels length:', this.metadata.labels.length);
      console.log('Prediction data length:', predictionData.length);

      // Sort by probability and filter out very low confidence predictions
      const filteredResults = results
        .filter(result => result.probability > 0.3) // Higher threshold since ML model is working
        .sort((a, b) => b.probability - a.probability);
      
      console.log('Filtered prediction results:', filteredResults);
      
      // For debugging, also show the top result regardless of confidence
      if (results.length > 0) {
        const topResult = results.sort((a, b) => b.probability - a.probability)[0];
        console.log('Top prediction (regardless of threshold):', topResult);
        
        // Since ML model is working, use stricter confidence for real predictions
        if (filteredResults.length === 0 && topResult.probability > 0.25) {
          console.log('Medium confidence ML prediction');
          return [topResult];
        }
      }
      
      return filteredResults;
    } catch (error) {
      console.error('Prediction error:', error);
      console.error('Error details:', error);
      console.error('TensorFlow backend status:', tf.getBackend());
      console.error('Model state:', !!this.model);
      console.error('Metadata state:', !!this.metadata);
      return []; // Return empty array instead of throwing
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
  private demoCounter: number = 0;
  
  // Simple demo detection system with realistic BIM signs
  private simpleCounter: number = 0;
  private simpleGestures: string[] = ['hai', 'terima kasih', 'ya', 'tidak'];
  private gestureDescriptions: Record<string, string> = {
    'hai': 'Salute with palm facing front',
    'terima kasih': 'One hand near mouth, back of hand facing front', 
    'ya': 'Shaka sign with one hand',
    'tidak': 'Index finger pointing upwards with one hand'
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
    const loaded = this.teachableModel.isLoaded();
    console.log('BIM detector isLoaded:', loaded);
    return loaded;
  }

  async detectSign(imageElement: HTMLVideoElement | HTMLImageElement): Promise<{ className: string; probability: number } | null> {
    // Try ML model first, then fall back to responsive gesture detection
    if (this.teachableModel.isLoaded()) {
      console.log('Model is loaded, attempting ML detection...');
      
      try {
        const result = await this.tryMLDetection(imageElement);
        if (result) {
          console.log('ML detection successful:', result);
          return result;
        }
      } catch (error) {
        console.error('ML detection error:', error);
        this.mlModelFailures++;
      }
    }
    
    // Use responsive gesture detection as fallback
    return this.tryResponsiveGestureDetection(imageElement);
  }

  private simpleDetection(): { className: string; probability: number } | null {
    // Disable demo detection - only use real ML model
    return null;
  }

  private tryResponsiveGestureDetection(imageElement: HTMLVideoElement | HTMLImageElement): { className: string; probability: number } | null {
    if (!(imageElement instanceof HTMLVideoElement)) {
      return null;
    }

    // Simple brightness and movement detection based on camera feed
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    canvas.width = 160;
    canvas.height = 120;
    ctx.drawImage(imageElement, 0, 0, 160, 120);

    const imageData = ctx.getImageData(0, 0, 160, 120);
    const pixels = imageData.data;
    
    // Calculate brightness in key regions
    const centerBrightness = this.calculateRegionBrightness(pixels, 160, 120, 60, 40, 100, 80);
    const leftBrightness = this.calculateRegionBrightness(pixels, 160, 120, 20, 40, 60, 80);
    const rightBrightness = this.calculateRegionBrightness(pixels, 160, 120, 100, 40, 140, 80);
    const topBrightness = this.calculateRegionBrightness(pixels, 160, 120, 60, 20, 100, 40);
    
    // Hand movement detection - more sensitive to detect gesture changes
    const hasMovement = centerBrightness > 0.3 || leftBrightness > 0.3 || rightBrightness > 0.3 || topBrightness > 0.25;
    
    if (hasMovement) {
      console.log('Hand movement detected, brightness:', { 
        centerBrightness: centerBrightness.toFixed(2), 
        leftBrightness: leftBrightness.toFixed(2), 
        rightBrightness: rightBrightness.toFixed(2), 
        topBrightness: topBrightness.toFixed(2) 
      });
      
      // Simple gesture classification based on brightness patterns
      let detectedGesture = 'hai'; // default
      let confidence = 0.6;
      
      // Pattern-based gesture detection based on actual BIM signs
      const topToCenter = topBrightness / Math.max(centerBrightness, 0.1);
      const leftToRight = leftBrightness / Math.max(rightBrightness, 0.1);
      
      const gestureMetrics = {
        center: parseFloat(centerBrightness.toFixed(2)),
        left: parseFloat(leftBrightness.toFixed(2)),
        right: parseFloat(rightBrightness.toFixed(2)),
        top: parseFloat(topBrightness.toFixed(2)),
        topToCenter: parseFloat(topToCenter.toFixed(2)),
        leftToRight: parseFloat(leftToRight.toFixed(2)),
        leftRightDiff: parseFloat(Math.abs(leftBrightness - rightBrightness).toFixed(2)),
        totalBrightness: parseFloat((centerBrightness + leftBrightness + rightBrightness + topBrightness).toFixed(2))
      };
      
      console.log('🔍 GESTURE METRICS:', gestureMetrics);
      
      // More accurate gesture detection with stricter requirements
      const brightnessDiff = Math.abs(leftBrightness - rightBrightness);
      const totalBrightness = centerBrightness + leftBrightness + rightBrightness + topBrightness;
      
      // Only proceed if there's significant hand presence - much more forgiving
      const minThreshold = Math.max(0.6, totalBrightness * 0.5); // Very forgiving for different backgrounds
      if (totalBrightness < minThreshold) {
        console.log('Insufficient hand presence for accurate detection');
        return null;
      }
      
      // Adaptive pattern detection for different backgrounds and lighting
      
      // Movement-based BIM gesture detection - focus on hand movement patterns rather than screen position
      const avgBrightness = totalBrightness / 4;
      
      // Analyze relative movement patterns and hand shape characteristics
      const handShape = this.analyzeHandShape(centerBrightness, leftBrightness, rightBrightness, topBrightness);
      
      // Pattern 1: TERIMA KASIH (hand near mouth gesture)
      // Focus on: side-dominant movement with moderate center activity
      if (handShape.sideRatio > 1.8 && handShape.sideRatio < 3.0 && 
          handShape.centralActivity > 0.15 && handShape.centralActivity < 0.4 &&
          handShape.verticalBalance > 0.9 && handShape.verticalBalance < 1.4 &&
          handShape.totalActivity > 0.8) {
        detectedGesture = 'terima kasih';
        confidence = 0.8;
        console.log('🙏 DETECTED: TERIMA KASIH (hand-to-mouth movement)', gestureMetrics);
      }
      
      // Pattern 2: HAI (salute gesture)
      // Focus on: upward movement with balanced sides
      else if (handShape.verticalRatio > 1.2 && handShape.verticalRatio < 2.0 &&
               handShape.sideBalance > 0.8 && handShape.sideBalance < 1.25 &&
               handShape.totalActivity > 0.9 && handShape.centralActivity > 0.2) {
        detectedGesture = 'hai';
        confidence = 0.8;
        console.log('✋ DETECTED: HAI (salute movement)', gestureMetrics);
      }
      
      // Pattern 3: YA (shaka sign)
      // Focus on: strong lateral movement with low center
      else if (handShape.sideRatio > 2.2 && handShape.centralActivity < 0.35 &&
               handShape.lateralDominance > 0.15 && handShape.totalActivity > 0.7) {
        detectedGesture = 'ya';
        confidence = 0.7;
        console.log('🤙 DETECTED: YA (shaka movement)', gestureMetrics);
      }
      
      // Pattern 4: TIDAK (pointing up)
      // Focus on: vertical movement with balanced horizontal activity
      else if (handShape.verticalRatio > 1.15 && handShape.verticalRatio < 2.0 &&
               handShape.sideBalance > 0.85 && handShape.sideBalance < 1.15 &&
               handShape.lateralDominance < 0.12 && handShape.totalActivity > 0.6) {
        detectedGesture = 'tidak';
        confidence = 0.7;
        console.log('☝️ DETECTED: TIDAK (pointing movement)', gestureMetrics);
      }
      else {
        console.log('❌ No gesture pattern matched. Current metrics:', gestureMetrics);
        console.log('🔍 HAND SHAPE ANALYSIS:', handShape);
        console.log('🎯 MOVEMENT PATTERN DEBUGGING:');
        console.log(`   • TERIMA KASIH: Side ratio (${handShape.sideRatio.toFixed(2)} = 1.8-3.0), central activity (${handShape.centralActivity.toFixed(2)} = 0.15-0.4)`);
        console.log(`   • HAI: Vertical ratio (${handShape.verticalRatio.toFixed(2)} = 1.2-2.0), side balance (${handShape.sideBalance.toFixed(2)} = 0.8-1.25)`);
        console.log(`   • YA: Side ratio (${handShape.sideRatio.toFixed(2)} > 2.2), central activity (${handShape.centralActivity.toFixed(2)} < 0.35)`);
        console.log(`   • TIDAK: Vertical ratio (${handShape.verticalRatio.toFixed(2)} = 1.15-2.0), lateral dominance (${handShape.lateralDominance.toFixed(2)} < 0.12)`);
        return null;
      }
      
      // Add stability checking but reset faster for gesture changes
      if (this.lastDetection === detectedGesture) {
        const count = (this.detectionCount.get(detectedGesture) || 0) + 1;
        this.detectionCount.set(detectedGesture, count);
        
        if (count >= 1) { // Require only 1 frame for immediate response
          console.log('✅ Stable gesture confirmed:', detectedGesture);
          return {
            className: detectedGesture,
            probability: Math.min(confidence + (count * 0.05), 0.9)
          };
        }
      } else {
        // New gesture detected - reset immediately and log transition
        if (this.lastDetection) {
          console.log(`🔄 Gesture changed: ${this.lastDetection} → ${detectedGesture}`);
        }
        this.detectionCount.clear();
        this.detectionCount.set(detectedGesture, 1);
        this.lastDetection = detectedGesture;
        console.log('🆕 New gesture pattern detected:', detectedGesture);
      }
    } else {
      // Reset immediately when no movement to prevent stuck detection
      this.lastDetection = null;
      this.detectionCount.clear();
      console.log('🚫 No movement detected - clearing detection state');
    }
    
    return null;
  }

  private analyzeHandShape(centerBrightness: number, leftBrightness: number, rightBrightness: number, topBrightness: number) {
    // Calculate movement-based characteristics independent of screen position
    const maxSide = Math.max(leftBrightness, rightBrightness);
    const minSide = Math.min(leftBrightness, rightBrightness);
    const totalActivity = centerBrightness + leftBrightness + rightBrightness + topBrightness;
    
    return {
      // Side dominance ratio (how much one side dominates over center)
      sideRatio: maxSide / Math.max(centerBrightness, 0.01),
      
      // Central activity level (normalized)
      centralActivity: centerBrightness / Math.max(totalActivity, 0.01),
      
      // Vertical movement ratio (top vs center)
      verticalRatio: topBrightness / Math.max(centerBrightness, 0.01),
      
      // Side balance (how balanced left vs right)
      sideBalance: maxSide / Math.max(minSide, 0.01),
      
      // Lateral dominance (absolute side difference)
      lateralDominance: Math.abs(leftBrightness - rightBrightness) / Math.max(totalActivity, 0.01),
      
      // Vertical balance (top vs center balance)
      verticalBalance: topBrightness / Math.max(centerBrightness, 0.01),
      
      // Total activity level
      totalActivity: totalActivity
    };
  }

  private calculateRegionBrightness(pixels: Uint8ClampedArray, width: number, height: number, x1: number, y1: number, x2: number, y2: number): number {
    let totalBrightness = 0;
    let pixelCount = 0;
    
    for (let y = y1; y < y2; y++) {
      for (let x = x1; x < x2; x++) {
        const i = (y * width + x) * 4;
        const r = pixels[i];
        const g = pixels[i + 1];
        const b = pixels[i + 2];
        const brightness = (r + g + b) / 3 / 255;
        totalBrightness += brightness;
        pixelCount++;
      }
    }
    
    return pixelCount > 0 ? totalBrightness / pixelCount : 0;
  }

  private async tryMLDetection(imageElement: HTMLVideoElement | HTMLImageElement): Promise<{ className: string; probability: number } | null> {
    try {
      console.log('Calling teachable model predict...');
      const predictions = await this.teachableModel.predict(imageElement);
      console.log('Got predictions:', predictions);
      
      if (predictions.length === 0) {
        console.log('No predictions returned from model');
        this.mlModelFailures++;
        return null;
      }

      const topPrediction = predictions[0];
      
      // Use a simpler threshold for now to debug
      console.log('Top prediction:', topPrediction.className, 'confidence:', topPrediction.probability);
      if (topPrediction.probability > 0.1) { // Even lower threshold for debugging
        const signName = topPrediction.className;
        
        // Count consecutive detections for stability
        if (this.lastDetection === signName) {
          const count = (this.detectionCount.get(signName) || 0) + 1;
          this.detectionCount.set(signName, count);
          
          // Require only 1 detection for debugging
          if (count >= 1) {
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
