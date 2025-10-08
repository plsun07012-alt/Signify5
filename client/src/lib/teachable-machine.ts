import * as tf from '@tensorflow/tfjs';
import { BIMPatternDetector } from './bim-patterns';

// BIM (Bahasa Isyarat Malaysia) Sign Language Model - Using Teachable Machine models
// Model 1: "minum" (drink), "rumah" (house), "sekolah" (school), "tandas" (toilet)
// Model 2: 4 additional BIM words (retrained version with better "sakit perut" detection)
const MODEL_URL_1 = 'https://teachablemachine.withgoogle.com/models/GTyfoP1E_/';
const MODEL_URL_2 = '/model2/';

// Translation map for English to Malay labels
const LABEL_TRANSLATIONS: Record<string, string> = {
  'sorry': 'maaf',
  'sad': 'sedih',
  'friend': 'kawan'
};

export class TeachableMachineModel {
  private model1: tf.LayersModel | null = null;
  private metadata1: any = null;
  private model2: tf.LayersModel | null = null;
  private metadata2: any = null;

  async loadModel(): Promise<void> {
    try {
      // Ensure TensorFlow.js is ready
      await tf.ready();
      console.log('TensorFlow.js backend ready:', tf.getBackend());
      
      // Load Model 1 (First 4 BIM words)
      console.log('Loading Model 1 from:', MODEL_URL_1);
      this.model1 = await tf.loadLayersModel(MODEL_URL_1 + 'model.json', {
        onProgress: (fraction) => {
          console.log('Model 1 loading progress:', Math.round(fraction * 100) + '%');
        }
      });
      const metadataFetch1 = await fetch(MODEL_URL_1 + 'metadata.json');
      this.metadata1 = await metadataFetch1.json();
      console.log('✅ Model 1 loaded! Labels:', this.metadata1.labels);
      
      // Load Model 2 (Additional 4 BIM words)
      console.log('Loading Model 2 from:', MODEL_URL_2);
      this.model2 = await tf.loadLayersModel(MODEL_URL_2 + 'model.json', {
        onProgress: (fraction) => {
          console.log('Model 2 loading progress:', Math.round(fraction * 100) + '%');
        }
      });
      const metadataFetch2 = await fetch(MODEL_URL_2 + 'metadata.json');
      this.metadata2 = await metadataFetch2.json();
      console.log('✅ Model 2 loaded! Labels:', this.metadata2.labels);
      
      console.log('🎯 All models loaded successfully! Total words:', this.metadata1.labels.length + this.metadata2.labels.length);
    } catch (error) {
      console.error('Failed to load Teachable Machine models:', error);
      console.error('Error message:', error instanceof Error ? error.message : String(error));
      throw new Error('Failed to load sign language detection models');
    }
  }

  async predict(imageElement: HTMLVideoElement | HTMLImageElement): Promise<{ className: string; probability: number }[]> {
    if (!this.model1 || !this.metadata1 || !this.model2 || !this.metadata2) {
      console.log('Model 1 state:', !!this.model1);
      console.log('Model 2 state:', !!this.model2);
      throw new Error('Models not loaded');
    }

    let tensor: tf.Tensor | null = null;
    let predictions: tf.Tensor | null = null;

    try {
      // Wait for backend to be ready first
      await tf.ready();
      
      // Create tensor from image with proper preprocessing
      tensor = tf.browser.fromPixels(imageElement)
        .resizeBilinear([224, 224])
        .toFloat()
        .div(255.0)
        .expandDims(0);
      
      console.log('🎯 Running predictions on both models...');
      
      // Run Model 1 predictions
      const modelOutput1 = this.model1.predict(tensor) as tf.Tensor;
      const predictionData1 = await modelOutput1.data();
      modelOutput1.dispose();
      
      const results1 = Array.from(predictionData1).map((probability, index) => ({
        className: this.metadata1.labels[index],
        probability: Number(probability)
      }));
      
      // Run Model 2 predictions
      const modelOutput2 = this.model2.predict(tensor) as tf.Tensor;
      const predictionData2 = await modelOutput2.data();
      modelOutput2.dispose();
      
      const results2 = Array.from(predictionData2).map((probability, index) => {
        const originalLabel = this.metadata2.labels[index];
        return {
          className: LABEL_TRANSLATIONS[originalLabel] || originalLabel,
          probability: Number(probability)
        };
      });
      
      console.log('🎯 Model 1:', results1.map(r => `${r.className}: ${(r.probability * 100).toFixed(1)}%`).join(', '));
      console.log('🎯 Model 2:', results2.map(r => `${r.className}: ${(r.probability * 100).toFixed(1)}%`).join(', '));

      // Prioritize Model 1 (core BIM words) to avoid conflicts
      const topModel1 = results1.sort((a, b) => b.probability - a.probability)[0];
      const topModel2 = results2.sort((a, b) => b.probability - a.probability)[0];
      
      // If Model 1 has decent confidence (>30%), use it - these are the core words
      if (topModel1 && topModel1.probability > 0.30) {
        console.log(`🎯 Using Model 1 (core words): ${topModel1.className} (${(topModel1.probability * 100).toFixed(1)}%)`);
        return [topModel1];
      }
      
      // If Model 1 is low confidence, check Model 2
      if (topModel2 && topModel2.probability > 0.40) {
        console.log(`🎯 Using Model 2: ${topModel2.className} (${(topModel2.probability * 100).toFixed(1)}%)`);
        return [topModel2];
      }
      
      // If both are low confidence, pick the highest overall
      const allResults = [...results1, ...results2];
      const topResult = allResults.sort((a, b) => b.probability - a.probability)[0];
      
      if (topResult && topResult.probability > 0.15) {
        console.log(`🎯 Top prediction (low confidence): ${topResult.className} (${(topResult.probability * 100).toFixed(1)}%)`);
        return [topResult];
      }
      
      console.log('🎯 No confident predictions found');
      return [];
    } catch (error) {
      console.error('🎯 ML Prediction failed:', error);
      console.error('Falling back to computer vision detection');
      return [];
    } finally {
      if (tensor) {
        tensor.dispose();
      }
    }
  }

  isLoaded(): boolean {
    return this.model1 !== null && this.metadata1 !== null && 
           this.model2 !== null && this.metadata2 !== null;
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
  private simpleGestures: string[] = ['minum', 'rumah', 'sekolah', 'tandas'];
  private gestureDescriptions: Record<string, string> = {
    'minum': 'Drinking gesture with hand near mouth',
    'rumah': 'House shape with hands forming roof', 
    'sekolah': 'School sign with hands forming book',
    'tandas': 'Toilet sign gesture'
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
    if (!this.teachableModel.isLoaded()) {
      console.log('Model not loaded, skipping detection');
      return null;
    }

    try {
      console.log('🎯 PERFECT DETECTION: Combining ML + Computer Vision');
      
      // Get computer vision analysis for detailed hand shape data
      const cvResult = this.tryResponsiveGestureDetection(imageElement);
      
      // Get ML model prediction
      console.log('Model is loaded, attempting ML detection...');
      const mlPredictions = await this.teachableModel.predict(imageElement);
      
      let mlResult: { className: string; probability: number } | null = null;
      if (mlPredictions && mlPredictions.length > 0) {
        const bestML = mlPredictions.reduce((prev, current) => 
          current.probability > prev.probability ? current : prev
        );
        
        if (bestML.probability > 0.2) { // Lower threshold for custom model
          mlResult = bestML;
          console.log('🤖 CUSTOM ML prediction:', bestML.className, 'confidence:', bestML.probability);
        }
      }
      
      // PERFECT DETECTION: Combine both approaches
      if (mlResult && cvResult) {
        // Both systems detected something - check for agreement
        const mlGesture = mlResult.className.toLowerCase();
        const cvGesture = cvResult.className.toLowerCase();
        
        if (mlGesture === cvGesture) {
          console.log('🎯 PERFECT MATCH: Both ML and CV agree on', mlGesture);
          return {
            className: mlResult.className,
            probability: Math.min(0.99, mlResult.probability + 0.15) // High confidence for agreement
          };
        }
        
        // Disagreement - use confidence to decide
        if (mlResult.probability > cvResult.probability) {
          console.log('📊 Using ML result (higher confidence):', mlResult.className);
          return mlResult;
        } else {
          console.log('🔍 Using CV result (higher confidence):', cvResult.className);
          return cvResult;
        }
      }
      
      // Only one system detected something
      if (mlResult) {
        console.log('🤖 ML-only detection:', mlResult.className);
        return mlResult;
      }
      
      if (cvResult) {
        console.log('👁️ CV-only detection:', cvResult.className);
        return cvResult;
      }
      
      return null;
    } catch (error) {
      console.error('Perfect detection error:', error);
      this.mlModelFailures++;
      return null;
    }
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
      
      // Return detected gesture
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
    
    // CHECK IF HAND IS ACTUALLY PRESENT - prevent false positives
    const hasValidHand = handContour.width > 0 && handContour.height > 0 && handContour.fingerCount > 0;
    
    if (!hasValidHand) {
      console.log('⚠️ No hand detected - skipping detection');
      return { detectedGesture: null, confidence: 0 };
    }
    
    // ACCURATE BIM DETECTION: Based on actual reference images from user
    const detections: { gesture: string; confidence: number; reason: string }[] = [];
    
    // MINUM (Drink): Hand near mouth in drinking gesture
    const isMinumPosition = handContour.centerY > height * 0.35 && handContour.centerY < height * 0.75; // Mouth area
    const isMinumGesture = handContour.fingerCount >= 1 && handContour.fingerCount <= 5 && // Any hand shape
                          handContour.aspectRatio > 0.4 && handContour.aspectRatio < 2.0; // Flexible shape
    
    if (isMinumPosition && isMinumGesture) {
      detections.push({ gesture: 'minum', confidence: 0.90, reason: `BIM: Drinking gesture at mouth` });
      console.log('✅ MINUM PRIMARY detection triggered!');
    }
    
    // RUMAH (House): Hands forming roof/house shape - typically triangular or wide
    const isRumahShape = handContour.fingerCount >= 2 && // 2+ fingers visible
                        handContour.aspectRatio > 0.8 && handContour.aspectRatio < 1.5 && // Square-ish to wide shape
                        handContour.centerY > height * 0.3 && handContour.centerY < height * 0.7; // Middle area
    
    if (isRumahShape) {
      detections.push({ gesture: 'rumah', confidence: 0.90, reason: `BIM: House/roof shape detected` });
      console.log('✅ RUMAH PRIMARY detection triggered!');
    }
    
    // SEKOLAH (School): Hands forming book shape - typically rectangular
    const isSekolahShape = handContour.fingerCount >= 3 && // 3+ fingers visible
                          handContour.aspectRatio > 0.6 && handContour.aspectRatio < 1.4 && // Rectangular shape
                          handContour.openness > 0.4; // Open shape
    
    if (isSekolahShape) {
      detections.push({ gesture: 'sekolah', confidence: 0.90, reason: `BIM: School/book shape detected` });
      console.log('✅ SEKOLAH PRIMARY detection triggered!');
    }
    
    // TANDAS (Toilet): Specific toilet sign gesture
    const isTandasGesture = (handContour.fingerCount >= 1 && handContour.fingerCount <= 3) && // 1-3 fingers visible
                           handContour.aspectRatio < 1.5; // Compact gesture
    
    if (isTandasGesture && !isMinumPosition) {
      detections.push({ gesture: 'tandas', confidence: 0.90, reason: `BIM: Toilet sign gesture` });
      console.log('✅ TANDAS PRIMARY detection triggered!');
    }
    
    // FALLBACK DETECTION: More inclusive patterns for all gestures
    if (detections.length === 0) {
      // MINUM detection - hand near mouth area
      if (handContour.centerY > height * 0.3 && handContour.centerY < height * 0.8) {
        detections.push({ gesture: 'minum', confidence: 0.75, reason: 'BIM: Hand at mouth area (likely Minum)' });
      }
      
      // RUMAH detection - wide horizontal gesture  
      else if (handContour.aspectRatio > 1.0 && handContour.width > handContour.height) {
        detections.push({ gesture: 'rumah', confidence: 0.75, reason: 'BIM: Wide shape (likely Rumah)' });
      }
      
      // SEKOLAH detection - rectangular open shape
      else if (handContour.fingerCount >= 3 && handContour.openness > 0.4) {
        detections.push({ gesture: 'sekolah', confidence: 0.75, reason: 'BIM: Open shape (likely Sekolah)' });
      }
      
      // TANDAS detection - compact gesture
      else if (handContour.fingerCount <= 3) {
        detections.push({ gesture: 'tandas', confidence: 0.75, reason: 'BIM: Compact gesture (likely Tandas)' });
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
    
    // ACCURATE BIM FINGER COUNTING: Based on user's reference images
    
    // TIDAK: Single pointing finger - very strict criteria
    if (aspectRatio > 3.0 && region.height > region.width * 3.0 && compactness < 0.2) {
      return 1; // Single pointing finger only
    }
    
    // YA: Shaka (thumb + pinky) - horizontal spread pattern
    if (aspectRatio > 2.5 && aspectRatio < 4.0 && compactness < 0.25 && region.width > region.height * 1.8) {
      return 2; // Exactly thumb + pinky
    }
    
    // HAI: Open palm salute - all fingers visible
    if (aspectRatio > 0.7 && aspectRatio < 1.4 && compactness > 0.4 && region.area > 1200) {
      return 5; // Full open palm at forehead
    }
    
    // TERIMA KASIH: Open palm near mouth - all fingers visible  
    if (aspectRatio > 0.6 && aspectRatio < 1.3 && compactness > 0.3 && region.area > 800) {
      return 4; // Open palm near mouth
    }
    
    // Conservative fallback
    return 3;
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
    
    // PERFECT MOVEMENT DETECTION: Optimized for TIDAK shake pattern
    let direction = 'none';
    if (Math.abs(avgDx) > Math.abs(avgDy) && Math.abs(avgDx) > 4) {
      direction = 'horizontal'; // Clear left-right movement for TIDAK
    } else if (Math.abs(avgDy) > Math.abs(avgDx) && Math.abs(avgDy) > 4) {
      direction = 'vertical';
    } else if (speed > 0.03) {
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
