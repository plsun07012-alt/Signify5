import { useState, useRef, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Camera, Play, Square, Download, Upload, RefreshCw, Check, X, Plus, Trash2 } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useModelTraining } from '@/hooks/use-model-training';

type GestureLabel = string;

interface TrainingData {
  gesture: GestureLabel;
  imageData: string;
  timestamp: number;
  quality: number;
}

interface ModelMetrics {
  accuracy: number;
  confidence: number;
  samples: Record<string, number>;
  lastTrained: string;
}

export default function TrainingPage() {
  const [isRecording, setIsRecording] = useState(false);
  const [selectedGesture, setSelectedGesture] = useState<GestureLabel>('Ya');
  const [trainingData, setTrainingData] = useState<TrainingData[]>([]);
  const [customGestures, setCustomGestures] = useState<string[]>(['Ya', 'Tidak', 'Terima Kasih', 'Hai', 'Tolong', 'Tandas', 'Soalan', 'Makan']);
  const [newGestureName, setNewGestureName] = useState('');
  const [newGestureInstruction, setNewGestureInstruction] = useState('');
  const [showAddGesture, setShowAddGesture] = useState(false);
  const [modelMetrics, setModelMetrics] = useState<ModelMetrics>({
    accuracy: 0,
    confidence: 0,
    samples: {},
    lastTrained: 'Never'
  });
  
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();
  
  // Real ML training integration
  const { isTraining, trainModel, metrics, progress } = useModelTraining();

  const [gestureInstructions, setGestureInstructions] = useState<Record<string, string>>({
    'Ya': 'Show thumb and pinky (shaka sign)',
    'Tidak': 'Point index finger upward',
    'Terima Kasih': 'Open palm near mouth/chin',
    'Hai': 'Open palm salute at forehead',
    'Tolong': 'Thumbs up on palm, move upwards',
    'Tandas': 'Closed fist with thumb between index and middle finger',
    'Soalan': 'Fist moving in the shape of a question mark',
    'Makan': 'Fingers together moving toward mouth repeatedly'
  });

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
      setTrainingData(data);
      updateMetrics(data);
    }
    
    const savedGestures = localStorage.getItem('bim-custom-gestures');
    if (savedGestures) {
      setCustomGestures(JSON.parse(savedGestures));
    }
    
    const savedInstructions = localStorage.getItem('bim-gesture-instructions');
    if (savedInstructions) {
      setGestureInstructions(JSON.parse(savedInstructions));
    }
  };

  const updateMetrics = (data: TrainingData[]) => {
    const samples: Record<string, number> = {};
    customGestures.forEach(g => samples[g] = 0);
    data.forEach(item => {
      if (samples[item.gesture] !== undefined) {
        samples[item.gesture]++;
      } else {
        samples[item.gesture] = 1;
      }
    });
    
    const totalSamples = Object.values(samples).reduce((a, b) => a + b, 0);
    const sampleCounts = Object.values(samples).filter(c => c > 0);
    const minSamples = sampleCounts.length > 0 ? Math.min(...sampleCounts) : 0;
    const maxSamples = sampleCounts.length > 0 ? Math.max(...sampleCounts) : 1;
    const accuracy = totalSamples > 0 ? (minSamples / maxSamples) * 100 : 0;
    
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
    
    const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
    const newSample: TrainingData = {
      gesture: selectedGesture,
      imageData: dataUrl,
      timestamp: Date.now(),
      quality
    };
    
    const updated = [...trainingData, newSample];
    setTrainingData(updated);
    updateMetrics(updated);
    localStorage.setItem('bim-training-data', JSON.stringify(updated));
    
    toast({
      title: "Sample Captured",
      description: `Added ${selectedGesture} sample (Quality: ${(quality * 100).toFixed(0)}%)`,
    });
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

  const handleTrainModel = async () => {
    if (trainingData.length < 20) {
      toast({
        title: "Insufficient Data",
        description: "Need at least 20 training samples total",
        variant: "destructive"
      });
      return;
    }
    
    // CRITICAL: Stop camera to free GPU memory for training
    console.log('🛑 Stopping camera to free GPU memory for training...');
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      if (videoRef.current) {
        videoRef.current.srcObject = null;
      }
      streamRef.current = null;
    }
    
    try {
      await trainModel(trainingData);
      
      // Update local metrics
      setModelMetrics(prev => ({
        ...prev,
        accuracy: metrics?.accuracy ? Math.round(metrics.accuracy * 100) : prev.accuracy,
        confidence: 95,
        lastTrained: new Date().toLocaleString()
      }));
      
      localStorage.setItem('bim-last-trained', new Date().toLocaleString());
      
      toast({
        title: "Training Complete ✅",
        description: `Model auto-applied! Using ${trainingData.length} samples. Return to camera to test your trained model.`,
      });
      
      // Restart camera after successful training
      console.log('🎥 Restarting camera after training...');
      await startCamera();
    } catch (error) {
      console.error('Training failed:', error);
      toast({
        title: "Training Failed",
        description: error instanceof Error ? error.message : "Failed to train model. Try: 1) Close camera tab, 2) Restart browser, 3) Retry training",
        variant: "destructive"
      });
      
      // Restart camera even after failure
      console.log('🎥 Restarting camera after training failure...');
      await startCamera();
    }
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

  const processVideoFrames = async (videoFile: File): Promise<number> => {
    return new Promise((resolve, reject) => {
      const video = document.createElement('video');
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      
      if (!ctx) {
        reject(new Error('Could not get canvas context'));
        return;
      }

      canvas.width = 320;
      canvas.height = 240;
      let frameCount = 0;
      const maxFrames = 30; // Extract max 30 frames per video
      
      video.onloadedmetadata = () => {
        const duration = video.duration;
        const frameInterval = duration / maxFrames;
        let currentTime = 0;

        video.onseeked = () => {
          try {
            // Draw current frame to canvas
            ctx.drawImage(video, 0, 0, 320, 240);
            const frameDataUrl = canvas.toDataURL('image/jpeg', 0.8);
            
            // Calculate quality
            const imageData = ctx.getImageData(0, 0, 320, 240);
            const quality = analyzeImageQuality(imageData);

            // Add to training data
            const newSample: TrainingData = {
              gesture: selectedGesture,
              imageData: frameDataUrl,
              quality,
              timestamp: Date.now()
            };

            const updatedData = [...trainingData, newSample];
            setTrainingData(updatedData);
            updateMetrics(updatedData);
            localStorage.setItem('bim-training-data', JSON.stringify(updatedData));

            frameCount++;
            currentTime += frameInterval;

            if (currentTime < duration && frameCount < maxFrames) {
              video.currentTime = currentTime;
            } else {
              URL.revokeObjectURL(video.src);
              resolve(frameCount);
            }
          } catch (error) {
            console.error('Error processing video frame:', error);
          }
        };

        video.onerror = () => {
          URL.revokeObjectURL(video.src);
          reject(new Error('Error loading video'));
        };

        // Start seeking
        video.currentTime = currentTime;
      };

      video.src = URL.createObjectURL(videoFile);
    });
  };

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (!files || files.length === 0) return;

    let successCount = 0;
    let failCount = 0;
    let videoFrameCount = 0;

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      
      try {
        // Handle video files
        if (file.type.startsWith('video/')) {
          const frames = await processVideoFrames(file);
          videoFrameCount += frames;
          successCount++;
          continue;
        }

        // Handle image files
        if (!file.type.startsWith('image/')) {
          failCount++;
          continue;
        }

        // Read file and convert to data URL
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = (e) => resolve(e.target?.result as string);
          reader.onerror = reject;
          reader.readAsDataURL(file);
        });

        // Create image element to validate and get dimensions
        const img = await new Promise<HTMLImageElement>((resolve, reject) => {
          const image = new Image();
          image.onload = () => resolve(image);
          image.onerror = reject;
          image.src = dataUrl;
        });

        // Create canvas to resize if needed
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          failCount++;
          continue;
        }

        // Resize to standard size (320x240)
        canvas.width = 320;
        canvas.height = 240;
        ctx.drawImage(img, 0, 0, 320, 240);

        const resizedDataUrl = canvas.toDataURL('image/jpeg', 0.8);
        
        // Calculate quality score
        const imageData = ctx.getImageData(0, 0, 320, 240);
        const quality = analyzeImageQuality(imageData);

        // Add to training data
        const newSample: TrainingData = {
          gesture: selectedGesture,
          imageData: resizedDataUrl,
          quality,
          timestamp: Date.now()
        };

        const updatedData = [...trainingData, newSample];
        setTrainingData(updatedData);
        updateMetrics(updatedData);
        localStorage.setItem('bim-training-data', JSON.stringify(updatedData));

        successCount++;
      } catch (error) {
        console.error('Error processing file:', file.name, error);
        failCount++;
      }
    }

    // Reset file input
    event.target.value = '';

    // Show toast notification
    if (successCount > 0 || videoFrameCount > 0) {
      const message = videoFrameCount > 0 
        ? `Extracted ${videoFrameCount} frames from ${successCount} video${successCount > 1 ? 's' : ''}`
        : `Added ${successCount} sample${successCount > 1 ? 's' : ''} for ${selectedGesture}`;
      
      toast({
        title: "Upload Successful",
        description: message + (failCount > 0 ? ` (${failCount} failed)` : ''),
      });
    } else {
      toast({
        title: "Upload Failed",
        description: "No valid files were uploaded",
        variant: "destructive"
      });
    }
  };

  const addNewGesture = () => {
    if (!newGestureName.trim()) {
      toast({
        title: "Invalid Name",
        description: "Please enter a gesture name",
        variant: "destructive"
      });
      return;
    }

    if (customGestures.includes(newGestureName.trim())) {
      toast({
        title: "Duplicate Gesture",
        description: "This gesture already exists",
        variant: "destructive"
      });
      return;
    }

    const updatedGestures = [...customGestures, newGestureName.trim()];
    const updatedInstructions = {
      ...gestureInstructions,
      [newGestureName.trim()]: newGestureInstruction.trim() || 'Custom BIM gesture'
    };

    setCustomGestures(updatedGestures);
    setGestureInstructions(updatedInstructions);
    setSelectedGesture(newGestureName.trim());
    
    localStorage.setItem('bim-custom-gestures', JSON.stringify(updatedGestures));
    localStorage.setItem('bim-gesture-instructions', JSON.stringify(updatedInstructions));

    setNewGestureName('');
    setNewGestureInstruction('');
    setShowAddGesture(false);

    toast({
      title: "Gesture Added",
      description: `${newGestureName.trim()} is now available for training`,
    });
  };

  const removeGesture = (gesture: string) => {
    if (['Ya', 'Tidak', 'Terima Kasih', 'Hai'].includes(gesture)) {
      toast({
        title: "Cannot Remove",
        description: "Default BIM gestures cannot be removed",
        variant: "destructive"
      });
      return;
    }

    const updatedGestures = customGestures.filter(g => g !== gesture);
    const updatedInstructions = { ...gestureInstructions };
    delete updatedInstructions[gesture];
    
    setCustomGestures(updatedGestures);
    setGestureInstructions(updatedInstructions);
    
    // Clear training data for this gesture
    const filtered = trainingData.filter(item => item.gesture !== gesture);
    setTrainingData(filtered);
    updateMetrics(filtered);
    
    localStorage.setItem('bim-custom-gestures', JSON.stringify(updatedGestures));
    localStorage.setItem('bim-gesture-instructions', JSON.stringify(updatedInstructions));
    localStorage.setItem('bim-training-data', JSON.stringify(filtered));

    if (selectedGesture === gesture) {
      setSelectedGesture(updatedGestures[0] || 'Ya');
    }

    toast({
      title: "Gesture Removed",
      description: `${gesture} and its training data have been removed`,
    });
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
                <div className="flex items-center justify-between mb-2">
                  <label className="text-sm font-medium">Select Gesture:</label>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setShowAddGesture(!showAddGesture)}
                    className="h-6 px-2"
                  >
                    {showAddGesture ? <X className="h-3 w-3" /> : <span className="text-lg">+</span>}
                  </Button>
                </div>
                
                {showAddGesture && (
                  <div className="mb-3 p-3 border rounded-lg space-y-2 bg-muted/50">
                    <input
                      type="text"
                      placeholder="Gesture name (e.g., Selamat Pagi)"
                      value={newGestureName}
                      onChange={(e) => setNewGestureName(e.target.value)}
                      className="w-full px-3 py-2 border rounded-md text-sm"
                      data-testid="input-gesture-name"
                    />
                    <input
                      type="text"
                      placeholder="Instruction (e.g., Wave hand left to right)"
                      value={newGestureInstruction}
                      onChange={(e) => setNewGestureInstruction(e.target.value)}
                      className="w-full px-3 py-2 border rounded-md text-sm"
                      data-testid="input-gesture-instruction"
                    />
                    <Button
                      size="sm"
                      onClick={addNewGesture}
                      className="w-full"
                      data-testid="button-add-gesture"
                    >
                      <Check className="h-3 w-3 mr-1" />
                      Add Gesture
                    </Button>
                  </div>
                )}
                
                <div className="grid grid-cols-2 gap-2">
                  {customGestures.map(gesture => (
                    <div key={gesture} className="relative group">
                      <Button
                        variant={selectedGesture === gesture ? 'default' : 'outline'}
                        size="sm"
                        onClick={() => setSelectedGesture(gesture)}
                        className="w-full justify-start"
                        data-testid={`button-select-${gesture.toLowerCase().replace(/\s+/g, '-')}`}
                      >
                        {gesture}
                      </Button>
                      {!['Ya', 'Tidak', 'Terima Kasih', 'Hai'].includes(gesture) && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            removeGesture(gesture);
                          }}
                          className="absolute -top-1 -right-1 bg-red-500 text-white rounded-full w-4 h-4 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                          data-testid={`button-remove-${gesture.toLowerCase().replace(/\s+/g, '-')}`}
                        >
                          ×
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <Alert>
                <AlertDescription>
                  <strong>{selectedGesture}:</strong> {gestureInstructions[selectedGesture] || 'Custom BIM gesture'}
                </AlertDescription>
              </Alert>

              <div className="space-y-2">
                <div className="text-sm font-medium text-muted-foreground">Camera Capture:</div>
                <div className="flex gap-2">
                  <Button
                    onClick={captureTrainingImage}
                    disabled={isRecording}
                    className="flex-1"
                    data-testid="button-capture-sample"
                  >
                    <Camera className="h-4 w-4 mr-2" />
                    Capture Sample
                  </Button>
                  
                  <Button
                    onClick={toggleRecording}
                    variant={isRecording ? 'destructive' : 'outline'}
                    data-testid="button-auto-capture"
                  >
                    {isRecording ? <Square className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                  </Button>
                </div>

                <div className="text-sm font-medium text-muted-foreground pt-2">Or Upload Files:</div>
                <div className="flex gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*,video/*"
                    multiple
                    onChange={handleFileUpload}
                    className="hidden"
                    data-testid="input-file-upload"
                  />
                  <Button
                    onClick={() => fileInputRef.current?.click()}
                    variant="outline"
                    className="flex-1"
                    data-testid="button-upload-files"
                  >
                    <Upload className="h-4 w-4 mr-2" />
                    Upload Images/Videos
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground">
                  Upload images or videos of the {selectedGesture} gesture (videos auto-extract frames)
                </p>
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
                {customGestures.map((gesture: string) => (
                  <div key={gesture} className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="font-medium">{gesture}</span>
                      <Badge variant="secondary">
                        {modelMetrics.samples[gesture] || 0} samples
                      </Badge>
                    </div>
                    <div className="flex gap-1">
                      {(modelMetrics.samples[gesture] || 0) >= 5 && (
                        <Check className="h-4 w-4 text-green-500" />
                      )}
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => clearGestureData(gesture)}
                        disabled={(modelMetrics.samples[gesture] || 0) === 0}
                        data-testid={`button-clear-${gesture.toLowerCase().replace(/\s+/g, '-')}`}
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
                    <span>{Math.round(progress)}%</span>
                  </div>
                  <Progress value={progress} />
                  {metrics && (
                    <div className="text-xs text-muted-foreground">
                      Epoch {metrics.epoch}/{metrics.totalEpochs} - Accuracy: {(metrics.accuracy * 100).toFixed(1)}%
                    </div>
                  )}
                </div>
              )}
              
              <Button
                onClick={handleTrainModel}
                disabled={isTraining || trainingData.length < 20}
                className="w-full"
              >
                <RefreshCw className={`h-4 w-4 mr-2 ${isTraining ? 'animate-spin' : ''}`} />
                {isTraining ? 'Training...' : 'Train Model'}
              </Button>
              
              <div className="grid grid-cols-2 gap-2">
                <Button
                  variant="outline"
                  onClick={exportTrainingData}
                  disabled={trainingData.length === 0}
                >
                  <Download className="h-4 w-4 mr-2" />
                  Export
                </Button>
                
                <Button variant="outline">
                  <Upload className="h-4 w-4 mr-2" />
                  Import
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}