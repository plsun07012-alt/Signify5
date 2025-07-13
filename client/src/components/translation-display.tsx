import { Button } from '@/components/ui/button';
import { useTextToSpeech } from '@/hooks/use-text-to-speech';
import { Volume2 } from 'lucide-react';
import type { TranslationHistory } from '@/types';

interface TranslationDisplayProps {
  currentText: string;
  history: TranslationHistory[];
}

export function TranslationDisplay({ currentText, history }: TranslationDisplayProps) {
  const { speak, isSpeaking } = useTextToSpeech();

  const handleSpeak = () => {
    if (currentText.trim()) {
      speak(currentText);
    }
  };

  return (
    <div className="bg-white border-t border-gray-200 p-4">
      {/* Current Detection */}
      <div className="mb-4">
        <div className="flex items-center justify-between mb-2">
          <h3 className="text-sm font-medium text-gray-700">Detected Sign</h3>
          <Button
            onClick={handleSpeak}
            disabled={!currentText.trim() || isSpeaking}
            size="sm"
            variant="ghost"
            className="text-xs text-blue-600 hover:text-blue-700"
          >
            <Volume2 className="w-3 h-3 mr-1" />
            {isSpeaking ? 'Speaking...' : 'Speak'}
          </Button>
        </div>
        <div className="bg-gray-50 rounded-lg p-3 min-h-[3rem] flex items-center">
          <p className="text-lg font-medium text-gray-900">
            {currentText || "Ready to detect BIM signs (hai, terima kasih, ya, tidak)..."}
          </p>
        </div>
      </div>

      {/* Translation History */}
      <div className="mb-4">
        <h3 className="text-sm font-medium text-gray-700 mb-2">Recent Translations</h3>
        <div className="space-y-2 max-h-32 overflow-y-auto">
          {history.length === 0 ? (
            <div className="text-center text-gray-500 text-sm py-4">
              No translations yet
            </div>
          ) : (
            history.slice(0, 5).map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between bg-gray-50 rounded p-2 text-sm"
              >
                <span className="text-gray-800 flex-1 truncate">{item.text}</span>
                <span className="text-xs text-gray-500 ml-2">
                  {item.timestamp.toLocaleTimeString([], { 
                    hour: '2-digit', 
                    minute: '2-digit' 
                  })}
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
