import { useState, useEffect, useCallback } from 'react';
import * as tf from '@tensorflow/tfjs';
import { bimSignDetector } from '@/lib/teachable-machine';

interface TrainingData {
  gesture: string;
  imageData: string;
  timestamp: number;
  quality: number;
}

interface TrainingMetrics {
  loss: number;
  accuracy: number;
  epoch: number;
  totalEpochs: number;
}

interface UseModelTrainingReturn {
  isTraining: boolean;
  trainModel: (data: TrainingData[]) => Promise<void>;
  metrics: TrainingMetrics | null;
  progress: number;
  downloadModel: () => Promise<void>;
  validateModel: () => Promise<number>;
  loadTrainingData: () => TrainingData[];
  saveTrainingData: (data: TrainingData[]) => void;
}

export function useModelTraining(): UseModelTrainingReturn {
  const [isTraining, setIsTraining] = useState(false);
  const [metrics, setMetrics] = useState<TrainingMetrics | null>(null);
  const [progress, setProgress] = useState(0);
  const [model, setModel] = useState<tf.Sequential | null>(null);

  // Initialize TensorFlow.js
  useEffect(() => {
    const initTF = async () => {
      await tf.ready();
      console.log('TensorFlow.js initialized for training');
    };
    initTF();
  }, []);

  // Create a lightweight CNN model for BIM gesture recognition (GPU memory optimized)
  const createModel = useCallback((numClasses: number) => {
    const model = tf.sequential({
      layers: [
        // Input layer - reduced filters
        tf.layers.conv2d({
          inputShape: [224, 224, 3],
          filters: 8, // Reduced from 16
          kernelSize: 3,
          activation: 'relu',
        }),
        tf.layers.maxPooling2d({ poolSize: 2 }),
        
        // Second layer - reduced filters
        tf.layers.conv2d({
          filters: 16, // Reduced from 32
          kernelSize: 3,
          activation: 'relu',
        }),
        tf.layers.maxPooling2d({ poolSize: 2 }),
        
        // Dense layers - simplified
        tf.layers.flatten(),
        tf.layers.dropout({ rate: 0.5 }),
        tf.layers.dense({
          units: 64, // Reduced from 128
          activation: 'relu',
        }),
        
        // Output layer - dynamic number of gestures
        tf.layers.dense({
          units: numClasses,
          activation: 'softmax',
        }),
      ],
    });

    model.compile({
      optimizer: tf.train.adam(0.001),
      loss: 'categoricalCrossentropy',
      metrics: ['accuracy'],
    });

    return model;
  }, []);

  // Convert image data to tensors
  const preprocessData = useCallback(async (data: TrainingData[]) => {
    const images: tf.Tensor[] = [];
    const labels: number[] = [];
    
    // Dynamically build label map from unique gestures in data
    const uniqueGestures = Array.from(new Set(data.map(d => d.gesture))).sort();
    const labelMap: Record<string, number> = {};
    uniqueGestures.forEach((gesture, index) => {
      labelMap[gesture] = index;
    });
    
    console.log('Training label map:', labelMap);
    
    for (const sample of data) {
      // Create image element from base64 data
      const img = new Image();
      await new Promise((resolve) => {
        img.onload = resolve;
        img.src = sample.imageData;
      });
      
      // Convert to tensor
      const tensor = tf.browser.fromPixels(img)
        .resizeBilinear([224, 224])
        .toFloat()
        .div(255.0)
        .expandDims(0);
      
      images.push(tensor);
      labels.push(labelMap[sample.gesture] || 0);
    }
    
    // Stack images and create one-hot labels
    const xs = tf.concat(images);
    const ys = tf.oneHot(labels, uniqueGestures.length);
    
    // Clean up individual tensors
    images.forEach(tensor => tensor.dispose());
    
    return { xs, ys, labelMap, uniqueGestures };
  }, []);

  // Train the model
  const trainModel = useCallback(async (data: TrainingData[]) => {
    if (data.length < 20) {
      throw new Error('Need at least 20 training samples');
    }
    
    setIsTraining(true);
    setProgress(0);
    
    try {
      // CRITICAL: Clean up GPU memory before training
      console.log('🧹 Cleaning GPU memory before training...');
      
      // 1. Dispose the detection model first (this frees the most memory)
      bimSignDetector.dispose();
      console.log('✅ Detection model disposed');
      
      // 2. Dispose any old training model
      if (model) {
        model.dispose();
        setModel(null);
      }
      
      // 3. Log memory state
      const memoryBefore = tf.memory() as any;
      console.log('Tensors before cleanup:', memoryBefore.numTensors);
      console.log('GPU memory before:', (memoryBefore.numBytesInGPU / 1024 / 1024).toFixed(2), 'MB');
      
      // 4. Force garbage collection of unused tensors
      tf.disposeVariables();
      await tf.nextFrame(); // Let browser process cleanup
      
      // 5. Log memory after cleanup
      const memoryAfter = tf.memory() as any;
      console.log('Tensors after cleanup:', memoryAfter.numTensors);
      console.log('GPU memory after:', (memoryAfter.numBytesInGPU / 1024 / 1024).toFixed(2), 'MB');
      console.log('Memory freed:', (memoryBefore.numBytesInGPU - memoryAfter.numBytesInGPU) / 1024 / 1024, 'MB');
      
      // Preprocess training data
      const { xs, ys, labelMap, uniqueGestures } = await preprocessData(data);
      
      // Create new model with correct number of output classes
      const newModel = createModel(uniqueGestures.length);
      
      // Split into training and validation
      const splitIndex = Math.floor(data.length * 0.8);
      const trainXs = xs.slice([0], [splitIndex]);
      const trainYs = ys.slice([0], [splitIndex]);
      const valXs = xs.slice([splitIndex], [data.length - splitIndex]);
      const valYs = ys.slice([splitIndex], [data.length - splitIndex]);
      
      console.log('Training with', trainXs.shape[0], 'samples, validating with', valXs.shape[0], 'samples');
      console.log('Model output classes:', uniqueGestures);
      
      // Training configuration - GPU memory optimized
      const epochs = 30; // Reduced from 50 to save GPU memory
      const batchSize = Math.min(4, Math.floor(trainXs.shape[0] / 4)); // Reduced from 8 to 4
      
      // Train the model
      await newModel.fit(trainXs, trainYs, {
        epochs,
        batchSize,
        validationData: [valXs, valYs],
        shuffle: true,
        callbacks: {
          onEpochEnd: (epoch, logs) => {
            const progress = ((epoch + 1) / epochs) * 100;
            setProgress(progress);
            
            setMetrics({
              loss: logs?.loss || 0,
              accuracy: logs?.acc || 0,
              epoch: epoch + 1,
              totalEpochs: epochs,
            });
            
            console.log(`Epoch ${epoch + 1}/${epochs} - Loss: ${logs?.loss?.toFixed(4)}, Accuracy: ${logs?.acc?.toFixed(4)}`);
          },
        },
      });
      
      setModel(newModel);
      
      // Clean up tensors
      xs.dispose();
      ys.dispose();
      trainXs.dispose();
      trainYs.dispose();
      valXs.dispose();
      valYs.dispose();
      
      console.log('Training completed successfully');
      
      // AUTO-SAVE: Save trained model to IndexedDB
      console.log('💾 Auto-saving trained model to IndexedDB...');
      await newModel.save('indexeddb://bim-trained-model');
      
      // Save metadata to localStorage
      const metadata = {
        labels: uniqueGestures,
        labelMap,
        tfjsVersion: tf.version.tfjs,
        modelType: 'custom-trained',
        timestamp: Date.now()
      };
      localStorage.setItem('bim-model-metadata', JSON.stringify(metadata));
      
      console.log('✅ Model auto-saved! Metadata:', metadata);
      
      // Dispatch event to notify detection system
      window.dispatchEvent(new CustomEvent('model-updated', { detail: metadata }));
      console.log('📢 Model-updated event dispatched');
      
    } catch (error) {
      console.error('Training failed:', error);
      throw error;
    } finally {
      setIsTraining(false);
    }
  }, [createModel, preprocessData]);

  // Load training data from localStorage
  const loadTrainingData = useCallback((): TrainingData[] => {
    const saved = localStorage.getItem('bim-training-data');
    return saved ? JSON.parse(saved) : [];
  }, []);

  // Download trained model
  const downloadModel = useCallback(async () => {
    if (!model) {
      throw new Error('No trained model available');
    }
    
    // Save model to downloads
    await model.save('downloads://bim-model');
    console.log('Model downloaded successfully');
  }, [model]);

  // Validate model performance
  const validateModel = useCallback(async (): Promise<number> => {
    if (!model) {
      throw new Error('No model to validate');
    }
    
    const testData = loadTrainingData();
    if (testData.length === 0) {
      throw new Error('No test data available');
    }
    
    const { xs, ys } = await preprocessData(testData);
    const result = await model.evaluate(xs, ys) as tf.Scalar[];
    
    const accuracy = await result[1].data();
    
    xs.dispose();
    ys.dispose();
    result.forEach(tensor => tensor.dispose());
    
    return accuracy[0];
  }, [model, preprocessData, loadTrainingData]);

  // Save training data to localStorage
  const saveTrainingData = useCallback((data: TrainingData[]) => {
    localStorage.setItem('bim-training-data', JSON.stringify(data));
  }, []);

  return {
    isTraining,
    trainModel,
    metrics,
    progress,
    downloadModel,
    validateModel,
    loadTrainingData,
    saveTrainingData,
  };
}