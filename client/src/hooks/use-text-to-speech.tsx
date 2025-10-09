import { useState, useCallback } from 'react';

export function useTextToSpeech() {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isSupported = 'speechSynthesis' in window;

  const speak = useCallback((text: string) => {
    if (!isSupported) {
      setError('Text-to-speech is not supported in this browser');
      return;
    }

    if (!text.trim()) {
      return;
    }

    setError(null);

    // Cancel any ongoing speech
    speechSynthesis.cancel();

    // Wait a moment to ensure cancellation completed
    setTimeout(() => {
      const utterance = new SpeechSynthesisUtterance(text);
      
      // Use Malay language for BIM words, fallback to English
      const malayWords = ['makan', 'cinta', 'sakit kepala', 'kerja'];
      const isMalayWord = malayWords.includes(text.toLowerCase());
      
      if (isMalayWord) {
        utterance.lang = 'ms-MY'; // Malaysian Malay language
        
        // Try to find and use the best Malay voice
        const voices = speechSynthesis.getVoices();
        const malayVoice = voices.find(voice => 
          voice.lang.startsWith('ms') || voice.lang.includes('MY') || voice.lang.includes('Malay')
        );
        
        if (malayVoice) {
          utterance.voice = malayVoice;
          console.log('Using Malay voice:', malayVoice.name);
        } else {
          console.log('No specific Malay voice found, using default ms-MY');
        }
        
        utterance.rate = 0.7; // Slower for clear Malay pronunciation
        utterance.pitch = 1.0;
        utterance.volume = 1.0;
      } else {
        utterance.lang = 'en-US';
        utterance.rate = 0.8;
        utterance.pitch = 1;
        utterance.volume = 0.8;
      }

      utterance.onstart = () => {
        setIsSpeaking(true);
        console.log('Started speaking:', text);
      };

      utterance.onend = () => {
        setIsSpeaking(false);
        console.log('Finished speaking:', text);
      };

      utterance.onerror = (event) => {
        console.error('Speech synthesis error:', event);
        setError('Failed to speak text');
        setIsSpeaking(false);
      };

      speechSynthesis.speak(utterance);
    }, 100);
  }, [isSupported]);

  const stop = useCallback(() => {
    speechSynthesis.cancel();
    setIsSpeaking(false);
  }, []);

  return {
    speak,
    stop,
    isSpeaking,
    error,
    isSupported
  };
}
