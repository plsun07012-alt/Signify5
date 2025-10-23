import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';

interface InstructionsModalProps {
  isVisible: boolean;
  onClose: () => void;
}

export function InstructionsModal({ isVisible, onClose }: InstructionsModalProps) {
  return (
    <Dialog open={isVisible} onOpenChange={onClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>How to Use Signify</DialogTitle>
          <DialogDescription>
            Learn to use the BIM (Bahasa Isyarat Malaysia) sign language translator
          </DialogDescription>
        </DialogHeader>
        
        <div className="space-y-4">
          <div className="flex items-start space-x-3">
            <div className="w-8 h-8 bg-blue-600 rounded-full flex items-center justify-center flex-shrink-0">
              <span className="text-white font-medium text-sm">1</span>
            </div>
            <div>
              <h3 className="font-medium text-gray-900">BIM Sign Language Detection</h3>
              <p className="text-sm text-gray-600 mt-1">
                Point your camera at BIM (Bahasa Isyarat Malaysia) gestures. The app recognizes "kita" (finger rotating anticlockwise near chest), "ibu" (open palm at chin), "bapa" (open palm at forehead), "hari" (flat hand moving outward), and "kamu" (palm facing upwards).
              </p>
            </div>
          </div>
          
          <div className="flex items-start space-x-3">
            <div className="w-8 h-8 bg-blue-600 rounded-full flex items-center justify-center flex-shrink-0">
              <span className="text-white font-medium text-sm">2</span>
            </div>
            <div>
              <h3 className="font-medium text-gray-900">Voice to Text</h3>
              <p className="text-sm text-gray-600 mt-1">
                Tap the microphone button to convert speech to text for the other person to read.
              </p>
            </div>
          </div>
          
          <div className="flex items-start space-x-3">
            <div className="w-8 h-8 bg-blue-600 rounded-full flex items-center justify-center flex-shrink-0">
              <span className="text-white font-medium text-sm">3</span>
            </div>
            <div>
              <h3 className="font-medium text-gray-900">Switch Modes</h3>
              <p className="text-sm text-gray-600 mt-1">
                Use the toggle at the bottom to switch between camera and voice modes.
              </p>
            </div>
          </div>
        </div>
        
        <div className="mt-6 pt-4 border-t border-gray-200">
          <Button 
            onClick={onClose}
            className="w-full bg-blue-600 text-white hover:bg-blue-700"
          >
            Got it!
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
