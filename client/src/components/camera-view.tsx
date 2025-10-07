import { useEffect } from 'react';
import { useCamera } from '@/hooks/use-camera';
import { useSignDetection } from '@/hooks/use-sign-detection';
import { useStableDetection } from '@/hooks/use-stable-detection';
import { Button } from '@/components/ui/button';
import { Camera, CameraOff } from 'lucide-react';

interface CameraViewProps {
  isActive: boolean;
  onGestureDetected?: (gesture: string) => void;
}

export function CameraView({ isActive, onGestureDetected }: CameraViewProps) {
  const { videoRef, isActive: cameraActive, isLoading, error, startCamera, stopCamera } = useCamera();
  const { detection, isModelLoading, modelError } = useSignDetection(videoRef.current, cameraActive);
  const { stableDetection, processDetection } = useStableDetection();

  // Process raw detection through stability filter
  useEffect(() => {
    processDetection(detection);
  }, [detection]); // Remove processDetection from dependencies to prevent infinite loop

  // Notify parent when stable gesture is detected
  useEffect(() => {
    if (stableDetection && onGestureDetected) {
      console.log('Camera view calling onGestureDetected with:', stableDetection.gesture);
      onGestureDetected(stableDetection.gesture);
    }
  }, [stableDetection]); // Remove onGestureDetected from dependencies to prevent infinite loop

  const handleToggleCamera = () => {
    if (cameraActive) {
      stopCamera();
    } else {
      startCamera();
    }
  };

  return (
    <div className="relative bg-black aspect-[4/3] sm:aspect-video max-h-[60vh]">
      {/* Camera Feed */}
      <video
        ref={videoRef}
        className={`w-full h-full object-cover ${cameraActive ? 'block' : 'hidden'} scale-x-[-1]`}
        autoPlay
        muted
        playsInline
      />

      {/* Placeholder when camera is off */}
      {!cameraActive && (
        <div className="w-full h-full bg-gradient-to-br from-gray-800 to-gray-900 flex items-center justify-center">
          <div className="text-center text-white">
            <Camera className="w-16 h-16 mb-3 opacity-50 mx-auto" />
            <p className="text-lg font-medium mb-2">BIM Detection Ready</p>
            <p className="text-sm opacity-75 mb-4">Show signs clearly: hai, terima kasih, ya, tidak</p>
            <p className="text-xs opacity-60">Make sure your hands are visible and well-lit</p>
            <Button 
              onClick={handleToggleCamera}
              disabled={isLoading}
              variant="secondary"
            >
              {isLoading ? 'Starting...' : 'Start Camera'}
            </Button>
          </div>
        </div>
      )}

      {/* Detection Overlay */}
      {stableDetection && cameraActive && (
        <div className="absolute inset-0 pointer-events-none">
          <div 
            className="absolute border-2 border-green-400 rounded-lg transition-opacity duration-200"
            style={{
              top: `${stableDetection.bounds?.y || 30}%`,
              left: `${stableDetection.bounds?.x || 25}%`,
              width: `${stableDetection.bounds?.width || 50}%`,
              height: `${stableDetection.bounds?.height || 40}%`,
            }}
          >
            <div className="absolute -top-12 left-0 bg-green-400 text-black text-2xl font-bold px-4 py-2 rounded">
              {stableDetection.gesture}
            </div>
          </div>
        </div>
      )}

      {/* Enhanced Detection Indicator */}
      {stableDetection && cameraActive && (
        <div className="absolute top-4 right-4 bg-black bg-opacity-70 rounded-lg px-3 py-2 text-white text-sm">
          <div className="space-y-1">
            <div className="flex items-center space-x-2">
              <div className="w-2 h-2 bg-green-400 rounded-full animate-pulse"></div>
              <span>Detected: <span className="font-medium text-green-300">{stableDetection.gesture}</span></span>
            </div>
            <div className="flex items-center space-x-2 text-xs">
              <span>Confidence: <span className="font-medium">{stableDetection.confidence}%</span></span>
            </div>
          </div>
        </div>
      )}

      {/* Detection Status */}
      {cameraActive && !stableDetection && (
        <div className="absolute top-4 right-4 bg-blue-600 bg-opacity-70 rounded-lg px-3 py-2 text-white text-sm">
          <div className="flex items-center space-x-2">
            <div className="w-2 h-2 bg-blue-300 rounded-full animate-pulse"></div>
            <span>Looking for BIM signs...</span>
          </div>
        </div>
      )}

      {/* Camera Toggle Button */}
      {cameraActive && (
        <div className="absolute top-4 left-4">
          <Button
            onClick={handleToggleCamera}
            size="sm"
            variant="secondary"
          >
            <CameraOff className="w-4 h-4" />
          </Button>
        </div>
      )}

      {/* Loading Indicator */}
      {(isLoading || isModelLoading) && (
        <div className="absolute inset-0 bg-black bg-opacity-50 flex items-center justify-center">
          <div className="bg-white rounded-lg p-6 text-center">
            <div className="w-8 h-8 border-4 border-blue-500 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
            <p className="text-sm text-gray-600">
              {isLoading ? 'Starting camera...' : 'Loading AI model...'}
            </p>
          </div>
        </div>
      )}

      {/* Error Display */}
      {(error || modelError) && (
        <div className="absolute top-4 left-4 right-4 bg-red-500 text-white rounded-lg p-3">
          <p className="text-sm">{error || modelError}</p>
        </div>
      )}
    </div>
  );
}
