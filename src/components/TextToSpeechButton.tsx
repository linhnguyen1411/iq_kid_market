import React, { useEffect, useRef, useState } from 'react';
import { Volume2, Square } from 'lucide-react';

interface TextToSpeechButtonProps {
  text: string;
  className?: string;
}

export const TextToSpeechButton: React.FC<TextToSpeechButtonProps> = ({ text, className = '' }) => {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);

  const stopSpeaking = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    utteranceRef.current = null;
    setIsSpeaking(false);
  };

  useEffect(() => {
    stopSpeaking();
    return () => {
      stopSpeaking();
    };
  }, [text]);

  useEffect(() => {
    return () => stopSpeaking();
  }, []);

  const handleSpeak = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (typeof window === 'undefined' || !('speechSynthesis' in window) || !text) return;

    if (isSpeaking) {
      stopSpeaking();
      return;
    }

    stopSpeaking();

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'vi-VN';
    utterance.rate = 0.9;
    utterance.pitch = 1.1;

    utterance.onstart = () => setIsSpeaking(true);
    utterance.onend = () => {
      if (utteranceRef.current === utterance) {
        utteranceRef.current = null;
        setIsSpeaking(false);
      }
    };
    utterance.onerror = () => {
      if (utteranceRef.current === utterance) {
        utteranceRef.current = null;
        setIsSpeaking(false);
      }
    };

    utteranceRef.current = utterance;
    window.speechSynthesis.speak(utterance);
  };

  return (
    <button
      type="button"
      onClick={handleSpeak}
      title={isSpeaking ? 'Dừng đọc' : 'Nghe đọc đề bài'}
      aria-label={isSpeaking ? 'Dừng đọc' : 'Nghe đọc đề bài'}
      aria-pressed={isSpeaking}
      className={`min-h-[44px] min-w-[44px] px-3 rounded-xl transition-all cursor-pointer flex items-center justify-center gap-1.5 text-xs font-bold shrink-0 ${
        isSpeaking
          ? 'bg-amber-100 text-amber-800 ring-2 ring-amber-300'
          : 'bg-indigo-50 hover:bg-indigo-100 text-indigo-600'
      } ${className}`}
    >
      {isSpeaking ? (
        <>
          <Square className="w-3.5 h-3.5 fill-current" />
          <span>Dừng đọc</span>
        </>
      ) : (
        <Volume2 className="w-4 h-4" />
      )}
    </button>
  );
};

export default TextToSpeechButton;
