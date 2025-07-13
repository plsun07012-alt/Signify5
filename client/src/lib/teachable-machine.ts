import * as tf from '@tensorflow/tfjs';

// BIM (Bahasa Isyarat Malaysia) Sign Language Model
// Supports basic words: "hai", "terima kasih", "ya", "tidak"
const MODEL_URL = 'https://teachablemachine.withgoogle.com/models/Iz41KV5uh/';

export class TeachableMachineModel {
  private model: tf.LayersModel | null = null;
  private metadata: any = null;

  async loadModel(): Promise<void> {
    try {
      // Load the model
      this.model = await tf.loadLayersModel(MODEL_URL + 'model.json');
      
      // Load metadata
      const metadataResponse = await fetch(MODEL_URL + 'metadata.json');
      this.metadata = await metadataResponse.json();
      
      console.log('Teachable Machine model loaded successfully');
    } catch (error) {
      console.error('Failed to load Teachable Machine model:', error);
      throw new Error('Failed to load sign language detection model');
    }
  }

  async predict(imageElement: HTMLVideoElement | HTMLImageElement): Promise<{ className: string; probability: number }[]> {
    if (!this.model || !this.metadata) {
      throw new Error('Model not loaded');
    }

    try {
      // Preprocess image
      const tensor = tf.browser.fromPixels(imageElement)
        .resizeNearestNeighbor([224, 224]) // Typical size for Teachable Machine models
        .toFloat()
        .div(255.0)
        .expandDims(0);

      // Make prediction
      const predictions = await this.model.predict(tensor) as tf.Tensor;
      const predictionData = await predictions.data();
      
      // Clean up tensors
      tensor.dispose();
      predictions.dispose();

      // Format results
      const results = Array.from(predictionData).map((probability, index) => ({
        className: this.metadata.labels[index],
        probability
      }));

      return results.sort((a, b) => b.probability - a.probability);
    } catch (error) {
      console.error('Prediction error:', error);
      throw new Error('Failed to process image');
    }
  }

  isLoaded(): boolean {
    return this.model !== null && this.metadata !== null;
  }
}

export const teachableMachineModel = new TeachableMachineModel();
