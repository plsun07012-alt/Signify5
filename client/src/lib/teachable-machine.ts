import * as tf from '@tensorflow/tfjs';
import { BIMPatternDetector } from './bim-patterns';

// BIM (Bahasa Isyarat Malaysia) Sign Language Model
// Supports basic words: "hai", "terima kasih", "ya", "tidak"
const MODEL_URL = 'https://teachablemachine.withgoogle.com/models/KXEAxbBZo/';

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

  // Movement tracking for gestures
  private handPositionHistory: { x: number; y: number; timestamp: number }[] = [];
  private handShapeHistory: { width: number; height: number; compactness: number; timestamp: number }[] = [];

  private analyzeHandShapes(pixels: Uint8ClampedArray, width: number, height: number): { detectedGesture: string | null; confidence: number } {
    console.log('🔍 Starting movement-based gesture analysis...');
    
    // Get hand contour and movement patterns
    const handContour = this.getHandContour(pixels, width, height);
    const movementPattern = this.analyzeMovementPattern(handContour);
    
    console.log(`📍 Hand position: (${Math.round(handContour.centerX)}, ${Math.round(handContour.centerY)})`);
    console.log(`📏 Hand size: ${handContour.width}x${handContour.height}, fingers: ${handContour.fingerCount}`);
    console.log(`🔄 Movement: ${movementPattern.direction}, speed: ${movementPattern.speed.toFixed(2)}`);
    console.log(`📊 Shape: aspect=${handContour.aspectRatio.toFixed(2)}, spread=${handContour.spreadRatio.toFixed(2)}, openness=${handContour.openness.toFixed(2)}`);
    console.log(`🎯 Position: Y=${Math.round(handContour.centerY)} | Forehead<${Math.round(height * 0.5)} | Mouth(${Math.round(height * 0.4)}-${Math.round(height * 0.8)})`);
    console.log(`🔢 Detection: All gestures equal priority`);
    
    // Very specific detection criteria to prevent cross-detection
    const detections: { gesture: string; confidence: number; reason: string }[] = [];
    
    // HAI: Open palm salute - MUST be near forehead with 4-5 fingers
    const isNearForehead = handContour.centerY < height * 0.45;
    const isOpenPalm = handContour.fingerCount >= 4 && handContour.openness > 0.65;
    const isCorrectShape = handContour.aspectRatio > 0.8 && handContour.aspectRatio < 1.3;
    
    if (isNearForehead && isOpenPalm && isCorrectShape) {
      detections.push({ gesture: 'hai', confidence: 0.95, reason: `Open palm (${handContour.fingerCount} fingers) near forehead` });
    }
    
    // YA: Shaka sign - MUST be exactly 2 fingers with wide horizontal spread
    const isTwoFingers = handContour.fingerCount === 2;
    const isWideSpread = handContour.spreadRatio > 0.75 && handContour.aspectRatio > 1.6;
    const isHorizontal = handContour.width > handContour.height * 1.3;
    
    if (isTwoFingers && isWideSpread && isHorizontal) {
      detections.push({ gesture: 'ya', confidence: 0.95, reason: `Shaka (2 fingers, wide spread)` });
    }
    
    // TERIMA KASIH: Back of hand near mouth - MUST be compact and closed
    const isNearMouth = handContour.centerY > height * 0.45 && handContour.centerY < height * 0.75;
    const isCompactClosed = handContour.compactness > 0.6 && handContour.openness < 0.5;
    const isFewFingers = handContour.fingerCount <= 2;
    
    if (isNearMouth && isCompactClosed && isFewFingers) {
      detections.push({ gesture: 'terima kasih', confidence: 0.95, reason: `Compact closed hand (${handContour.fingerCount} fingers) near mouth` });
    }
    
    // TIDAK: Single finger pointing - MUST be very tall, thin, single finger
    const isSingleFinger = handContour.fingerCount === 1;
    const isVeryTall = handContour.height > handContour.width * 2.5;
    const isVeryThin = handContour.aspectRatio < 0.3;
    const isPointing = handContour.openness > 0.85;
    
    if (isSingleFinger && isVeryTall && isVeryThin && isPointing) {
      if (movementPattern.direction === 'horizontal' && movementPattern.speed > 0.06) {
        detections.push({ gesture: 'tidak', confidence: 0.95, reason: `Single finger pointing with shake` });
      } else {
        detections.push({ gesture: 'tidak', confidence: 0.85, reason: `Single finger pointing (static)` });
      }
    }
    
    // Return the highest confidence detection
    if (detections.length > 0) {
      const best = detections.reduce((prev, current) => 
        current.confidence > prev.confidence ? current : prev
      );
      console.log(`✅ Best detection: ${best.gesture} (${best.confidence}) - ${best.reason}`);
      if (detections.length > 1) {
        console.log(`🔍 Other matches: ${detections.filter(d => d !== best).map(d => `${d.gesture}(${d.confidence})`).join(', ')}`);
      }
      return { detectedGesture: best.gesture, confidence: best.confidence };
    }
    
    console.log('❌ No movement pattern matched');
    return { detectedGesture: null, confidence: 0 };
  }

  // Get hand contour using movement detection (no color dependence)
  private getHandContour(pixels: Uint8ClampedArray, width: number, height: number): {
    centerX: number;
    centerY: number;
    width: number;
    height: number;
    fingerCount: number;
    aspectRatio: number;
    spreadRatio: number;
    openness: number;
    compactness: number;
  } {
    // Use frame difference to detect moving areas (hand)
    const movingRegions = this.detectMovingRegions(pixels, width, height);
    
    if (movingRegions.length === 0) {
      return {
        centerX: width / 2,
        centerY: height / 2,
        width: 0,
        height: 0,
        fingerCount: 0,
        aspectRatio: 1,
        spreadRatio: 0,
        openness: 0,
        compactness: 0
      };
    }
    
    // Find largest moving region (likely the hand)
    const handRegion = movingRegions.reduce((largest, region) => 
      region.area > largest.area ? region : largest
    );
    
    // Analyze hand shape characteristics
    const fingerCount = this.countFingersInRegion(handRegion);
    const aspectRatio = handRegion.width / handRegion.height;
    const spreadRatio = this.calculateSpreadRatio(handRegion);
    const openness = this.calculateOpenness(handRegion);
    const compactness = handRegion.area / (handRegion.width * handRegion.height);
    
    return {
      centerX: handRegion.centerX,
      centerY: handRegion.centerY,
      width: handRegion.width,
      height: handRegion.height,
      fingerCount,
      aspectRatio,
      spreadRatio,
      openness,
      compactness
    };
  }

  // Detect moving regions in the frame (hand movement)
  private lastFrameData: Uint8ClampedArray | null = null;
  
  private detectMovingRegions(pixels: Uint8ClampedArray, width: number, height: number): {
    centerX: number;
    centerY: number;
    width: number;
    height: number;
    area: number;
  }[] {
    // Convert current frame to grayscale
    const currentGray = new Uint8ClampedArray(width * height);
    for (let i = 0; i < width * height; i++) {
      const pixelIndex = i * 4;
      currentGray[i] = (pixels[pixelIndex] + pixels[pixelIndex + 1] + pixels[pixelIndex + 2]) / 3;
    }
    
    if (!this.lastFrameData) {
      this.lastFrameData = currentGray.slice();
      return [];
    }
    
    // Find differences between frames (more sensitive threshold)
    const diff = new Uint8ClampedArray(width * height);
    for (let i = 0; i < width * height; i++) {
      const diffValue = Math.abs(currentGray[i] - this.lastFrameData[i]);
      diff[i] = diffValue > 8 ? 255 : 0; // Lower threshold for more sensitive movement detection
    }
    
    this.lastFrameData = currentGray.slice();
    
    // Find connected components (moving regions)
    const regions = this.findConnectedComponents(diff, width, height);
    
    return regions.filter(region => region.area > 50); // Lower threshold for smaller movements
  }

  // Find connected components in binary image
  private findConnectedComponents(binary: Uint8ClampedArray, width: number, height: number): {
    centerX: number;
    centerY: number;
    width: number;
    height: number;
    area: number;
  }[] {
    const visited = new Array(width * height).fill(false);
    const regions: { centerX: number; centerY: number; width: number; height: number; area: number }[] = [];
    
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const index = y * width + x;
        if (binary[index] === 255 && !visited[index]) {
          const region = this.floodFill(binary, visited, width, height, x, y);
          if (region.area > 0) {
            regions.push(region);
          }
        }
      }
    }
    
    return regions;
  }

  // Flood fill to find connected region
  private floodFill(binary: Uint8ClampedArray, visited: boolean[], width: number, height: number, startX: number, startY: number): {
    centerX: number;
    centerY: number;
    width: number;
    height: number;
    area: number;
  } {
    const stack = [{ x: startX, y: startY }];
    const points: { x: number; y: number }[] = [];
    
    let minX = startX, maxX = startX, minY = startY, maxY = startY;
    
    while (stack.length > 0) {
      const { x, y } = stack.pop()!;
      const index = y * width + x;
      
      if (x < 0 || x >= width || y < 0 || y >= height || visited[index] || binary[index] !== 255) {
        continue;
      }
      
      visited[index] = true;
      points.push({ x, y });
      
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
      
      // Add neighbors
      stack.push({ x: x + 1, y }, { x: x - 1, y }, { x, y: y + 1 }, { x, y: y - 1 });
    }
    
    return {
      centerX: (minX + maxX) / 2,
      centerY: (minY + maxY) / 2,
      width: maxX - minX,
      height: maxY - minY,
      area: points.length
    };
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

  // Count fingers in a region based on shape analysis
  private countFingersInRegion(region: { centerX: number; centerY: number; width: number; height: number; area: number }): number {
    const aspectRatio = region.width / region.height;
    const compactness = region.area / (region.width * region.height);
    
    // Ultra-specific finger counting to prevent cross-detection
    if (aspectRatio > 3.5 && region.height > region.width * 3.0 && compactness < 0.2) {
      return 1; // Extremely thin single finger (TIDAK only)
    } else if (aspectRatio > 2.0 && aspectRatio < 3.0 && compactness < 0.25) {
      return 2; // Wide horizontal spread (YA only)
    } else if (aspectRatio < 0.7 && compactness > 0.6) {
      return 5; // Very open, wide hand (HAI)
    } else if (aspectRatio > 0.8 && aspectRatio < 1.2 && compactness > 0.4 && compactness < 0.65) {
      return 4; // Moderately open palm (HAI)
    } else if (compactness > 0.65) {
      return 1; // Very compact = closed fist or single point (TERIMA KASIH/TIDAK)
    } else if (compactness > 0.45) {
      return 3; // Medium compact = back of hand (TERIMA KASIH)
    } else {
      return 3; // Default conservative estimate
    }
  }
  
  // Calculate how spread out the hand is
  private calculateSpreadRatio(region: { centerX: number; centerY: number; width: number; height: number; area: number }): number {
    return region.width / (region.width + region.height);
  }
  
  // Calculate how open the hand is
  private calculateOpenness(region: { centerX: number; centerY: number; width: number; height: number; area: number }): number {
    const compactness = region.area / (region.width * region.height);
    return 1 - compactness; // More area = more open
  }

  // Analyze movement patterns over time
  private analyzeMovementPattern(handContour: { centerX: number; centerY: number; width: number; height: number }): {
    direction: string;
    speed: number;
  } {
    const now = Date.now();
    this.handPositionHistory.push({
      x: handContour.centerX,
      y: handContour.centerY,
      timestamp: now
    });
    
    // Keep only recent positions (last 500ms)
    this.handPositionHistory = this.handPositionHistory.filter(pos => now - pos.timestamp < 500);
    
    if (this.handPositionHistory.length < 3) {
      return { direction: 'none', speed: 0 };
    }
    
    // Calculate movement direction and speed
    const recent = this.handPositionHistory.slice(-5);
    let totalDx = 0, totalDy = 0, totalTime = 0;
    
    for (let i = 1; i < recent.length; i++) {
      const dx = recent[i].x - recent[i-1].x;
      const dy = recent[i].y - recent[i-1].y;
      const dt = recent[i].timestamp - recent[i-1].timestamp;
      
      totalDx += dx;
      totalDy += dy;
      totalTime += dt;
    }
    
    const avgDx = totalDx / (recent.length - 1);
    const avgDy = totalDy / (recent.length - 1);
    const speed = Math.sqrt(avgDx * avgDx + avgDy * avgDy) / 100; // Normalize speed
    
    // Movement detection optimized for TIDAK left-right shake
    let direction = 'none';
    if (Math.abs(avgDx) > Math.abs(avgDy) && Math.abs(avgDx) > 3) {
      direction = 'horizontal';
    } else if (Math.abs(avgDy) > Math.abs(avgDx) && Math.abs(avgDy) > 3) {
      direction = 'vertical';
    } else if (speed > 0.025) {
      direction = 'depth';
    }
    
    return { direction, speed };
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
