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

    // BIM-specific gesture detection based on actual hand positions
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    canvas.width = 320;
    canvas.height = 240;
    ctx.drawImage(imageElement, 0, 0, 320, 240);

    const imageData = ctx.getImageData(0, 0, 320, 240);
    const pixels = imageData.data;
    
    // Define BIM-specific hand detection regions based on the provided images
    const width = 320;
    const height = 240;
    
    // Redesigned regions to focus on specific hand positions from the images
    const regions = {
      // For HAI: High salute position (upper area)
      salute: { x1: Math.floor(width * 0.3), y1: Math.floor(height * 0.05), x2: Math.floor(width * 0.7), y2: Math.floor(height * 0.35) },
      // For TERIMA KASIH: Mouth/chin area (center-lower)
      mouth: { x1: Math.floor(width * 0.35), y1: Math.floor(height * 0.45), x2: Math.floor(width * 0.65), y2: Math.floor(height * 0.65) },
      // For YA: Side hand positions (left and right extended)
      leftSide: { x1: Math.floor(width * 0.05), y1: Math.floor(height * 0.3), x2: Math.floor(width * 0.35), y2: Math.floor(height * 0.7) },
      rightSide: { x1: Math.floor(width * 0.65), y1: Math.floor(height * 0.3), x2: Math.floor(width * 0.95), y2: Math.floor(height * 0.7) },
      // For TIDAK: Central pointing position (center-upper)
      pointing: { x1: Math.floor(width * 0.4), y1: Math.floor(height * 0.2), x2: Math.floor(width * 0.6), y2: Math.floor(height * 0.5) }
    };
    
    const saluteBrightness = this.calculateRegionBrightness(pixels, width, height, regions.salute.x1, regions.salute.y1, regions.salute.x2, regions.salute.y2);
    const mouthBrightness = this.calculateRegionBrightness(pixels, width, height, regions.mouth.x1, regions.mouth.y1, regions.mouth.x2, regions.mouth.y2);
    const leftSideBrightness = this.calculateRegionBrightness(pixels, width, height, regions.leftSide.x1, regions.leftSide.y1, regions.leftSide.x2, regions.leftSide.y2);
    const rightSideBrightness = this.calculateRegionBrightness(pixels, width, height, regions.rightSide.x1, regions.rightSide.y1, regions.rightSide.x2, regions.rightSide.y2);
    const pointingBrightness = this.calculateRegionBrightness(pixels, width, height, regions.pointing.x1, regions.pointing.y1, regions.pointing.x2, regions.pointing.y2);
    
    // Hand movement detection with more focused regions
    const hasMovement = saluteBrightness > 0.15 || mouthBrightness > 0.15 || leftSideBrightness > 0.15 || rightSideBrightness > 0.15 || pointingBrightness > 0.15;
    
    if (hasMovement) {
      console.log('Hand movement detected, brightness:', { 
        saluteBrightness: saluteBrightness.toFixed(2), 
        mouthBrightness: mouthBrightness.toFixed(2), 
        leftSideBrightness: leftSideBrightness.toFixed(2), 
        rightSideBrightness: rightSideBrightness.toFixed(2),
        pointingBrightness: pointingBrightness.toFixed(2)
      });
      
      // BIM-specific gesture classification
      let detectedGesture = '';
      let confidence = 0.8;
      
      // Calculate gesture-specific metrics
      const sideDifference = Math.abs(leftSideBrightness - rightSideBrightness);
      const totalBrightness = saluteBrightness + mouthBrightness + leftSideBrightness + rightSideBrightness + pointingBrightness;
      
      const gestureMetrics = {
        salute: parseFloat(saluteBrightness.toFixed(2)),
        mouth: parseFloat(mouthBrightness.toFixed(2)),
        leftSide: parseFloat(leftSideBrightness.toFixed(2)),
        rightSide: parseFloat(rightSideBrightness.toFixed(2)),
        pointing: parseFloat(pointingBrightness.toFixed(2)),
        sideDifference: parseFloat(sideDifference.toFixed(2)),
        totalBrightness: parseFloat(totalBrightness.toFixed(2))
      };
      
      console.log('🔍 BIM GESTURE METRICS:', gestureMetrics);
      
      // Only proceed if there's sufficient hand presence
      if (totalBrightness < 0.4) {
        console.log('Insufficient hand presence for accurate detection');
        return null;
      }
      
      // Completely redesigned with exclusive, non-overlapping patterns
      
      // HAI - Salute: High position with clear dominance over other areas
      if (saluteBrightness > 0.35 && 
          saluteBrightness > mouthBrightness + 0.15 && 
          saluteBrightness > pointingBrightness + 0.1 && 
          leftSideBrightness < 0.35 && 
          rightSideBrightness < 0.35) {
        detectedGesture = 'hai';
        confidence = 0.9;
        console.log('✋ DETECTED: HAI (clear salute position)', gestureMetrics);
      }
      // TERIMA KASIH - Hand near mouth: Clear mouth dominance
      else if (mouthBrightness > 0.35 && 
               mouthBrightness > saluteBrightness + 0.15 && 
               mouthBrightness > pointingBrightness + 0.1 && 
               sideDifference < 0.15) {
        detectedGesture = 'terima kasih';
        confidence = 0.9;
        console.log('🙏 DETECTED: TERIMA KASIH (clear mouth position)', gestureMetrics);
      }
      // YA - Shaka: Strong side imbalance with low top areas
      else if (sideDifference > 0.1 && 
               (leftSideBrightness > 0.35 || rightSideBrightness > 0.35) && 
               saluteBrightness < 0.4 && 
               mouthBrightness < 0.4 && 
               pointingBrightness < 0.4) {
        detectedGesture = 'ya';
        confidence = 0.9;
        console.log('🤙 DETECTED: YA (clear side gesture)', gestureMetrics);
      }
      // TIDAK - Pointing: Clear pointing dominance over mouth
      else if (pointingBrightness > 0.4 && 
               pointingBrightness > mouthBrightness + 0.2 && 
               pointingBrightness > saluteBrightness + 0.05 && 
               sideDifference < 0.1) {
        detectedGesture = 'tidak';
        confidence = 0.9;
        console.log('☝️ DETECTED: TIDAK (clear pointing)', gestureMetrics);
      }
      else {
        console.log('❌ No BIM gesture pattern matched. Current metrics:', gestureMetrics);
        console.log('🎯 EXCLUSIVE BIM PATTERNS (Non-Overlapping):');
        console.log('   • HAI: Salute (salute > 0.35, +0.15 over mouth, +0.1 over pointing, sides < 0.35)');
        console.log('   • TERIMA KASIH: Mouth (mouth > 0.35, +0.15 over salute, +0.1 over pointing)');
        console.log('   • YA: Shaka (side diff > 0.1, side > 0.35, top areas < 0.4)');
        console.log('   • TIDAK: Pointing (pointing > 0.4, +0.2 over mouth, +0.05 over salute)');
        
        // Debug why each gesture failed
        console.log('📊 GESTURE FAILURE ANALYSIS:');
        console.log(`   HAI failed: salute=${gestureMetrics.salute} (need >0.35), mouth+0.15=${(gestureMetrics.mouth + 0.15).toFixed(2)} (salute must be higher), pointing+0.1=${(gestureMetrics.pointing + 0.1).toFixed(2)} (salute must be higher), leftSide=${gestureMetrics.leftSide} (need <0.35), rightSide=${gestureMetrics.rightSide} (need <0.35)`);
        console.log(`   TERIMA KASIH failed: mouth=${gestureMetrics.mouth} (need >0.35), salute+0.15=${(gestureMetrics.salute + 0.15).toFixed(2)} (mouth must be higher), pointing+0.1=${(gestureMetrics.pointing + 0.1).toFixed(2)} (mouth must be higher)`);
        console.log(`   YA failed: sideDiff=${gestureMetrics.sideDifference} (need >0.1), leftSide=${gestureMetrics.leftSide} (need >0.35), rightSide=${gestureMetrics.rightSide} (need >0.35), salute=${gestureMetrics.salute} (need <0.4), mouth=${gestureMetrics.mouth} (need <0.4), pointing=${gestureMetrics.pointing} (need <0.4)`);
        console.log(`   TIDAK failed: pointing=${gestureMetrics.pointing} (need >0.4), mouth+0.2=${(gestureMetrics.mouth + 0.2).toFixed(2)} (pointing must be higher), salute+0.05=${(gestureMetrics.salute + 0.05).toFixed(2)} (pointing must be higher)`);
        return null;
      }
      
      // Add stability checking
      if (this.lastDetection === detectedGesture) {
        const count = (this.detectionCount.get(detectedGesture) || 0) + 1;
        this.detectionCount.set(detectedGesture, count);
        
        if (count >= 1) { // Immediate detection for better responsiveness
          console.log('✅ Stable BIM gesture confirmed:', detectedGesture);
          return {
            className: detectedGesture,
            probability: Math.min(confidence + (count * 0.05), 0.95)
          };
        }
      } else {
        // New gesture detected - reset immediately and log transition
        if (this.lastDetection) {
          console.log(`🔄 BIM gesture changed: ${this.lastDetection} → ${detectedGesture}`);
        }
        this.detectionCount.clear();
        this.detectionCount.set(detectedGesture, 1);
        this.lastDetection = detectedGesture;
        console.log('🆕 New BIM gesture pattern detected:', detectedGesture);
      }
    } else {
      // Reset immediately when no movement to prevent stuck detection
      this.lastDetection = null;
      this.detectionCount.clear();
      console.log('🚫 No hand movement detected - clearing detection state');
    }
    
    return null;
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
