import * as tf from '@tensorflow/tfjs';

interface TrainingSession {
  id: string;
  startTime: number;
  endTime?: number;
  samples: number;
  accuracy: number;
  status: 'running' | 'completed' | 'failed';
  epochs: number;
}

interface ModelPerformance {
  accuracy: number;
  loss: number;
  confidence: number;
  lastUpdated: number;
  trainingHistory: TrainingSession[];
}

export class AutomatedTrainingSystem {
  private trainingQueue: Array<() => Promise<void>> = [];
  private isProcessing = false;
  private performance: ModelPerformance;
  private callbacks: {
    onTrainingStart?: (session: TrainingSession) => void;
    onTrainingComplete?: (session: TrainingSession) => void;
    onProgressUpdate?: (progress: number, metrics: any) => void;
  } = {};

  constructor() {
    this.performance = this.loadPerformanceHistory();
    this.startPerformanceMonitoring();
  }

  // Load performance history from localStorage
  private loadPerformanceHistory(): ModelPerformance {
    const saved = localStorage.getItem('bim-model-performance');
    return saved ? JSON.parse(saved) : {
      accuracy: 0,
      loss: 1,
      confidence: 0,
      lastUpdated: 0,
      trainingHistory: []
    };
  }

  // Save performance metrics
  private savePerformanceHistory() {
    localStorage.setItem('bim-model-performance', JSON.stringify(this.performance));
  }

  // Monitor model performance and trigger retraining when needed
  private startPerformanceMonitoring() {
    setInterval(() => {
      this.checkModelPerformance();
    }, 60000); // Check every minute
  }

  // Check if model needs retraining
  private async checkModelPerformance() {
    const trainingData = this.getTrainingData();
    const currentTime = Date.now();
    const daysSinceLastUpdate = (currentTime - this.performance.lastUpdated) / (1000 * 60 * 60 * 24);
    
    // Trigger retraining if:
    // 1. New data available and accuracy below threshold
    // 2. Haven't retrained in 7 days
    // 3. Significant amount of new training data
    const shouldRetrain = (
      (trainingData.length > 0 && this.performance.accuracy < 0.8) ||
      daysSinceLastUpdate > 7 ||
      trainingData.length > this.performance.trainingHistory.reduce((sum, session) => sum + session.samples, 0) * 1.5
    );

    if (shouldRetrain && !this.isProcessing) {
      console.log('Automated retraining triggered');
      this.scheduleTraining(trainingData);
    }
  }

  // Get training data from localStorage
  private getTrainingData() {
    const saved = localStorage.getItem('bim-training-data');
    return saved ? JSON.parse(saved) : [];
  }

  // Schedule automated training
  public scheduleTraining(data?: any[]) {
    const trainingData = data || this.getTrainingData();
    
    if (trainingData.length < 20) {
      console.log('Insufficient data for automated training');
      return false;
    }

    this.trainingQueue.push(async () => {
      await this.executeTraining(trainingData);
    });

    if (!this.isProcessing) {
      this.processTrainingQueue();
    }

    return true;
  }

  // Process training queue
  private async processTrainingQueue() {
    if (this.isProcessing || this.trainingQueue.length === 0) return;

    this.isProcessing = true;
    
    while (this.trainingQueue.length > 0) {
      const trainingTask = this.trainingQueue.shift();
      if (trainingTask) {
        try {
          await trainingTask();
        } catch (error) {
          console.error('Training task failed:', error);
        }
      }
    }

    this.isProcessing = false;
  }

  // Execute training session
  private async executeTraining(trainingData: any[]) {
    const session: TrainingSession = {
      id: Date.now().toString(),
      startTime: Date.now(),
      samples: trainingData.length,
      accuracy: 0,
      status: 'running',
      epochs: 30
    };

    this.callbacks.onTrainingStart?.(session);

    try {
      // Create and train model
      const model = await this.createOptimizedModel();
      const { xs, ys } = await this.preprocessData(trainingData);
      
      // Split data
      const splitIndex = Math.floor(trainingData.length * 0.8);
      const trainXs = xs.slice([0], [splitIndex]);
      const trainYs = ys.slice([0], [splitIndex]);
      const valXs = xs.slice([splitIndex], [trainingData.length - splitIndex]);
      const valYs = ys.slice([splitIndex], [trainingData.length - splitIndex]);

      // Training with optimization
      const history = await model.fit(trainXs, trainYs, {
        epochs: session.epochs,
        batchSize: 8,
        validationData: [valXs, valYs],
        shuffle: true,
        callbacks: {
          onEpochEnd: (epoch, logs) => {
            const progress = ((epoch + 1) / session.epochs) * 100;
            this.callbacks.onProgressUpdate?.(progress, logs);
          }
        }
      });

      // Evaluate model
      const evaluation = await model.evaluate(valXs, valYs) as tf.Scalar[];
      const finalAccuracy = await evaluation[1].data();
      
      session.accuracy = finalAccuracy[0];
      session.endTime = Date.now();
      session.status = 'completed';

      // Update performance metrics
      this.performance.accuracy = session.accuracy;
      this.performance.lastUpdated = Date.now();
      this.performance.trainingHistory.push(session);
      this.savePerformanceHistory();

      // Save trained model
      await this.saveTrainedModel(model);
      
      // Cleanup
      xs.dispose();
      ys.dispose();
      trainXs.dispose();
      trainYs.dispose();
      valXs.dispose();
      valYs.dispose();
      evaluation.forEach(tensor => tensor.dispose());

      this.callbacks.onTrainingComplete?.(session);
      console.log(`Training completed with accuracy: ${(session.accuracy * 100).toFixed(2)}%`);

    } catch (error) {
      session.status = 'failed';
      session.endTime = Date.now();
      console.error('Automated training failed:', error);
    }
  }

  // Create optimized model architecture
  private async createOptimizedModel() {
    const model = tf.sequential({
      layers: [
        // Efficient MobileNet-inspired architecture
        tf.layers.conv2d({
          inputShape: [224, 224, 3],
          filters: 32,
          kernelSize: 3,
          strides: 2,
          activation: 'relu',
          padding: 'same'
        }),
        tf.layers.batchNormalization(),
        
        // Depthwise separable convolutions for efficiency
        tf.layers.depthwiseConv2d({
          kernelSize: 3,
          padding: 'same'
        }),
        tf.layers.conv2d({
          filters: 64,
          kernelSize: 1,
          activation: 'relu'
        }),
        tf.layers.batchNormalization(),
        tf.layers.maxPooling2d({ poolSize: 2 }),
        
        tf.layers.depthwiseConv2d({
          kernelSize: 3,
          padding: 'same'
        }),
        tf.layers.conv2d({
          filters: 128,
          kernelSize: 1,
          activation: 'relu'
        }),
        tf.layers.batchNormalization(),
        tf.layers.maxPooling2d({ poolSize: 2 }),
        
        // Global average pooling instead of flatten for efficiency
        tf.layers.globalAveragePooling2d({}),
        tf.layers.dropout({ rate: 0.4 }),
        
        // Output layer
        tf.layers.dense({
          units: 5,
          activation: 'softmax'
        })
      ]
    });

    model.compile({
      optimizer: tf.train.adam(0.001),
      loss: 'categoricalCrossentropy',
      metrics: ['accuracy']
    });

    return model;
  }

  // Preprocess training data
  private async preprocessData(data: any[]) {
    const images: tf.Tensor[] = [];
    const labels: number[] = [];
    
    const labelMap = { 'Kita': 0, 'Ibu': 1, 'Bapa': 2, 'Hari': 3, 'Kamu': 4 };
    
    for (const sample of data) {
      const img = new Image();
      await new Promise((resolve) => {
        img.onload = resolve;
        img.src = sample.imageData;
      });
      
      // Data augmentation
      const augmentedImages = await this.augmentImage(img);
      
      for (const augImg of augmentedImages) {
        const tensor = tf.browser.fromPixels(augImg)
          .resizeBilinear([224, 224])
          .toFloat()
          .div(255.0)
          .expandDims(0);
        
        images.push(tensor);
        labels.push(labelMap[sample.gesture as keyof typeof labelMap] || 0);
      }
    }
    
    const xs = tf.concat(images);
    const ys = tf.oneHot(labels, 5);
    
    images.forEach(tensor => tensor.dispose());
    
    return { xs, ys };
  }

  // Data augmentation for better training
  private async augmentImage(img: HTMLImageElement): Promise<HTMLImageElement[]> {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d')!;
    canvas.width = img.width;
    canvas.height = img.height;
    
    const augmented: HTMLImageElement[] = [img]; // Original image
    
    // Horizontal flip
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.scale(-1, 1);
    ctx.drawImage(img, -canvas.width, 0);
    ctx.scale(-1, 1);
    augmented.push(await this.canvasToImage(canvas));
    
    // Slight rotation
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate(5 * Math.PI / 180);
    ctx.drawImage(img, -img.width / 2, -img.height / 2);
    ctx.resetTransform();
    augmented.push(await this.canvasToImage(canvas));
    
    return augmented;
  }

  // Convert canvas to image
  private async canvasToImage(canvas: HTMLCanvasElement): Promise<HTMLImageElement> {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.src = canvas.toDataURL();
    });
  }

  // Save trained model
  private async saveTrainedModel(model: tf.Sequential) {
    try {
      await model.save('localstorage://bim-automated-model');
      console.log('Automated model saved to local storage');
    } catch (error) {
      console.error('Failed to save automated model:', error);
    }
  }

  // Set callbacks for training events
  public setCallbacks(callbacks: typeof this.callbacks) {
    this.callbacks = { ...this.callbacks, ...callbacks };
  }

  // Get current performance metrics
  public getPerformanceMetrics(): ModelPerformance {
    return { ...this.performance };
  }

  // Force trigger training
  public forceTriggerTraining(): boolean {
    return this.scheduleTraining();
  }

  // Check if system is currently training
  public isTraining(): boolean {
    return this.isProcessing;
  }

  // Get training queue length
  public getQueueLength(): number {
    return this.trainingQueue.length;
  }
}

// Global instance
export const automatedTraining = new AutomatedTrainingSystem();