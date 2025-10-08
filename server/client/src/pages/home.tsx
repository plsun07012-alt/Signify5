import { useState, useEffect, useCallback } from 'react';
import { Settings, Hand, Brain } from 'lucide-react';
import { Link } from 'wouter';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { useTranslations, useCreateTranslation } from '@/hooks/use-translations';
import { useTextToSpeech } from '@/hooks/use-text-to-speech';
import { CameraView } from '@/components/camera-view';
import { TranslationDisplay } from '@/components/translation-display';
import { VoiceInput } from '@/components/voice-input';
import { ModeToggle } from '@/components/mode-toggle';
import { InstructionsModal } from '@/components/instructions-modal';
import { BIMInstructionCard } from '@/components/bim-instruction-card';
import type { AppMode, TranslationHistory } from '@/types';

export default function Home() {
  const [currentMode, setCurrentMode] = useState<AppMode>('camera');
  const [currentTranslation, setCurrentTranslation] = useState('');
  const [speechText, setSpeechText] = useState('');
  const [showInstructions, setShowInstructions] = useState(false);
  const { toast } = useToast();
  
  // Text-to-speech integration
  const { speak, isSpeaking, isSupported: isTTSSupported } = useTextToSpeech();
  
  // Database integration
  const { data: dbTranslations = [], isLoading: isLoadingTranslations } = useTranslations(10);
  const createTranslation = useCreateTranslation();

  // Show instructions on first visit
  useEffect(() => {
    const hasSeenInstructions = localStorage.getItem('signify_instructions_seen');
    if (!hasSeenInstructions) {
      setShowInstructions(true);
      localStorage.setItem('signify_instructions_seen', 'true');
    }
  }, []);

  const handleGestureDetected = useCallback((gesture: string) => {
    console.log('handleGestureDetected called with:', gesture);
    console.log('Current translation before update:', currentTranslation);
    
    // Always speak the detected gesture when it's different from current
    if (isTTSSupported && gesture && gesture !== currentTranslation) {
      speak(gesture);
      console.log('Speaking detected gesture:', gesture);
    }
    
    // Update current translation
    setCurrentTranslation(gesture);
    
    // Save to database only when gesture changes
    if (gesture !== currentTranslation) {
      console.log('Saving new gesture to database:', gesture);
      saveToDatabase(gesture, 'sign-to-text');
    } else {
      console.log('Gesture unchanged, not saving to database');
    }
  }, [currentTranslation, speak, isTTSSupported]);

  const handleSpeechDetected = useCallback((text: string) => {
    setSpeechText(text);
    // Save to database only when text changes
    if (text !== speechText) {
      saveToDatabase(text, 'speech-to-text');
    }
  }, [speechText]);

  const saveToDatabase = (text: string, type: 'sign-to-text' | 'speech-to-text') => {
    createTranslation.mutate({
      type,
      originalText: text,
      translatedText: text, // For now, original and translated are the same
      confidence: type === 'sign-to-text' ? '85' : '90' // String confidence values
    }, {
      onSuccess: () => {
        console.log(`${type} translation saved: ${text}`);
      },
      onError: (error) => {
        console.error('Failed to save translation:', error);
      }
    });
  };

  const handleCloseInstructions = () => {
    setShowInstructions(false);
  };

  // Convert database translations to local format for display
  const translationHistory: TranslationHistory[] = dbTranslations.map(t => ({
    id: t.id.toString(),
    text: t.originalText,
    timestamp: new Date(t.createdAt),
    type: t.type as 'sign-to-text' | 'speech-to-text'
  }));

  const currentDisplayText = currentMode === 'camera' ? currentTranslation : speechText;

  return (
    <div className="min-h-screen bg-gray-50 relative overflow-hidden">
      {/* Header */}
      <header className="bg-white shadow-sm border-b border-gray-200 relative z-30">
        <div className="px-4 py-3 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center">
              <Hand className="w-4 h-4 text-white" />
            </div>
            <h1 className="text-xl font-semibold text-gray-900">Signify</h1>
          </div>
          <div className="flex gap-1">
            <Link href="/training">
              <Button
                variant="ghost"
                size="sm"
                className="p-2 text-gray-600 hover:text-gray-900"
                title="AI Training Studio"
              >
                <Brain className="w-5 h-5" />
              </Button>
            </Link>
            <Button
              onClick={() => setShowInstructions(true)}
              variant="ghost"
              size="sm"
              className="p-2 text-gray-600 hover:text-gray-900"
              title="Instructions"
            >
              <Settings className="w-5 h-5" />
            </Button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="relative">
        {currentMode === 'camera' ? (
          <CameraView
            isActive={currentMode === 'camera'}
            onGestureDetected={handleGestureDetected}
          />
        ) : (
          <div className="aspect-[4/3] sm:aspect-video max-h-[60vh] bg-gradient-to-br from-blue-800 to-blue-900 flex items-center justify-center">
            <div className="text-center text-white">
              <Settings className="w-16 h-16 mb-3 opacity-50 mx-auto" />
              <p className="text-lg font-medium mb-2">Voice Mode Active</p>
              <p className="text-sm opacity-75">Use the microphone below to speak</p>
            </div>
          </div>
        )}

        <TranslationDisplay
          currentText={currentDisplayText}
          history={translationHistory}
          isSpeaking={isSpeaking}
        />

        {currentMode === 'camera' && <BIMInstructionCard />}

        {currentMode === 'voice' && (
          <VoiceInput onSpeechDetected={handleSpeechDetected} />
        )}
      </main>

      {/* Mode Toggle */}
      <ModeToggle
        currentMode={currentMode}
        onModeChange={setCurrentMode}
      />

      {/* Instructions Modal */}
      <InstructionsModal
        isVisible={showInstructions}
        onClose={handleCloseInstructions}
      />
    </div>
  );
}
