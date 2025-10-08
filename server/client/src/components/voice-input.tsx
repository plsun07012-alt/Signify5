import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useSpeechRecognition } from '@/hooks/use-speech-recognition';
import { Mic, MicOff, Globe } from 'lucide-react';

interface VoiceInputProps {
  onSpeechDetected?: (text: string) => void;
}

export function VoiceInput({ onSpeechDetected }: VoiceInputProps) {
  const [selectedLanguage, setSelectedLanguage] = useState<'en-US' | 'ms-MY'>('en-US');
  
  const { 
    transcript, 
    isListening, 
    error, 
    isSupported, 
    currentLanguage,
    toggleListening, 
    clearTranscript,
    changeLanguage
  } = useSpeechRecognition({ language: selectedLanguage });

  const handleLanguageChange = (language: 'en-US' | 'ms-MY') => {
    setSelectedLanguage(language);
    changeLanguage(language);
  };

  // Notify parent when speech is detected
  useEffect(() => {
    if (transcript && onSpeechDetected) {
      onSpeechDetected(transcript);
    }
  }, [transcript]); // Remove onSpeechDetected from dependencies to prevent infinite loop

  if (!isSupported) {
    return (
      <div className="bg-blue-50 border-t border-blue-200 p-4">
        <div className="text-center text-red-600">
          <p className="text-sm">Speech recognition is not supported in this browser.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-blue-50 border-t border-blue-200 p-4">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-sm font-medium text-gray-700">Voice to Text</h3>
        <div className="flex items-center space-x-2">
          {isListening && (
            <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></div>
          )}
          <span className="text-xs text-gray-600">
            {isListening ? 'Listening...' : 'Ready'}
          </span>
        </div>
      </div>

      {/* Language Selection */}
      <div className="flex items-center gap-2 mb-3">
        <Globe className="w-4 h-4 text-gray-500" />
        <Select
          value={currentLanguage}
          onValueChange={(value: 'en-US' | 'ms-MY') => handleLanguageChange(value)}
          disabled={isListening}
        >
          <SelectTrigger className="w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="en-US">English (US)</SelectItem>
            <SelectItem value="ms-MY">Bahasa Malaysia</SelectItem>
          </SelectContent>
        </Select>
      </div>
      
      <div className="bg-white rounded-lg p-3 mb-3 min-h-[3rem] flex items-center">
        <p className="text-gray-600">
          {error ? (
            <span className="text-red-600">{error}</span>
          ) : transcript ? (
            <span className="text-gray-900">{transcript}</span>
          ) : (
            <span className="italic">
              {currentLanguage === 'ms-MY' 
                ? 'Tekan mikrofon untuk mula mendengar...' 
                : 'Tap microphone to start listening...'}
            </span>
          )}
        </p>
      </div>

      {/* Microphone Control */}
      <div className="flex justify-center space-x-2">
        <Button
          onClick={toggleListening}
          className={`w-16 h-16 rounded-full shadow-lg transition-all duration-200 transform hover:scale-105 ${
            isListening 
              ? 'bg-red-500 hover:bg-red-600' 
              : 'bg-blue-600 hover:bg-blue-700'
          }`}
        >
          {isListening ? (
            <MicOff className="w-6 h-6 text-white" />
          ) : (
            <Mic className="w-6 h-6 text-white" />
          )}
        </Button>
        
        {transcript && (
          <Button
            onClick={clearTranscript}
            variant="outline"
            size="sm"
            className="self-end"
          >
            Clear
          </Button>
        )}
      </div>
    </div>
  );
}
