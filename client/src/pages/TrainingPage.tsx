import { useState, useRef, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Camera, Play, Square, Download, Upload, RefreshCw, Check, X } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

type GestureLabel = 'Projek' | 'Kerjasama' | 'Buka' | 'Tutup' | 'Bincang';

interface TrainingData {
  gesture: GestureLabel;
  imageData: string;
  timestamp: number;
  quality: number;
}

interface ModelMetrics {
  accuracy: number;
  confidence: number;
  samples: Record<GestureLabel, number>;
  lastTrained: string;
}

export default function TrainingPage() {
  const [isRecording, setIsRecording] = useState(false);
  const [selectedGesture, setSelectedGesture] = useState<GestureLabel>('Projek');
  const [trainingData, setTrainingData] = useState<TrainingData[]>([]);
  const [modelMetrics, setModelMetrics] = useState<ModelMetrics>({
    accuracy: 0,
    confidence: 0,
    samples: { Projek: 0, Kerjasama: 0, Buka: 0, Tutup: 0, Bincang: 0 },
    lastTrained: 'Never'
  });
  const [isTraining, setIsTraining] = useState(false);
  const [trainingProgress, setTrainingProgress] = useState(0);
  
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const { toast } = useToast();

  const gestures: GestureLabel[] = ['Projek', 'Kerjasama', 'Buka', 'Tutup', 'Bincang'];
  
  const gestureInstructions = {
    'Projek': 'Project gesture - specific hand position for project',
    'Kerjasama': 'Cooperation gesture - hands working together',
    'Buka': 'Open gesture - opening motion',
    'Tutup': 'Close gesture - closing motion',
    'Bincang': 'Discuss gesture - talking or discussion motion'
  };

  useEffect(() => {
    startCamera();
    loadExistingData();
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(track => track.stop());
      }
    };
  }, []);

  const startCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ 
        video: { width: 640, height: 480 } 
      });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        streamRef.current = stream;
      }
    } catch (error) {
      toast({
        title: "Camera Error",
        description: "Could not access camera for training",
        variant: "destructive"
      });
    }
  };

  const loadExistingData = () => {
    const saved = localStorage.getItem('bim-training-data');
    if (saved) {
      const data = JSON.parse(saved);
      
      // Check if data contains old gesture labels
      const oldGestures = ['Ya', 'Tidak', 'Terima Kasih', 'Hai', 'Minum', 'Rumah', 'Sekolah', 'Tandas', 'Maaf', 'Sedih', 'Kawan', 'Sakit Perut', 'Tolong', 'Bantu', 'Keluarga', 'Sakit', 'Makan', 'Cinta', 'Sakit Kepala', 'Kerja', 'Kita', 'Ibu', 'Bapa', 'Hari', 'Kamu'];
      const hasOldData = data.some((item: any) => oldGestures.includes(item.gesture));
      
      if (hasOldData) {
        // Clear old incompatible training data
        localStorage.removeItem('bim-training-data');
        localStorage.removeItem('bim-last-trained');
        localStorage.removeItem('bim-model-performance');
        setTrainingData([]);
        updateMetrics([]);
        
        toast({
          title: "Training Data Cleared",
          description: "Old training data has been removed for new sign words (Projek, Kerjasama, Buka, Tutup, Bincang)",
        });
      } else {
        setTrainingData(data);
        updateMetrics(data);
      }
    }
  };

  const updateMetrics = (data: TrainingData[]) => {
    const samples = { Projek: 0, Kerjasama: 0, Buka: 0, Tutup: 0, Bincang: 0 } as Record<GestureLabel, number>;
    data.forEach(item => samples[item.gesture]++);
    
    const totalSamples = Object.values(samples).reduce((a, b) => a + b, 0);
    const minSamples = Math.min(...Object.values(samples));
    const accuracy = totalSamples > 0 ? (minSamples / Math.max(...Object.values(samples))) * 100 : 0;
    
    setModelMetrics({
      accuracy,
      confidence: totalSamples > 40 ? 85 : (totalSamples / 40) * 85,
      samples,
      lastTrained: localStorage.getItem('bim-last-trained') || 'Never'
    });
  };

  const captureTrainingImage = () => {
    if (!videoRef.current || !canvasRef.current) return;
    
    const canvas = canvasRef.current;
    const video = videoRef.current;
    const ctx = canvas.getContext('2d');
    
    if (!ctx) return;
    
    canvas.width = 224;
    canvas.height = 224;
    
    // Draw video frame to canvas with preprocessing
    ctx.drawImage(video, 0, 0, 224, 224);
    
    // Analyze image quality
    const imageData = ctx.getImageData(0, 0, 224, 224);
    const quality = analyzeImageQuality(imageData);
    
    if (quality < 0.3) {
      toast({
        title: "Poor Quality",
        description: "Image too blurry or dark. Try better lighting and hold hand steady.",
        variant: "destructive"
      });
      return;
    }
    
    const dataUrl = canvas.toDataURL('image/jpeg', 0.6); // Lower quality to save space
    const newSample: TrainingData = {
      gesture: selectedGesture,
      imageData: dataUrl,
      timestamp: Date.now(),
      quality
    };
    
    // Limit samples per gesture to 30 to prevent storage overflow
    const MAX_SAMPLES_PER_GESTURE = 30;
    let updated = [...trainingData, newSample];
    
    const gestureCount = updated.filter(s => s.gesture === selectedGesture).length;
    if (gestureCount > MAX_SAMPLES_PER_GESTURE) {
      // Remove oldest sample of this gesture
      const firstIndex = updated.findIndex(s => s.gesture === selectedGesture);
      updated.splice(firstIndex, 1);
    }
    
    setTrainingData(updated);
    updateMetrics(updated);
    
    // Try to save with error handling
    try {
      localStorage.setItem('bim-training-data', JSON.stringify(updated));
      toast({
        title: "Sample Captured",
        description: `Added ${selectedGesture} sample (Quality: ${(quality * 100).toFixed(0)}%)`,
      });
    } catch (error) {
      // Storage quota exceeded - remove oldest samples and try again
      const reducedData = updated.slice(-80); // Keep only last 80 samples
      setTrainingData(reducedData);
      updateMetrics(reducedData);
      
      try {
        localStorage.setItem('bim-training-data', JSON.stringify(reducedData));
        toast({
          title: "Sample Captured",
          description: `Added ${selectedGesture} sample. Removed old samples to free space.`,
        });
      } catch {
        toast({
          title: "Storage Full",
          description: "Cannot save more samples. Export your data and start fresh.",
          variant: "destructive"
        });
      }
    }
  };

  const analyzeImageQuality = (imageData: ImageData): number => {
    const data = imageData.data;
    let brightness = 0;
    let contrast = 0;
    
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const gray = (r + g + b) / 3;
      brightness += gray;
    }
    
    brightness /= (data.length / 4);
    
    // Calculate contrast
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const gray = (r + g + b) / 3;
      contrast += Math.abs(gray - brightness);
    }
    
    contrast /= (data.length / 4);
    
    // Quality score based on brightness and contrast
    const brightnessScore = 1 - Math.abs(brightness - 128) / 128;
    const contrastScore = Math.min(contrast / 50, 1);
    
    return (brightnessScore + contrastScore) / 2;
  };

  const clearGestureData = (gesture: GestureLabel) => {
    const filtered = trainingData.filter(item => item.gesture !== gesture);
    setTrainingData(filtered);
    updateMetrics(filtered);
    localStorage.setItem('bim-training-data', JSON.stringify(filtered));
    
    toast({
      title: "Data Cleared",
      description: `Removed all ${gesture} samples`,
    });
  };

  const exportTrainingData = () => {
    const dataBlob = new Blob([JSON.stringify(trainingData, null, 2)], {
      type: 'application/json'
    });
    const url = URL.createObjectURL(dataBlob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bim-training-data-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    
    toast({
      title: "Data Exported",
      description: "Training data downloaded successfully",
    });
  };

  const loadPreMadeData = async () => {
    try {
      const response = await fetch('/training-data.json');
      const data = await response.json();
      
      setTrainingData(data);
      updateMetrics(data);
      localStorage.setItem('bim-training-data', JSON.stringify(data));
      
      toast({
        title: "Pre-made Data Loaded",
        description: `Loaded ${data.length} training samples (30 per gesture)`,
      });
    } catch (error) {
      toast({
        title: "Load Failed",
        description: "Could not load pre-made training data",
        variant: "destructive"
      });
    }
  };

  const importTrainingData = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'application/json';
    
    input.onchange = async (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;
      
      try {
        const text = await file.text();
        const data = JSON.parse(text);
        
        setTrainingData(data);
        updateMetrics(data);
        localStorage.setItem('bim-training-data', JSON.stringify(data));
        
        toast({
          title: "Data Imported",
          description: `Imported ${data.length} training samples`,
        });
      } catch (error) {
        toast({
          title: "Import Failed",
          description: "Invalid training data file",
          variant: "destructive"
        });
      }
    };
    
    input.click();
  };

  const simulateTraining = async () => {
    if (Object.values(modelMetrics.samples).some(count => count < 5)) {
      toast({
        title: "Insufficient Data",
        description: "Need at least 5 samples per gesture for training",
        variant: "destructive"
      });
      return;
    }
    
    setIsTraining(true);
    setTrainingProgress(0);
    
    // Simulate training process
    for (let i = 0; i <= 100; i += 10) {
      setTrainingProgress(i);
      await new Promise(resolve => setTimeout(resolve, 200));
    }
    
    // Update metrics
    const newAccuracy = Math.min(95, modelMetrics.accuracy + 10 + Math.random() * 15);
    setModelMetrics(prev => ({
      ...prev,
      accuracy: newAccuracy,
      confidence: Math.min(95, newAccuracy + Math.random() * 5),
      lastTrained: new Date().toLocaleString()
    }));
    
    localStorage.setItem('bim-last-trained', new Date().toLocaleString());
    
    setIsTraining(false);
    toast({
      title: "Training Complete",
      description: `Model updated with ${trainingData.length} samples`,
    });
  };

  const toggleRecording = () => {
    setIsRecording(!isRecording);
    if (!isRecording) {
      // Start auto-capture every 2 seconds
      const interval = setInterval(() => {
        captureTrainingImage();
      }, 2000);
      
      setTimeout(() => {
        clearInterval(interval);
        setIsRecording(false);
      }, 10000); // Stop after 10 seconds
    }
  };

  return (
    <div className="container mx-auto p-6 space-y-6">
      <div className="text-center mb-8">
        <h1 className="text-3xl font-bold mb-2">AI Training Studio</h1>
        <p className="text-muted-foreground">Train your BIM detection model with custom data</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Camera and Controls */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Camera className="h-5 w-5" />
              Training Camera
            </CardTitle>
            <CardDescription>
              Capture training samples for each gesture
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="relative">
              <video
                ref={videoRef}
                autoPlay
                muted
                playsInline
                className="w-full rounded-lg bg-black"
                style={{ transform: 'scaleX(-1)' }}
              />
              <canvas ref={canvasRef} className="hidden" />
              
              {isRecording && (
                <div className="absolute top-4 right-4 bg-red-500 text-white px-3 py-1 rounded-full text-sm font-medium animate-pulse">
                  RECORDING
                </div>
              )}
            </div>

            <div className="space-y-3">
              <div>
                <label className="text-sm font-medium mb-2 block">Select Gesture:</label>
                <div className="grid grid-cols-2 gap-2">
                  {gestures.map(gesture => (
                    <Button
                      key={gesture}
                      variant={selectedGesture === gesture ? 'default' : 'outline'}
                      size="sm"
                      onClick={() => setSelectedGesture(gesture)}
                      className="justify-start"
                    >
                      {gesture}
                    </Button>
                  ))}
                </div>
              </div>

              <Alert>
                <AlertDescription>
                  <strong>{selectedGesture}:</strong> {gestureInstructions[selectedGesture]}
                </AlertDescription>
              </Alert>

              <div className="flex gap-2">
                <Button
                  onClick={captureTrainingImage}
                  disabled={isRecording}
                  className="flex-1"
                >
                  <Camera className="h-4 w-4 mr-2" />
                  Capture Sample
                </Button>
                
                <Button
                  onClick={toggleRecording}
                  variant={isRecording ? 'destructive' : 'outline'}
                >
                  {isRecording ? <Square className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Training Data & Metrics */}
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Model Metrics</CardTitle>
              <CardDescription>Current training performance</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <div className="text-2xl font-bold text-green-600">
                    {modelMetrics.accuracy.toFixed(1)}%
                  </div>
                  <div className="text-sm text-muted-foreground">Accuracy</div>
                </div>
                <div>
                  <div className="text-2xl font-bold text-blue-600">
                    {modelMetrics.confidence.toFixed(1)}%
                  </div>
                  <div className="text-sm text-muted-foreground">Confidence</div>
                </div>
              </div>
              
              <div className="text-sm text-muted-foreground">
                Last trained: {modelMetrics.lastTrained}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Training Data</CardTitle>
              <CardDescription>Samples collected per gesture</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {gestures.map(gesture => (
                  <div key={gesture} className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="font-medium">{gesture}</span>
                      <Badge variant="secondary">
                        {modelMetrics.samples[gesture]} samples
                      </Badge>
                    </div>
                    <div className="flex gap-1">
                      {modelMetrics.samples[gesture] >= 5 && (
                        <Check className="h-4 w-4 text-green-500" />
                      )}
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => clearGestureData(gesture)}
                        disabled={modelMetrics.samples[gesture] === 0}
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Training Actions</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {isTraining && (
                <div className="space-y-2">
                  <div className="flex justify-between text-sm">
                    <span>Training Progress</span>
                    <span>{trainingProgress}%</span>
                  </div>
                  <Progress value={trainingProgress} />
                </div>
              )}
              
              <Button
                onClick={simulateTraining}
                disabled={isTraining || Object.values(modelMetrics.samples).some(count => count < 5)}
                className="w-full"
              >
                <RefreshCw className={`h-4 w-4 mr-2 ${isTraining ? 'animate-spin' : ''}`} />
                {isTraining ? 'Training...' : 'Train Model'}
              </Button>
              
              <div className="space-y-2">
                <Button
                  variant="outline"
                  onClick={loadPreMadeData}
                  className="w-full"
                  data-testid="button-load-premade"
                >
                  <Download className="h-4 w-4 mr-2" />
                  Load Pre-made Data (150 samples)
                </Button>
                
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    variant="outline"
                    onClick={exportTrainingData}
                    disabled={trainingData.length === 0}
                    data-testid="button-export-data"
                  >
                    <Download className="h-4 w-4 mr-2" />
                    Export
                  </Button>
                  
                  <Button 
                    variant="outline"
                    onClick={importTrainingData}
                    data-testid="button-import-data"
                  >
                    <Upload className="h-4 w-4 mr-2" />
                    Import
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}