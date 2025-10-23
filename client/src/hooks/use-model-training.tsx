import { useState, useEffect, useCallback } from 'react';
import * as tf from '@tensorflow/tfjs';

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

  // Create a simple CNN model for BIM gesture recognition
  const createModel = useCallback(() => {
    const model = tf.sequential({
      layers: [
        // Input layer
        tf.layers.conv2d({
          inputShape: [224, 224, 3],
          filters: 16,
          kernelSize: 3,
          activation: 'relu',
        }),
        tf.layers.maxPooling2d({ poolSize: 2 }),
        
        // Hidden layers
        tf.layers.conv2d({
          filters: 32,
          kernelSize: 3,
          activation: 'relu',
        }),
        tf.layers.maxPooling2d({ poolSize: 2 }),
        
        tf.layers.conv2d({
          filters: 64,
          kernelSize: 3,
          activation: 'relu',
        }),
        tf.layers.maxPooling2d({ poolSize: 2 }),
        
        // Dense layers
        tf.layers.flatten(),
        tf.layers.dropout({ rate: 0.5 }),
        tf.layers.dense({
          units: 128,
          activation: 'relu',
        }),
        tf.layers.dropout({ rate: 0.3 }),
        
        // Output layer for 5 BIM gestures
        tf.layers.dense({
          units: 5,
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
    
    const labelMap = { 'Kita': 0, 'Ibu': 1, 'Bapa': 2, 'Hari': 3, 'Kamu': 4 };
    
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
      labels.push(labelMap[sample.gesture as keyof typeof labelMap] || 0);
    }
    
    // Stack images and create one-hot labels
    const xs = tf.concat(images);
    const ys = tf.oneHot(labels, 4);
    
    // Clean up individual tensors
    images.forEach(tensor => tensor.dispose());
    
    return { xs, ys };
  }, []);

  // Train the model
  const trainModel = useCallback(async (data: TrainingData[]) => {
    if (data.length < 20) {
      throw new Error('Need at least 20 training samples');
    }
    
    setIsTraining(true);
    setProgress(0);
    
    try {
      // Create new model
      const newModel = createModel();
      
      // Preprocess training data
      const { xs, ys } = await preprocessData(data);
      
      // Split into training and validation
      const splitIndex = Math.floor(data.length * 0.8);
      const trainXs = xs.slice([0], [splitIndex]);
      const trainYs = ys.slice([0], [splitIndex]);
      const valXs = xs.slice([splitIndex], [data.length - splitIndex]);
      const valYs = ys.slice([splitIndex], [data.length - splitIndex]);
      
      console.log('Training with', trainXs.shape[0], 'samples, validating with', valXs.shape[0], 'samples');
      
      // Training configuration
      const epochs = 50;
      const batchSize = Math.min(8, Math.floor(trainXs.shape[0] / 4));
      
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
      
    } catch (error) {
      console.error('Training failed:', error);
      throw error;
    } finally {
      setIsTraining(false);
    }
  }, [createModel, preprocessData]);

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
  }, [model, preprocessData]);

  // Load training data from localStorage
  const loadTrainingData = useCallback((): TrainingData[] => {
    const saved = localStorage.getItem('bim-training-data');
    return saved ? JSON.parse(saved) : [];
  }, []);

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