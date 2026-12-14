import { useCallback, useEffect, useRef, useState } from 'react';
import { saveVaultFile } from '../utils/indexedDbFiles';

interface SpeechRecognitionAlternative {
  transcript: string;
}

interface SpeechRecognitionResult {
  isFinal: boolean;
  0: SpeechRecognitionAlternative;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResult>;
}

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstance;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

export interface RecordedAudioResult {
  id: string;
  durationSec: number;
  mimeType: string;
  transcript?: string;
}

interface UseVoiceRecorderOptions {
  onFinalTranscript?: (text: string) => void;
}

export function useVoiceRecorder(options: UseVoiceRecorderOptions = {}) {
  const { onFinalTranscript } = options;
  const onFinalRef = useRef(onFinalTranscript);
  useEffect(() => {
    onFinalRef.current = onFinalTranscript;
  }, [onFinalTranscript]);

  const [isDictating, setIsDictating] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [isRecordingAudio, setIsRecordingAudio] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [voiceError, setVoiceError] = useState<string | null>(null);

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const startedAtRef = useRef<number>(0);
  const liveTranscriptAccumRef = useRef<string>('');

  const speechSupported = getSpeechRecognitionCtor() !== null;
  const audioSupported =
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices?.getUserMedia) &&
    typeof MediaRecorder !== 'undefined';

  const stopTimer = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  const stopDictation = useCallback(() => {
    try {
      recognitionRef.current?.stop();
    } catch {
      // Ignore already stopped
    }
    recognitionRef.current = null;
    setIsDictating(false);
    setInterimTranscript('');
  }, []);

  const startDictation = useCallback(
    (lang = 'en-IN') => {
      setVoiceError(null);
      const Ctor = getSpeechRecognitionCtor();
      if (!Ctor) {
        setVoiceError(
          'Live speech-to-text requires Chrome, Edge, or Safari SpeechRecognition.'
        );
        return false;
      }

      stopDictation();
      liveTranscriptAccumRef.current = '';

      try {
        const rec = new Ctor();
        rec.continuous = true;
        rec.interimResults = true;
        rec.lang = lang;

        rec.onresult = (event) => {
          let interim = '';
          let finalPiece = '';
          for (let i = event.resultIndex; i < event.results.length; i++) {
            const result = event.results[i];
            const piece = result[0]?.transcript ?? '';
            if (result.isFinal) {
              finalPiece += piece;
            } else {
              interim += piece;
            }
          }
          setInterimTranscript(interim.trim());
          if (finalPiece.trim()) {
            const cleaned = finalPiece.trim();
            liveTranscriptAccumRef.current = [
              liveTranscriptAccumRef.current,
              cleaned,
            ]
              .filter(Boolean)
              .join(' ');
            onFinalRef.current?.(cleaned);
          }
        };

        rec.onerror = (ev) => {
          if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
            setVoiceError('Microphone access was denied.');
          } else if (ev.error && ev.error !== 'aborted' && ev.error !== 'no-speech') {
            setVoiceError(`Voice recognition error: ${ev.error}`);
          }
        };

        rec.onend = () => {
          setIsDictating(false);
          setInterimTranscript('');
          recognitionRef.current = null;
        };

        recognitionRef.current = rec;
        rec.start();
        setIsDictating(true);
        return true;
      } catch {
        setVoiceError('Could not start voice dictation.');
        return false;
      }
    },
    [stopDictation]
  );

  const toggleDictation = useCallback(
    (lang = 'en-IN') => {
      if (isDictating) {
        stopDictation();
      } else {
        startDictation(lang);
      }
    },
    [isDictating, startDictation, stopDictation]
  );

  const startAudioRecording = useCallback(async () => {
    setVoiceError(null);
    if (!audioSupported) {
      setVoiceError('Audio recording is not supported in this browser.');
      return false;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];
      liveTranscriptAccumRef.current = '';

      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : '';

      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      mediaRecorderRef.current = recorder;
      startedAtRef.current = Date.now();
      setElapsedSec(0);
      stopTimer();
      timerRef.current = window.setInterval(() => {
        setElapsedSec(Math.floor((Date.now() - startedAtRef.current) / 1000));
      }, 500);

      recorder.start(250);
      setIsRecordingAudio(true);

      // Optionally capture live voice-to-text simultaneously when available
      if (getSpeechRecognitionCtor()) {
        startDictation('en-IN');
      }

      return true;
    } catch {
      setVoiceError(
        'Microphone unavailable or permission denied. You can also attach an audio file.'
      );
      return false;
    }
  }, [audioSupported, startDictation]);

  const stopAudioRecording = useCallback((): Promise<RecordedAudioResult | null> => {
    stopTimer();
    if (isDictating) {
      stopDictation();
    }

    const recorder = mediaRecorderRef.current;
    if (!recorder || recorder.state === 'inactive') {
      setIsRecordingAudio(false);
      return Promise.resolve(null);
    }

    return new Promise((resolve) => {
      recorder.onstop = async () => {
        const mime = recorder.mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: mime });
        const durationSec = Math.max(
          1,
          Math.round((Date.now() - startedAtRef.current) / 1000)
        );

        streamRef.current?.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
        mediaRecorderRef.current = null;
        setIsRecordingAudio(false);
        setElapsedSec(0);

        if (blob.size === 0) {
          resolve(null);
          return;
        }

        const dataUrl = await new Promise<string>((res, rej) => {
          const reader = new FileReader();
          reader.onload = () => res(String(reader.result ?? ''));
          reader.onerror = () => rej(new Error('Failed to encode audio'));
          reader.readAsDataURL(blob);
        });

        const clipId = `voice-${Date.now().toString(36)}-${Math.random()
          .toString(36)
          .slice(2, 6)}`;
        await saveVaultFile({
          id: clipId,
          fileName: `${clipId}.webm`,
          fileType: mime,
          dataUrl,
          sizeBytes: blob.size,
          savedAt: new Date().toISOString(),
        });

        resolve({
          id: clipId,
          durationSec,
          mimeType: mime,
          transcript: liveTranscriptAccumRef.current.trim() || undefined,
        });
      };

      recorder.stop();
    });
  }, [isDictating, stopDictation]);

  const cancelAudioRecording = useCallback(() => {
    stopTimer();
    if (isDictating) {
      stopDictation();
    }
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      recorder.onstop = null;
      recorder.stop();
    }
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    mediaRecorderRef.current = null;
    chunksRef.current = [];
    setIsRecordingAudio(false);
    setElapsedSec(0);
  }, [isDictating, stopDictation]);

  useEffect(() => {
    return () => {
      stopTimer();
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore
      }
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  return {
    speechSupported,
    audioSupported,
    isDictating,
    interimTranscript,
    isRecordingAudio,
    elapsedSec,
    voiceError,
    setVoiceError,
    startDictation,
    stopDictation,
    toggleDictation,
    startAudioRecording,
    stopAudioRecording,
    cancelAudioRecording,
  };
}
