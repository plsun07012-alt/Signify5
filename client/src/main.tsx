import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";
import * as tf from '@tensorflow/tfjs';

// Clear old training data and model performance history
console.log('🗑️ Clearing old training data...');
localStorage.removeItem('bim-training-data');
localStorage.removeItem('bim-model-performance');
console.log('✅ Old training data cleared');

// Initialize TensorFlow.js before the app starts
tf.ready().then(() => {
  console.log('TensorFlow.js initialized with backend:', tf.getBackend());
  
  createRoot(document.getElementById("root")!).render(<App />);
}).catch((error) => {
  console.error('Failed to initialize TensorFlow.js:', error);
  // Still render the app even if TensorFlow fails
  createRoot(document.getElementById("root")!).render(<App />);
});
