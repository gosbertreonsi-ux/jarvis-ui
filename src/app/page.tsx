'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  Battery,
  BatteryCharging,
  Cpu,
  Mic,
  Radio,
  Shield,
  ShieldAlert,
  Sparkles,
  Terminal,
} from 'lucide-react';

interface TelemetryMetrics {
  batteryPercent: number;
  isCharging: boolean;
  cpuLoad: number;
  freeMemory: string;
  totalMemory: string;
}

interface JarvisMessage {
  status?: string;
  text?: string;
  action?: string;
  metrics?: TelemetryMetrics;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    [index: number]: {
      isFinal: boolean;
      [index: number]: {
        transcript: string;
      };
    };
    isFinal?: boolean;
  };
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  start: () => void;
  stop: () => void;
  onstart: (() => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onend: (() => void) | null;
}

interface WindowWithSpeechRecognition extends Window {
  SpeechRecognition?: new () => SpeechRecognitionLike;
  webkitSpeechRecognition?: new () => SpeechRecognitionLike;
}

export default function JarvisConsole() {
  const [isListening, setIsListening] = useState(false);
  const [terminalLogs, setTerminalLogs] = useState<string[]>([]);
  const [jarvisThought, setJarvisThought] = useState(
    'Initializing neural interface links...',
  );
  const [isConnected, setIsConnected] = useState(false);
  const [systemAction, setSystemAction] = useState('STANDBY');

  const [vitals, setVitals] = useState<TelemetryMetrics>({
    batteryPercent: 100,
    isCharging: false,
    cpuLoad: 0,
    freeMemory: '0.00',
    totalMemory: '0.00',
  });

  const socketRef = useRef<WebSocket | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const isSpeakingRef = useRef(false);

  /**
   * Speak JARVIS response aloud.
   * Microphone recognition is stopped first to prevent echo loops.
   */
  const vocalizeJarvisSpeech = (phraseText: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      return;
    }

    window.speechSynthesis.cancel();

    if (recognitionRef.current) {
      recognitionRef.current.stop();
    }

    isSpeakingRef.current = true;

    const vocalToken = new SpeechSynthesisUtterance(phraseText);
    const availableVoices = window.speechSynthesis.getVoices();

    const premiumVoice = availableVoices.find(
      (voice) =>
        voice.name.includes('Google US English') ||
        voice.name.includes('Microsoft David'),
    );

    if (premiumVoice) {
      vocalToken.voice = premiumVoice;
    }

    vocalToken.rate = 1.05;
    vocalToken.pitch = 0.9;

    vocalToken.onend = () => {
      isSpeakingRef.current = false;
    };

    vocalToken.onerror = () => {
      isSpeakingRef.current = false;
    };

    window.speechSynthesis.speak(vocalToken);
  };

  /**
   * Initialize WebSocket connection and speech recognition.
   */
  useEffect(() => {
    if (socketRef.current) {
      return;
    }

    const socket = new WebSocket('ws://localhost:8080/jarvis-core');

    socketRef.current = socket;

    socket.onopen = () => {
      setIsConnected(true);

      setTerminalLogs((previousLogs) => [
        '🟢 Neural Network Pipeline Connected successfully.',
        ...previousLogs.slice(0, 199),
      ]);
    };

    socket.onmessage = (event) => {
      try {
        if (typeof event.data !== 'string' || event.data.length > 65536) throw new Error('Invalid message size');
        const data: JarvisMessage = JSON.parse(event.data);
        if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Invalid message');

        if (data.status === 'TELEMETRY' && data.metrics) {
          setVitals(data.metrics);
          return;
        }

        if (typeof data.text === 'string' && data.text.length <= 4000) {
          setJarvisThought(data.text);
          vocalizeJarvisSpeech(data.text);

          if (typeof data.action === 'string' && data.action.length <= 100) {
            setSystemAction(data.action);
          }

          setTerminalLogs((previousLogs) => [
            `🤖 [JARVIS]: ${data.text}`,
            ...previousLogs.slice(0, 199),
          ]);
        }
      } catch (error) {
        console.error('JARVIS message parsing error:', error);

        setTerminalLogs((previousLogs) => [
          '⚠️ [SYSTEM]: Invalid response received from neural pipeline.',
          ...previousLogs.slice(0, 199),
        ]);
      }
    };

    socket.onerror = () => {
      setIsConnected(false);

      setTerminalLogs((previousLogs) => [
        '⚠️ Pipeline communication error.',
        ...previousLogs.slice(0, 199),
      ]);
    };

    socket.onclose = () => {
      setIsConnected(false);
      socketRef.current = null;

      setTerminalLogs((previousLogs) => [
        '🔴 Pipeline connection split from machine interface.',
        ...previousLogs.slice(0, 199),
      ]);
    };

    /**
     * Browser Speech Recognition
     */
    if (typeof window !== 'undefined') {
      const speechWindow = window as WindowWithSpeechRecognition;

      const SpeechRecognition =
        speechWindow.webkitSpeechRecognition ||
        speechWindow.SpeechRecognition;

      if (SpeechRecognition) {
        const recognizer = new SpeechRecognition();

        recognizer.continuous = false;
        recognizer.interimResults = false;
        recognizer.lang = 'en-US';

        recognizer.onstart = () => {
          setIsListening(true);
          setSystemAction('LISTENING');
        };

        recognizer.onresult = (event) => {
          if (isSpeakingRef.current) {
            return;
          }

          const resultIndex = event.resultIndex;
          const result = event.results[resultIndex];

          if (!result) {
            return;
          }

          const capturedText = result[0]?.transcript;

          if (!result.isFinal || !capturedText) {
            return;
          }

          const finalString = capturedText.trim();

          if (!finalString || finalString.length > 500) {
            return;
          }

          setTerminalLogs((previousLogs) => [
            `🎙️ [COMMAND]: "${finalString}"`,
            ...previousLogs.slice(0, 199),
          ]);

          if (
            socketRef.current &&
            socketRef.current.readyState === WebSocket.OPEN
          ) {
            socketRef.current.send(
              JSON.stringify({
                command: finalString,
              }),
            );
          }
        };

        recognizer.onend = () => {
          setIsListening(false);
          setSystemAction('STANDBY');
        };

        recognitionRef.current = recognizer;
      }
    }

    return () => {
      window.speechSynthesis?.cancel();

      if (recognitionRef.current) {
        recognitionRef.current.stop();
        recognitionRef.current = null;
      }

      if (socketRef.current) {
        socketRef.current.onclose = null;
        socketRef.current.onmessage = null;
        socketRef.current.onerror = null;
        socketRef.current.onopen = null;
        socketRef.current.close();
        socketRef.current = null;
      }
    };
  }, []);

  /**
   * Start or stop voice capture.
   */
  const triggerVoiceCaptureSession = () => {
    if (!recognitionRef.current) {
      alert(
        'Speech recognition is not supported by this browser. Please use Google Chrome.',
      );
      return;
    }

    if (isListening) {
      recognitionRef.current.stop();
      return;
    }

    if (!isConnected) { setJarvisThought('Connect to the local JARVIS service before starting voice capture.'); return; }
    window.speechSynthesis?.cancel();

    try {
      recognitionRef.current.start();
    } catch (error) {
      console.error('Speech recognition start error:', error);
    }
  };

  const isVaultLocked = systemAction === 'VAULT_LOCK';
  const isVaultUnlocked = systemAction === 'VAULT_UNLOCK';
  const isCurrentlyListening = systemAction === 'LISTENING';

  const ringColor = isVaultLocked
    ? 'border-rose-500/20'
    : 'border-cyan-500/20';

  const innerRingColor = isVaultLocked
    ? 'border-rose-400/10'
    : 'border-cyan-400/10';

  const buttonStateClass = isCurrentlyListening
    ? 'border-cyan-400 shadow-[0_0_40px_rgba(34,211,238,0.25)] scale-105'
    : isVaultLocked
      ? 'border-rose-500 shadow-[0_0_40px_rgba(244,63,94,0.25)]'
      : isVaultUnlocked
        ? 'border-emerald-400 shadow-[0_0_40px_rgba(52,211,153,0.25)]'
        : 'border-slate-800 hover:border-cyan-500/50 shadow-[0_0_20px_rgba(0,0,0,0.5)]';

  const thoughtTextClass = isCurrentlyListening
    ? 'text-cyan-300 italic'
    : isVaultLocked
      ? 'text-rose-400 italic'
      : isVaultUnlocked
        ? 'text-emerald-400 italic'
        : 'text-slate-500';

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100 p-8 font-mono flex flex-col justify-between selection:bg-cyan-500/30">
      {/* HEADER */}
      <header className="grid grid-cols-1 md:grid-cols-3 gap-6 border-b border-slate-800 pb-6 items-center">
        {/* BRAND */}
        <div className="flex items-center gap-3">
          <Cpu
            className={`h-6 w-6 ${
              isConnected
                ? 'text-cyan-400 animate-spin [animation-duration:10s]'
                : 'text-slate-600'
            }`}
          />

          <div>
            <h1 className="text-sm font-bold tracking-widest text-cyan-400">
              NEXORA :: JARVIS v2.5
            </h1>

            <p className="text-[10px] text-slate-500 uppercase mt-0.5">
              Tactical Command Platform Node // Commander Lee
            </p>
          </div>
        </div>

        {/* HARDWARE METRICS */}
        <div className="flex items-center justify-center gap-6 bg-slate-900/60 border border-slate-900 px-4 py-2 rounded-xl">
          {/* BATTERY */}
          <div className="flex items-center gap-2">
            {vitals.isCharging ? (
              <BatteryCharging className="h-4 w-4 text-emerald-400" />
            ) : (
              <Battery className="h-4 w-4 text-cyan-400" />
            )}

            <div className="text-[11px]">
              <p className="text-slate-500 uppercase font-bold text-[9px] tracking-wide">
                Battery
              </p>

              <p className="text-slate-200 font-bold">
                {vitals.batteryPercent}%
              </p>
            </div>
          </div>

          <div className="h-6 w-px bg-slate-800" />

          {/* CPU */}
          <div className="flex items-center gap-2">
            <Cpu className="h-4 w-4 text-indigo-400" />

            <div className="text-[11px]">
              <p className="text-slate-500 uppercase font-bold text-[9px] tracking-wide">
                CPU Load
              </p>

              <p className="text-slate-200 font-bold">
                {vitals.cpuLoad}%
              </p>
            </div>
          </div>

          <div className="h-6 w-px bg-slate-800" />

          {/* RAM */}
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-amber-400" />

            <div className="text-[11px]">
              <p className="text-slate-500 uppercase font-bold text-[9px] tracking-wide">
                RAM Free
              </p>

              <p className="text-slate-200 font-bold">
                {vitals.freeMemory} GB
              </p>
            </div>
          </div>
        </div>

        {/* SYSTEM STATUS */}
        <div className="flex items-center justify-end gap-3">
          {/* VAULT */}
          <div
            className={`flex items-center gap-2 bg-slate-900 border px-3 py-1.5 rounded text-xs transition-all ${
              isVaultLocked
                ? 'border-rose-900 text-rose-400 bg-rose-950/20'
                : 'border-slate-800 text-cyan-400'
            }`}
          >
            {isVaultLocked ? (
              <ShieldAlert className="h-3.5 w-3.5 animate-bounce" />
            ) : (
              <Shield className="h-3.5 w-3.5" />
            )}

            <span className="text-[10px] font-bold uppercase tracking-wider">
              {isVaultLocked ? 'Vault Sealed' : 'Vault Armed'}
            </span>
          </div>

          {/* CONNECTION */}
          <div className="flex items-center gap-2 bg-slate-900 border border-slate-800 px-3 py-1.5 rounded text-xs">
            <Radio
              className={`h-3 w-3 ${
                isConnected
                  ? 'text-cyan-400 animate-pulse'
                  : 'text-rose-500'
              }`}
            />

            <span className="text-slate-400 text-[11px] font-bold uppercase tracking-wider">
              {isConnected ? 'ONLINE' : 'OFFLINE'}
            </span>
          </div>
        </div>
      </header>

      {/* CENTER COGNITIVE RING INTERFACE */}
      <section className="flex flex-col items-center justify-center my-12 flex-1 gap-8">
        <div className="relative flex items-center justify-center">
          {/* OUTER RING */}
          <div
            className={`absolute rounded-full border border-dashed h-72 w-72 animate-spin [animation-duration:40s] ${ringColor}`}
          />

          {/* INNER RING */}
          <div
            className={`absolute rounded-full border border-double h-64 w-64 animate-spin [animation-duration:15s] [animation-direction:reverse] ${innerRingColor}`}
          />

          {/* MAIN MICROPHONE BUTTON */}
          <button
            type="button"
            onClick={triggerVoiceCaptureSession}
            aria-label={
              isListening
                ? 'Stop listening'
                : 'Start JARVIS voice recognition'
            }
            className={`relative rounded-full h-48 w-48 bg-slate-900 border flex flex-col items-center justify-center shadow-2xl transition-all duration-500 cursor-pointer group focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${buttonStateClass}`}
          >
            <Mic
              className={`h-12 w-12 ${
                isCurrentlyListening
                  ? 'text-cyan-400 animate-pulse'
                  : 'text-slate-600 group-hover:text-cyan-400 transition-colors duration-300'
              }`}
            />

            <span className="absolute bottom-4 text-[10px] text-slate-500 uppercase tracking-widest">
              {isListening ? 'Listening...' : 'Tap to Speak'}
            </span>

            {isListening && (
              <span className="absolute inset-0 rounded-full border-2 border-cyan-400 animate-ping" />
            )}
          </button>
        </div>

        {/* JARVIS THOUGHT */}
        <div className="max-w-2xl w-full text-center">
          <p
            className={`text-xs tracking-wide leading-relaxed font-sans ${thoughtTextClass}`}
          >
            &quot;{jarvisThought}&quot;
          </p>
        </div>

        {/* TERMINAL LOG */}
        <div className="w-full max-w-2xl min-h-24 max-h-48 overflow-y-auto border border-slate-900 bg-slate-900/30 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-3 text-slate-600">
            <Terminal className="h-3.5 w-3.5" />

            <span className="text-[9px] uppercase tracking-widest">
              Neural Terminal
            </span>
          </div>

          {terminalLogs.length === 0 ? (
            <p className="text-[10px] text-slate-700">
              Awaiting neural pipeline activity...
            </p>
          ) : (
            terminalLogs.map((log, index) => (
              <p
                key={`${log}-${index}`}
                className="text-[10px] text-slate-400 mt-1 leading-relaxed"
              >
                {log}
              </p>
            ))
          )}
        </div>
      </section>
    </main>
  );
}