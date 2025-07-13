import { Button } from '@/components/ui/button';
import { Camera, Mic } from 'lucide-react';
import type { AppMode } from '@/types';

interface ModeToggleProps {
  currentMode: AppMode;
  onModeChange: (mode: AppMode) => void;
}

export function ModeToggle({ currentMode, onModeChange }: ModeToggleProps) {
  return (
    <div className="fixed bottom-6 left-1/2 transform -translate-x-1/2 z-40">
      <div className="bg-white rounded-full shadow-lg border border-gray-200 p-1 flex">
        <Button
          onClick={() => onModeChange('camera')}
          className={`flex items-center space-x-2 px-4 py-2 rounded-full transition-all duration-200 ${
            currentMode === 'camera'
              ? 'bg-blue-600 text-white hover:bg-blue-700'
              : 'bg-transparent text-gray-600 hover:bg-gray-50'
          }`}
        >
          <Camera className="w-4 h-4" />
          <span className="text-sm font-medium">Camera</span>
        </Button>
        <Button
          onClick={() => onModeChange('voice')}
          className={`flex items-center space-x-2 px-4 py-2 rounded-full transition-all duration-200 ${
            currentMode === 'voice'
              ? 'bg-blue-600 text-white hover:bg-blue-700'
              : 'bg-transparent text-gray-600 hover:bg-gray-50'
          }`}
        >
          <Mic className="w-4 h-4" />
          <span className="text-sm font-medium">Voice</span>
        </Button>
      </div>
    </div>
  );
}
