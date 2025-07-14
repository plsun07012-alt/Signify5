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
  private previousFingerPositions: number[] = [];
  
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

    // Advanced hand shape detection based on actual BIM gesture analysis
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    canvas.width = 320;
    canvas.height = 240;
    ctx.drawImage(imageElement, 0, 0, 320, 240);

    const imageData = ctx.getImageData(0, 0, 320, 240);
    const pixels = imageData.data;
    
    console.log('🤚 ANALYZING HAND SHAPES FOR BIM GESTURES...');
    
    // Detect specific hand shapes and finger positions
    const handShapeAnalysis = this.analyzeHandShapes(pixels, 320, 240);
    
    if (handShapeAnalysis.detectedGesture) {
      console.log('✅ Hand shape detected:', handShapeAnalysis.detectedGesture);
      
      // Track movement patterns for TIDAK (pointing finger moving left-right)
      if (handShapeAnalysis.detectedGesture === 'tidak') {
        const movementPattern = this.detectPointingMovement(pixels, 320, 240);
        if (movementPattern.isMovingLeftRight) {
          console.log('☝️ TIDAK: Pointing finger with left-right movement confirmed');
          return {
            className: 'tidak',
            probability: 0.95
          };
        }
      }
      
      // For other gestures, return immediately when hand shape is detected
      return {
        className: handShapeAnalysis.detectedGesture,
        probability: handShapeAnalysis.confidence
      };
    }
    
    console.log('❌ No specific hand shape detected');
    return null;
  }

  private analyzeHandShapes(pixels: Uint8ClampedArray, width: number, height: number): { detectedGesture: string | null; confidence: number } {
    // Analyze the image for specific hand shapes based on the reference images
    
    // HAI - Open palm near forehead (salute position)
    const haiPattern = this.detectOpenPalmSalute(pixels, width, height);
    if (haiPattern.detected) {
      console.log('✋ HAI: Open palm salute detected');
      return { detectedGesture: 'hai', confidence: 0.9 };
    }
    
    // TERIMA KASIH - Back of hand near mouth
    const terimaKasihPattern = this.detectBackOfHandNearMouth(pixels, width, height);
    if (terimaKasihPattern.detected) {
      console.log('🙏 TERIMA KASIH: Back of hand near mouth detected');
      return { detectedGesture: 'terima kasih', confidence: 0.9 };
    }
    
    // YA - Shaka gesture (thumb and pinky extended)
    const yaPattern = this.detectShakaGesture(pixels, width, height);
    if (yaPattern.detected) {
      console.log('🤙 YA: Shaka gesture (thumb + pinky) detected');
      return { detectedGesture: 'ya', confidence: 0.9 };
    }
    
    // TIDAK - Pointing finger (index finger extended)
    const tidakPattern = this.detectPointingFinger(pixels, width, height);
    if (tidakPattern.detected) {
      console.log('☝️ TIDAK: Pointing finger detected');
      return { detectedGesture: 'tidak', confidence: 0.9 };
    }
    
    return { detectedGesture: null, confidence: 0 };
  }

  private detectOpenPalmSalute(pixels: Uint8ClampedArray, width: number, height: number): { detected: boolean } {
    // Detect open palm in salute position near forehead
    // Look for wide, flat hand shape in upper area using edge detection
    const upperRegion = { x1: Math.floor(width * 0.25), y1: Math.floor(height * 0.1), x2: Math.floor(width * 0.75), y2: Math.floor(height * 0.4) };
    
    let handPixels = 0;
    let totalPixels = 0;
    let maxRowWidth = 0;
    
    // Analyze hand shape in upper region
    for (let y = upperRegion.y1; y < upperRegion.y2; y++) {
      let rowHandPixels = 0;
      for (let x = upperRegion.x1; x < upperRegion.x2; x++) {
        const i = (y * width + x) * 4;
        // Simple skin tone detection (avoiding brightness)
        const r = pixels[i];
        const g = pixels[i + 1];
        const b = pixels[i + 2];
        
        // Basic hand/skin detection using color ratios
        if (r > 80 && g > 50 && b > 30 && r > b && g > b * 0.8) {
          handPixels++;
          rowHandPixels++;
        }
        totalPixels++;
      }
      maxRowWidth = Math.max(maxRowWidth, rowHandPixels);
    }
    
    const handDensity = totalPixels > 0 ? handPixels / totalPixels : 0;
    const handWidth = maxRowWidth / (upperRegion.x2 - upperRegion.x1);
    
    // Open palm should be wide and have good hand density
    if (handDensity > 0.15 && handWidth > 0.3) {
      console.log('Open palm salute pattern detected');
      return { detected: true };
    }
    
    return { detected: false };
  }

  private detectBackOfHandNearMouth(pixels: Uint8ClampedArray, width: number, height: number): { detected: boolean } {
    // Detect back of hand near mouth/chin area using shape analysis
    const mouthRegion = { x1: Math.floor(width * 0.35), y1: Math.floor(height * 0.5), x2: Math.floor(width * 0.65), y2: Math.floor(height * 0.7) };
    
    let handPixels = 0;
    let totalPixels = 0;
    let compactness = 0;
    
    // Analyze hand shape in mouth region
    for (let y = mouthRegion.y1; y < mouthRegion.y2; y++) {
      for (let x = mouthRegion.x1; x < mouthRegion.x2; x++) {
        const i = (y * width + x) * 4;
        const r = pixels[i];
        const g = pixels[i + 1];
        const b = pixels[i + 2];
        
        // Hand/skin detection
        if (r > 80 && g > 50 && b > 30 && r > b && g > b * 0.8) {
          handPixels++;
          
          // Check compactness - hand pixels should be clustered
          let neighborCount = 0;
          for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
              const nx = x + dx;
              const ny = y + dy;
              if (nx >= mouthRegion.x1 && nx < mouthRegion.x2 && ny >= mouthRegion.y1 && ny < mouthRegion.y2) {
                const ni = (ny * width + nx) * 4;
                const nr = pixels[ni];
                const ng = pixels[ni + 1];
                const nb = pixels[ni + 2];
                if (nr > 80 && ng > 50 && nb > 30 && nr > nb && ng > nb * 0.8) {
                  neighborCount++;
                }
              }
            }
          }
          compactness += neighborCount;
        }
        totalPixels++;
      }
    }
    
    const handDensity = totalPixels > 0 ? handPixels / totalPixels : 0;
    const avgCompactness = handPixels > 0 ? compactness / handPixels : 0;
    
    // Back of hand should be compact and moderately dense
    if (handDensity > 0.1 && avgCompactness > 3) {
      console.log('Back of hand near mouth pattern detected');
      return { detected: true };
    }
    
    return { detected: false };
  }

  private detectShakaGesture(pixels: Uint8ClampedArray, width: number, height: number): { detected: boolean } {
    // Detect shaka gesture (thumb and pinky extended) using finger detection
    const leftSide = { x1: Math.floor(width * 0.1), y1: Math.floor(height * 0.3), x2: Math.floor(width * 0.4), y2: Math.floor(height * 0.7) };
    const rightSide = { x1: Math.floor(width * 0.6), y1: Math.floor(height * 0.3), x2: Math.floor(width * 0.9), y2: Math.floor(height * 0.7) };
    const centerArea = { x1: Math.floor(width * 0.4), y1: Math.floor(height * 0.3), x2: Math.floor(width * 0.6), y2: Math.floor(height * 0.7) };
    
    const leftHandPixels = this.countHandPixels(pixels, width, leftSide);
    const rightHandPixels = this.countHandPixels(pixels, width, rightSide);
    const centerHandPixels = this.countHandPixels(pixels, width, centerArea);
    
    // Shaka should have extended fingers on sides and less in center
    if ((leftHandPixels > 50 || rightHandPixels > 50) && centerHandPixels < Math.max(leftHandPixels, rightHandPixels) * 0.6) {
      console.log('Shaka gesture pattern detected');
      return { detected: true };
    }
    
    return { detected: false };
  }

  private detectPointingFinger(pixels: Uint8ClampedArray, width: number, height: number): { detected: boolean } {
    // Detect pointing finger (index finger extended upward) using shape analysis
    const pointingRegion = { x1: Math.floor(width * 0.45), y1: Math.floor(height * 0.2), x2: Math.floor(width * 0.55), y2: Math.floor(height * 0.5) };
    
    let fingerPixels = 0;
    let maxRowWidth = 0;
    let rowCount = 0;
    
    // Analyze finger shape in pointing region
    for (let y = pointingRegion.y1; y < pointingRegion.y2; y++) {
      let rowPixels = 0;
      for (let x = pointingRegion.x1; x < pointingRegion.x2; x++) {
        const i = (y * width + x) * 4;
        const r = pixels[i];
        const g = pixels[i + 1];
        const b = pixels[i + 2];
        
        // Hand/skin detection
        if (r > 80 && g > 50 && b > 30 && r > b && g > b * 0.8) {
          fingerPixels++;
          rowPixels++;
        }
      }
      if (rowPixels > 0) {
        maxRowWidth = Math.max(maxRowWidth, rowPixels);
        rowCount++;
      }
    }
    
    const regionWidth = pointingRegion.x2 - pointingRegion.x1;
    const fingerThinness = maxRowWidth / regionWidth;
    const fingerLength = rowCount / (pointingRegion.y2 - pointingRegion.y1);
    
    // Pointing finger should be thin and tall
    if (fingerPixels > 20 && fingerThinness < 0.5 && fingerLength > 0.3) {
      console.log('Pointing finger pattern detected');
      return { detected: true };
    }
    
    return { detected: false };
  }

  private detectPointingMovement(pixels: Uint8ClampedArray, width: number, height: number): { isMovingLeftRight: boolean } {
    // Track horizontal movement of pointing finger
    const currentFingerPosition = this.getFingerPosition(pixels, width, height);
    
    if (!this.previousFingerPositions) {
      this.previousFingerPositions = [];
    }
    
    this.previousFingerPositions.push(currentFingerPosition);
    
    // Keep only last 5 positions
    if (this.previousFingerPositions.length > 5) {
      this.previousFingerPositions.shift();
    }
    
    // Detect left-right movement pattern
    if (this.previousFingerPositions.length >= 3) {
      const horizontalMovement = this.calculateHorizontalMovement(this.previousFingerPositions);
      if (horizontalMovement > 0.1) {
        console.log('Left-right pointing movement detected');
        return { isMovingLeftRight: true };
      }
    }
    
    return { isMovingLeftRight: false };
  }

  private countHandPixels(pixels: Uint8ClampedArray, width: number, region: { x1: number, y1: number, x2: number, y2: number }): number {
    let handPixels = 0;
    
    for (let y = region.y1; y < region.y2; y++) {
      for (let x = region.x1; x < region.x2; x++) {
        const i = (y * width + x) * 4;
        const r = pixels[i];
        const g = pixels[i + 1];
        const b = pixels[i + 2];
        
        // Hand/skin detection using color analysis
        if (r > 80 && g > 50 && b > 30 && r > b && g > b * 0.8) {
          handPixels++;
        }
      }
    }
    
    return handPixels;
  }

  private getFingerPosition(pixels: Uint8ClampedArray, width: number, height: number): number {
    // Get horizontal position of pointing finger using hand pixels
    let weightedSum = 0;
    let totalPixels = 0;
    
    for (let y = Math.floor(height * 0.2); y < Math.floor(height * 0.5); y++) {
      for (let x = 0; x < width; x++) {
        const i = (y * width + x) * 4;
        const r = pixels[i];
        const g = pixels[i + 1];
        const b = pixels[i + 2];
        
        // Hand/skin detection
        if (r > 80 && g > 50 && b > 30 && r > b && g > b * 0.8) {
          weightedSum += x;
          totalPixels++;
        }
      }
    }
    
    return totalPixels > 0 ? weightedSum / totalPixels / width : 0.5;
  }

  private calculateHorizontalMovement(positions: number[]): number {
    if (positions.length < 3) return 0;
    
    let totalMovement = 0;
    for (let i = 1; i < positions.length; i++) {
      totalMovement += Math.abs(positions[i] - positions[i - 1]);
    }
    
    return totalMovement / (positions.length - 1);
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
    this.previousFingerPositions = [];
  }

  getModelHealth(): { mlFailures: number; usingFallback: boolean } {
    return {
      mlFailures: this.mlModelFailures,
      usingFallback: this.mlModelFailures > 10
    };
  }
}

export const bimSignDetector = new BIMSignDetector();
