// Simplified BIM sign pattern recognition
// This provides fallback detection when the ML model isn't performing well

export interface HandGesturePattern {
  name: string;
  bimWord: string;
  patterns: {
    brightness: number[];
    movement: string;
    duration: number;
  };
}

export class BIMPatternDetector {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private lastFrameData: ImageData | null = null;
  private gestureHistory: string[] = [];
  private detectionStability: Map<string, number> = new Map();

  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 224;
    this.canvas.height = 224;
    this.ctx = this.canvas.getContext('2d')!;
  }

  // Simple gesture patterns for BIM words
  private patterns: HandGesturePattern[] = [
    {
      name: 'wave',
      bimWord: 'hai',
      patterns: {
        brightness: [0.3, 0.6, 0.3, 0.6], // Wave-like brightness changes
        movement: 'horizontal',
        duration: 2000
      }
    },
    {
      name: 'thumbs_up',
      bimWord: 'ya',
      patterns: {
        brightness: [0.7, 0.8, 0.7], // Consistent high brightness for thumbs up
        movement: 'stable',
        duration: 1500
      }
    },
    {
      name: 'head_shake',
      bimWord: 'tidak',
      patterns: {
        brightness: [0.4, 0.3, 0.4, 0.3], // Side-to-side movement pattern
        movement: 'horizontal',
        duration: 2000
      }
    },
    {
      name: 'bow',
      bimWord: 'terima kasih',
      patterns: {
        brightness: [0.6, 0.4, 0.6], // Bowing motion pattern
        movement: 'vertical',
        duration: 2500
      }
    }
  ];

  detectPatternFromVideo(videoElement: HTMLVideoElement): string | null {
    try {
      // Draw video frame to canvas for analysis
      this.ctx.drawImage(videoElement, 0, 0, 224, 224);
      const frameData = this.ctx.getImageData(0, 0, 224, 224);
      
      // Analyze frame for simple gesture patterns
      const result = this.analyzeFrame(frameData);
      
      this.lastFrameData = frameData;
      return result;
    } catch (error) {
      console.error('Pattern detection error:', error);
      return null;
    }
  }

  private analyzeFrame(frameData: ImageData): string | null {
    // Simple brightness-based analysis
    const brightness = this.calculateAverageBrightness(frameData);
    const movement = this.detectMovement(frameData);
    
    // Check against known patterns
    for (const pattern of this.patterns) {
      if (this.matchesPattern(brightness, movement, pattern)) {
        return this.stabilizeDetection(pattern.bimWord);
      }
    }
    
    return null;
  }

  private calculateAverageBrightness(frameData: ImageData): number {
    let totalBrightness = 0;
    const data = frameData.data;
    
    // Sample every 4th pixel for performance
    for (let i = 0; i < data.length; i += 16) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      // Simple brightness calculation
      totalBrightness += (r + g + b) / 3;
    }
    
    return totalBrightness / (data.length / 16) / 255;
  }

  private detectMovement(frameData: ImageData): string {
    if (!this.lastFrameData) return 'stable';
    
    let horizontalDiff = 0;
    let verticalDiff = 0;
    const currentData = frameData.data;
    const lastData = this.lastFrameData.data;
    
    // Compare with previous frame
    for (let i = 0; i < currentData.length; i += 16) {
      const currentGray = (currentData[i] + currentData[i + 1] + currentData[i + 2]) / 3;
      const lastGray = (lastData[i] + lastData[i + 1] + lastData[i + 2]) / 3;
      const diff = Math.abs(currentGray - lastGray);
      
      // Simple movement detection based on pixel position
      const x = (i / 4) % 224;
      const y = Math.floor((i / 4) / 224);
      
      if (x < 112) horizontalDiff += diff;
      if (y < 112) verticalDiff += diff;
    }
    
    if (horizontalDiff > verticalDiff * 1.5) return 'horizontal';
    if (verticalDiff > horizontalDiff * 1.5) return 'vertical';
    return 'stable';
  }

  private matchesPattern(brightness: number, movement: string, pattern: HandGesturePattern): boolean {
    // Simple pattern matching logic
    const brightnessTolerance = 0.2;
    const patternBrightness = pattern.patterns.brightness[0]; // Use first brightness value as reference
    
    return (
      Math.abs(brightness - patternBrightness) < brightnessTolerance &&
      (movement === pattern.patterns.movement || pattern.patterns.movement === 'stable')
    );
  }

  private stabilizeDetection(gesture: string): string | null {
    // Require multiple consecutive detections for stability
    const currentCount = this.detectionStability.get(gesture) || 0;
    this.detectionStability.set(gesture, currentCount + 1);
    
    // Clear other gesture counts
    const keys = Array.from(this.detectionStability.keys());
    for (const key of keys) {
      if (key !== gesture) {
        this.detectionStability.set(key, 0);
      }
    }
    
    // Return gesture only if detected consistently
    if (currentCount >= 5) { // Require 5 consecutive detections
      this.detectionStability.clear();
      return gesture;
    }
    
    return null;
  }

  reset(): void {
    this.detectionStability.clear();
    this.gestureHistory = [];
    this.lastFrameData = null;
  }

  getSupportedGestures(): string[] {
    return this.patterns.map(p => p.bimWord);
  }
}