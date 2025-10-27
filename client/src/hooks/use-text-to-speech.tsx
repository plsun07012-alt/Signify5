import { useState, useCallback, useRef } from 'react';

export function useTextToSpeech() {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const isSupported = 'speechSynthesis' in window;

  // BIM audio file mappings (support both mp3 and ogg formats)
  const bimAudioFiles: Record<string, string[]> = {
    'projek': ['/audio/projek.ogg', '/audio/projek.mp3'],
    'kerjasama': ['/audio/kerjasama.ogg', '/audio/kerjasama.mp3'],
    'buka': ['/audio/buka.mp3', '/audio/buka.ogg'],
    'tutup': ['/audio/tutup.mp3', '/audio/tutup.ogg'],
    'bincang': ['/audio/bincang.mp3', '/audio/bincang.ogg']
  };

  const speak = useCallback((text: string) => {
    if (!text.trim()) {
      return;
    }

    setError(null);

    // Stop any ongoing audio
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }

    // Cancel any ongoing speech synthesis
    speechSynthesis.cancel();

    const textLower = text.toLowerCase();
    
    // Check if we have a custom BIM audio file for this word
    if (bimAudioFiles[textLower]) {
      // Try audio files in order (first available format wins)
      const tryAudioFile = async (urls: string[], index = 0): Promise<void> => {
        if (index >= urls.length) {
          console.log('No audio files available, using TTS for:', text);
          playTTS(text);
          return;
        }

        const audio = new Audio(urls[index]);
        audioRef.current = audio;

        audio.onloadstart = () => {
          setIsSpeaking(true);
          console.log('Loading BIM audio for:', text, '- format:', urls[index].split('.').pop());
        };

        audio.onplay = () => {
          setIsSpeaking(true);
          console.log('Playing BIM audio for:', text);
        };

        audio.onended = () => {
          setIsSpeaking(false);
          console.log('Finished playing BIM audio for:', text);
        };

        audio.onerror = async () => {
          console.log(`Audio file ${urls[index]} not found, trying next format...`);
          await tryAudioFile(urls, index + 1);
        };

        audio.play().catch(async (err) => {
          console.log(`Failed to play ${urls[index]}, trying next format...`);
          await tryAudioFile(urls, index + 1);
        });
      };

      tryAudioFile(bimAudioFiles[textLower]);
    } else {
      // Use TTS for non-BIM words
      playTTS(text);
    }
  }, [isSupported]);

  const playTTS = (text: string) => {
    if (!isSupported) {
      setError('Text-to-speech is not supported in this browser');
      return;
    }

    setTimeout(() => {
      const utterance = new SpeechSynthesisUtterance(text);
      
      // Use Malay language for BIM words, fallback to English
      const malayWords = ['projek', 'kerjasama', 'buka', 'tutup', 'bincang'];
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
        
        utterance.rate = 0.7;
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
  };

  const stop = useCallback(() => {
    // Stop audio playback
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    // Stop TTS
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
