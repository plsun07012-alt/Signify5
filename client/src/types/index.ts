export interface DetectionResult {
  gesture: string;
  confidence: number;
  bounds?: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
}

export interface TranslationHistory {
  id: string;
  text: string;
  timestamp: Date;
  type: 'sign-to-text' | 'speech-to-text';
}

export type AppMode = 'camera' | 'voice';
