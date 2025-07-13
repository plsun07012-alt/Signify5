import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";
import * as tf from '@tensorflow/tfjs';

// Initialize TensorFlow.js before the app starts
tf.ready().then(() => {
  console.log('TensorFlow.js initialized with backend:', tf.getBackend());
  
  createRoot(document.getElementById("root")!).render(<App />);
}).catch((error) => {
  console.error('Failed to initialize TensorFlow.js:', error);
  // Still render the app even if TensorFlow fails
  createRoot(document.getElementById("root")!).render(<App />);
});
