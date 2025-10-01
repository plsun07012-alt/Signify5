import * as tf from '@tensorflow/tfjs';
import { BIMPatternDetector } from './bim-patterns';

// BIM (Bahasa Isyarat Malaysia) Sign Language Model - Using local custom model
// Supports basic words: "hai", "terima kasih", "ya", "tidak"
const MODEL_URL = '/model/';

export class TeachableMachineModel {
  private model: tf.LayersModel | null = null;
  private metadata: any = null;

  // Completely dispose the model and free all GPU memory
  dispose(): void {
    if (this.model) {
      console.log('🗑️ Disposing detection model to free GPU memory...');
      this.model.dispose();
      this.model = null;
      this.metadata = null;
      console.log('✅ Detection model disposed');
    }
  }

  async loadModel(): Promise<void> {
    try {
      // Dispose old model if exists to avoid memory leaks
      if (this.model) {
        console.log('Disposing old model to free memory...');
        this.model.dispose();
        this.model = null;
        this.metadata = null;
      }
      
      // Ensure TensorFlow.js is ready
      await tf.ready();
      console.log('TensorFlow.js backend ready:', tf.getBackend());
      
      // PRIORITY 1: Try to load from IndexedDB (user's trained model)
      console.log('🔍 Checking for trained model in IndexedDB...');
      try {
        const savedMetadata = localStorage.getItem('bim-model-metadata');
        if (savedMetadata) {
          const metadata = JSON.parse(savedMetadata);
          console.log('✅ Found trained model metadata:', metadata);
          
          // Try to load the model from IndexedDB
          this.model = await tf.loadLayersModel('indexeddb://bim-trained-model');
          this.metadata = metadata;
          
          console.log('🎯 TRAINED MODEL loaded from IndexedDB!');
          console.log('Model labels:', this.metadata.labels);
          console.log('Model type:', this.metadata.modelType);
          console.log('Trained at:', new Date(this.metadata.timestamp).toLocaleString());
          console.log('Model input shape:', this.model.inputs[0].shape);
          console.log('Model output shape:', this.model.outputs[0].shape);
          return; // Success! Use the trained model
        }
      } catch (indexedDBError) {
        console.log('⚠️ No trained model in IndexedDB, falling back to default model');
        console.log('IndexedDB error:', indexedDBError);
        // Clear stale metadata to avoid future failed attempts
        localStorage.removeItem('bim-model-metadata');
      }
      
      // PRIORITY 2: Fall back to default model from /model/
      console.log('📦 Loading default model from:', MODEL_URL);
      
      // Test if we can fetch the files first
      const modelResponse = await fetch(MODEL_URL + 'model.json', { method: 'HEAD' });
      const metadataResponse = await fetch(MODEL_URL + 'metadata.json', { method: 'HEAD' });
      
      console.log('Default model file status:', modelResponse.status);
      console.log('Default metadata file status:', metadataResponse.status);
      
      if (!modelResponse.ok || !metadataResponse.ok) {
        throw new Error(`Default model files not accessible: model=${modelResponse.status}, metadata=${metadataResponse.status}`);
      }
      
      // Load the default model
      this.model = await tf.loadLayersModel(MODEL_URL + 'model.json', {
        onProgress: (fraction) => {
          console.log('Default model loading progress:', Math.round(fraction * 100) + '%');
        }
      });
      
      // Load metadata for the default model
      const metadataFetch = await fetch(MODEL_URL + 'metadata.json');
      if (!metadataFetch.ok) {
        throw new Error(`Failed to fetch default metadata: ${metadataFetch.status}`);
      }
      this.metadata = await metadataFetch.json();
      
      console.log('🎯 DEFAULT model loaded successfully!');
      console.log('Model labels:', this.metadata.labels);
      console.log('Model input shape:', this.model.inputs[0].shape);
      console.log('Model output shape:', this.model.outputs[0].shape);
    } catch (error) {
      console.error('Failed to load model:', error);
      throw new Error('Failed to load sign language detection model');
    }
  }

  async predict(imageElement: HTMLVideoElement | HTMLImageElement): Promise<{ className: string; probability: number }[]> {
    if (!this.model || !this.metadata) {
      console.log('Model state:', !!this.model);
      console.log('Metadata state:', !!this.metadata);
      throw new Error('Model not loaded');
    }

    let tensor: tf.Tensor | null = null;
    let predictions: tf.Tensor | null = null;

    try {
      // Wait for backend to be ready first
      await tf.ready();
      
      // Create tensor from image with proper preprocessing for your custom Teachable Machine model
      tensor = tf.browser.fromPixels(imageElement)
        .resizeBilinear([224, 224]) // Your custom model expects 224x224
        .toFloat()
        .div(255.0) // Normalize to 0-1 range
        .expandDims(0); // Add batch dimension [1, 224, 224, 3]
      
      console.log('🎯 CUSTOM MODEL - Tensor shape:', tensor.shape);

      // Execute your custom model with the tensor
      console.log('🚀 Making prediction with CUSTOM model...');
      const startTime = performance.now();
      const modelOutput = this.model.predict(tensor) as tf.Tensor;
      const endTime = performance.now();
      
      console.log(`🎯 CUSTOM model prediction took ${(endTime - startTime).toFixed(2)}ms`);
      
      // Get the prediction data from your custom model
      const predictionData = await modelOutput.data();
      console.log('🎯 CUSTOM model raw predictions:', Array.from(predictionData));
      
      // Clean up memory
      if (modelOutput && typeof modelOutput.dispose === 'function') {
        modelOutput.dispose();
      }
      
      // Check if we have valid prediction data
      if (predictionData.length === 0) {
        console.log('Empty prediction array returned from model');
        return [];
      }
      
      // Validate against expected labels
      const expectedLength = this.metadata.labels.length;
      if (predictionData.length !== expectedLength) {
        console.log(`Length mismatch: got ${predictionData.length}, expected ${expectedLength}`);
        return [];
      }

      // Convert to readable results from your custom model
      const results = Array.from(predictionData).map((probability, index) => ({
        className: this.metadata.labels[index],
        probability: Number(probability)
      }));

      console.log('🎯 CUSTOM model predictions:', results.map(r => `${r.className}: ${(r.probability * 100).toFixed(1)}%`).join(', '));

      // Find the highest confidence prediction from your custom model
      const sortedResults = results.sort((a, b) => b.probability - a.probability);
      const topResult = sortedResults[0];
      
      // Use a lower threshold for your custom model to be more responsive
      if (topResult && topResult.probability > 0.2) {
        console.log(`🎯 CUSTOM model top prediction: ${topResult.className} (${(topResult.probability * 100).toFixed(1)}%)`);
        return [topResult];
      }
      
      console.log('🎯 CUSTOM model: No confident predictions found');
      return [];
    } catch (error) {
      console.error('🎯 CUSTOM ML Prediction failed:', error);
      console.error('Error details:', JSON.stringify(error));
      console.error('Error message:', (error as any)?.message || 'Unknown error');
      console.error('Error stack:', (error as any)?.stack || 'No stack trace');
      console.error('TensorFlow backend:', tf.getBackend());
      console.error('Model loaded state:', !!this.model);
      console.error('Metadata loaded state:', !!this.metadata);
      console.error('GPU memory info:', tf.memory());
      console.error('Falling back to computer vision detection');
      return []; // Return empty array to fall back to CV
    } finally {
      // Cleanup tensors
      if (tensor && typeof tensor.dispose === 'function') {
        tensor.dispose();
      }
      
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
  private simpleGestures: string[] = ['hai', 'terima kasih', 'ya', 'tidak', 'tolong', 'tandas', 'soalan', 'makan'];
  private gestureDescriptions: Record<string, string> = {
    'hai': 'Salute with palm facing front',
    'terima kasih': 'One hand near mouth, back of hand facing front', 
    'ya': 'Shaka sign with one hand',
    'tidak': 'Index finger pointing upwards with one hand',
    'tolong': 'Thumbs up gesture on palm, moving upwards',
    'tandas': 'Closed fist with thumb between index and middle finger',
    'soalan': 'Index finger tapping on chin',
    'makan': 'Fingers together moving toward mouth repeatedly'
  };

  constructor() {
    this.teachableModel = new TeachableMachineModel();
    this.patternDetector = new BIMPatternDetector();
  }

  // Dispose the model to free GPU memory
  dispose(): void {
    console.log('🗑️ Disposing BIM detector...');
    this.teachableModel.dispose();
    this.lastDetection = null;
    this.detectionCount.clear();
    this.detectionHistory = [];
    this.mlModelFailures = 0;
    console.log('✅ BIM detector disposed');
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
    
    // ACCURATE BIM DETECTION: Based on actual reference images from user
    const detections: { gesture: string; confidence: number; reason: string }[] = [];
    
    // YA: Thumb + Pinky "Shaka" gesture (horizontal spread) - VERY FLEXIBLE
    const isYaShaka = (handContour.fingerCount >= 2 && handContour.fingerCount <= 4) && // 2-4 fingers visible
                     handContour.aspectRatio > 1.1 && // Wide horizontal shape (more flexible)
                     handContour.spreadRatio > 0.3; // Some spread between fingers (more flexible)
    
    if (isYaShaka) {
      detections.push({ gesture: 'Ya', confidence: 0.90, reason: `BIM: Shaka gesture detected` });
      console.log('✅ YA PRIMARY detection triggered!');
    }
    
    // HAI: Open palm salute at forehead level - MORE FLEXIBLE
    const isHaiForehead = handContour.centerY < height * 0.6; // Upper area (more flexible)
    const isHaiPalm = handContour.fingerCount >= 3 && // 3+ fingers visible (more flexible)
                     handContour.openness > 0.5 && // Open palm (more flexible)
                     handContour.aspectRatio > 0.5 && handContour.aspectRatio < 1.8; // More flexible palm shape
    
    if (isHaiForehead && isHaiPalm) {
      detections.push({ gesture: 'Hai', confidence: 0.90, reason: `BIM: Open palm salute at forehead` });
      console.log('✅ HAI PRIMARY detection triggered!');
    }
    
    // TIDAK: Index finger pointing upward - Make more flexible
    const isTidakPointing = (handContour.fingerCount >= 1 && handContour.fingerCount <= 3) && // 1-3 fingers visible
                           handContour.height > handContour.width * 1.2 && // Tall shape (less strict)
                           handContour.aspectRatio < 0.8; // Narrow pointing gesture (more flexible)
    
    // Check for movement pattern for TIDAK (pointing finger moving)
    const tidakMovement = this.detectPointingMovement(pixels, width, height);
    const hasMovement = tidakMovement.isMovingLeftRight;
    
    if (isTidakPointing) {
      const confidence = hasMovement ? 0.92 : 0.90; // Equal confidence with others
      const reason = hasMovement ? `BIM: Moving pointing finger` : `BIM: Pointing gesture detected`;
      detections.push({ gesture: 'Tidak', confidence, reason });
      console.log('✅ TIDAK PRIMARY detection triggered!');
    }
    
    // TERIMA KASIH: Any hand gesture in mouth area that's NOT clearly another gesture
    const isTerimaPosition = handContour.centerY > height * 0.3 && handContour.centerY < height * 0.9; // Very broad area
    const isTerimaGeneral = handContour.aspectRatio > 0.3 && handContour.aspectRatio < 3.0; // Any reasonable hand shape
    

    
    // Only detect TERIMA KASIH if no other primary gesture was detected
    if (isTerimaPosition && isTerimaGeneral && detections.length === 0) {
      detections.push({ gesture: 'Terima Kasih', confidence: 0.90, reason: `BIM: Hand gesture in mouth area` });
      console.log('✅ TERIMA KASIH PRIMARY detection triggered!');
    }
    
    // ADDITIONAL TERIMA KASIH: More inclusive back-of-hand detection
    const isTerimaSpecific = handContour.centerY > height * 0.35 && handContour.centerY < height * 0.85 && // Wide mouth zone
                             handContour.fingerCount <= 2 && // Few fingers visible (back of hand)
                             handContour.openness < 0.5 && // Not fully open like palm
                             handContour.compactness > 0.4; // Some compactness
    
    if (isTerimaSpecific && detections.length === 0) { // Only if no other detection
      detections.push({ gesture: 'Terima Kasih', confidence: 0.80, reason: `BIM: Back-of-hand gesture` });
    }
    
    // TOLONG: Thumbs up gesture - compact single finger
    const isTolongThumbsUp = handContour.fingerCount === 1 && // Single finger visible (thumb)
                             handContour.compactness > 0.3 && // Reasonably compact
                             handContour.width < handContour.height * 1.5; // Not too wide
    
    if (isTolongThumbsUp) {
      detections.push({ gesture: 'Tolong', confidence: 0.90, reason: `BIM: Thumbs up gesture` });
      console.log('✅ TOLONG PRIMARY detection triggered!');
    }
    
    // TANDAS: Closed fist with thumb - very compact shape
    const isTandasFist = handContour.fingerCount <= 1 && // Very few fingers visible (closed fist)
                         handContour.compactness > 0.5 && // Compact shape
                         handContour.aspectRatio > 0.6 && handContour.aspectRatio < 1.5 && // Roughly square
                         handContour.openness < 0.4; // Closed hand
    
    if (isTandasFist) {
      detections.push({ gesture: 'Tandas', confidence: 0.90, reason: `BIM: Closed fist gesture` });
      console.log('✅ TANDAS PRIMARY detection triggered!');
    }
    
    // SOALAN: Index finger at chin - finger in lower face area
    const isSoalanChin = handContour.fingerCount <= 2 && // One or two fingers visible
                         handContour.centerY > height * 0.5 && handContour.centerY < height * 0.8 && // Lower face/chin area
                         handContour.aspectRatio < 1.2 && // Not too wide
                         handContour.height > handContour.width * 0.8; // Somewhat vertical
    
    if (isSoalanChin) {
      detections.push({ gesture: 'Soalan', confidence: 0.90, reason: `BIM: Finger gesture at chin` });
      console.log('✅ SOALAN PRIMARY detection triggered!');
    }
    
    // MAKAN: Multiple fingers near mouth area
    const isMakanEating = handContour.fingerCount >= 3 && // Multiple fingers
                          handContour.centerY > height * 0.35 && handContour.centerY < height * 0.75 && // Broad mouth area
                          handContour.compactness > 0.35; // Fingers somewhat together
    
    if (isMakanEating) {
      detections.push({ gesture: 'Makan', confidence: 0.90, reason: `BIM: Eating gesture near mouth` });
      console.log('✅ MAKAN PRIMARY detection triggered!');
    }
    
    // FALLBACK DETECTION: More inclusive patterns for all gestures
    if (detections.length === 0) {
      // YA detection - horizontal wide gesture
      if ((handContour.fingerCount >= 2 && handContour.aspectRatio > 1.2) || 
          (handContour.width > handContour.height && handContour.spreadRatio > 0.4)) {
        detections.push({ gesture: 'Ya', confidence: 0.75, reason: 'BIM: Wide horizontal gesture (likely Ya)' });
      }
      
      // TIDAK detection - tall narrow gesture  
      else if ((handContour.fingerCount <= 2 && handContour.height > handContour.width * 1.2) || 
               (handContour.aspectRatio < 0.8 && handContour.height > 20)) {
        detections.push({ gesture: 'Tidak', confidence: 0.75, reason: 'BIM: Tall pointing gesture (likely Tidak)' });
      }
      
      // HAI detection - upper area gesture
      else if (handContour.centerY < height * 0.6 && handContour.fingerCount >= 3 && handContour.openness > 0.5) {
        detections.push({ gesture: 'Hai', confidence: 0.75, reason: 'BIM: Upper area palm (likely Hai)' });
      }
      
      // TOLONG detection - vertical gesture with movement
      else if (handContour.fingerCount === 1 && movementPattern.direction === 'vertical' && movementPattern.speed > 0.05) {
        detections.push({ gesture: 'Tolong', confidence: 0.75, reason: 'BIM: Thumbs up gesture (likely Tolong)' });
      }
      
      // TANDAS detection - compact closed fist
      else if (handContour.compactness > 0.5 && handContour.openness < 0.4 && handContour.fingerCount <= 2) {
        detections.push({ gesture: 'Tandas', confidence: 0.75, reason: 'BIM: Closed fist gesture (likely Tandas)' });
      }
      
      // SOALAN detection - finger at chin area
      else if (handContour.fingerCount <= 2 && handContour.centerY > height * 0.45 && handContour.centerY < height * 0.65) {
        detections.push({ gesture: 'Soalan', confidence: 0.75, reason: 'BIM: Finger at chin (likely Soalan)' });
      }
      
      // MAKAN detection - multiple fingers near mouth
      else if (handContour.fingerCount >= 3 && handContour.centerY > height * 0.35 && handContour.centerY < height * 0.65) {
        detections.push({ gesture: 'Makan', confidence: 0.75, reason: 'BIM: Hand near mouth (likely Makan)' });
      }
      
      // TERIMA KASIH detection - Any hand in broad mouth area that isn't other gestures
      else if (handContour.centerY > height * 0.25 && handContour.centerY < height * 0.95) {
        detections.push({ gesture: 'Terima Kasih', confidence: 0.75, reason: 'BIM: Hand gesture in mouth area (likely Terima Kasih)' });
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
