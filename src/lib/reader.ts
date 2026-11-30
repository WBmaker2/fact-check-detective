import { useCallback, useEffect, useRef, useState } from 'react';

export type ReaderScale = 100 | 115 | 130;
const SCALE_KEY = 'fcd-reader-scale';

export function readStoredScale(): ReaderScale {
  const stored = Number(window.localStorage.getItem(SCALE_KEY));
  return stored === 115 || stored === 130 ? stored : 100;
}

export function applyReaderScale(scale: ReaderScale): void {
  document.documentElement.style.setProperty('--reader-scale', String(scale / 100));
  window.localStorage.setItem(SCALE_KEY, String(scale));
}

export function useReaderScale() {
  const [scale, setScale] = useState<ReaderScale>(100);

  useEffect(() => {
    const next = readStoredScale();
    setScale(next);
    applyReaderScale(next);
  }, []);

  const changeScale = useCallback((next: ReaderScale) => {
    setScale(next);
    applyReaderScale(next);
  }, []);

  return { scale, changeScale };
}

export function useSpeech() {
  const [supported, setSupported] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const activeRef = useRef(false);

  useEffect(() => {
    setSupported(typeof window !== 'undefined' && 'speechSynthesis' in window);
    return () => {
      activeRef.current = false;
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const stop = useCallback(() => {
    activeRef.current = false;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setSpeaking(false);
  }, []);

  const speak = useCallback((text: string) => {
    if (!text.trim() || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'ko-KR';
    utterance.rate = 0.9;
    utterance.pitch = 1;
    const voices = window.speechSynthesis.getVoices();
    const korean = voices.find((voice) => voice.lang.toLowerCase().startsWith('ko'));
    if (korean) utterance.voice = korean;
    utterance.onend = () => {
      if (activeRef.current) setSpeaking(false);
      activeRef.current = false;
    };
    utterance.onerror = () => {
      activeRef.current = false;
      setSpeaking(false);
    };
    activeRef.current = true;
    setSpeaking(true);
    window.speechSynthesis.speak(utterance);
  }, []);

  return { supported, speaking, speak, stop };
}
