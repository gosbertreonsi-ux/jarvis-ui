'use client';

import React, { useState, useEffect, useRef } from 'react';
import { Terminal, Mic, Radio, Cpu, Battery, BatteryCharging, Shield, ShieldAlert, Sparkles } from 'lucide-react';

interface TelemetryMetrics {
  batteryPercent: number;
  isCharging: boolean;
  cpuLoad: number;
  freeMemory: string;
  totalMemory: string;
}

export default function JarvisConsole() {
  const [isListening, setIsListening] = useState(false);
  const [terminalLogs, setTerminalLogs] = useState<string[]>([]);
  const [jarvisThought, setJarvisOpeningText] = useState("Initializing neural interface links...");
  const [isConnected, setIsConnected] = useState(false);
  const [systemAction, setSystemAction] = useState("STANDBY");
  
  // TELEMETRY HUD STATES
  const [vitals, setVitals] = useState<TelemetryMetrics>({
    batteryPercent: 100,
    isCharging: false,
    cpuLoad: 0,
    freeMemory: "0.00",
    totalMemory: "0.00"
  });
  
  const socketRef = useRef<WebSocket | null>(null);
  const recognitionRef = useRef<any>(null);

  const vocalizeJarvisSpeech = (phraseText: string) => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const vocalToken = new SpeechSynthesisUtterance(phraseText);
      const availableVoices = window.speechSynthesis.getVoices();
      const premiumVoice = availableVoices.find(v => v.name.includes("Google US English") || v.name.includes("Microsoft David"));
      if (premiumVoice) vocalToken.voice = premiumVoice;
      vocalToken.rate = 1.05;
      vocalToken.pitch = 0.90;
      window.speechSynthesis.speak(vocalToken);
    }
  };

  useEffect(() => {
    const socket = new WebSocket('ws://localhost:8080/jarvis-core');
    socketRef.current = socket;

    socket.onopen = () => {
      setIsConnected(true);
      setTerminalLogs(prev => ["🟢 Neural Network Pipeline Connected successfully.", ...prev]);
    };

    socket.onmessage = (event) => {
      const data = JSON.parse(event.data);
      
      if (data.status === "TELEMETRY") {
        setVitals(data.metrics);
      } else {
        setJarvisOpeningText(data.text);
        vocalizeJarvisSpeech(data.text);
        if (data.action) setSystemAction(data.action);
        setTerminalLogs(prev => [`🤖 [JARVIS]: ${data.text}`, ...prev]);
      }
    };

    socket.onclose = () => {
      setIsConnected(false);
      setTerminalLogs(prev => ["🔴 Pipeline connection split from machine interface.", ...prev]);
    };

    if (typeof window !== 'undefined' && ('webkitSpeechRecognition' in window || 'SpeechRecognition' in window)) {
      const SpeechConfig = (window as any).webkitSpeechRecognition || (window as any).SpeechRecognition;
      const recognizer = new SpeechConfig();
      recognizer.continuous = false;
      recognizer.interimResults = false; // BLOCKS INTERIM SOUND SPIKES FROM STREAMING
      recognizer.lang = 'en-US';

      recognizer.onstart = () => {
        setIsListening(true);
        setSystemAction("LISTENING");
      };

      recognizer.onresult = (event: any) => {
        // STABILIZED FRAME BUFFER: Evaluates if the sentence structure is fully assembled before transmitting
        const resultIndex = event.resultIndex;
        if (event.results[resultIndex].isFinal || event.results[0].isFinal) {
          const capturedTextOutput = event.results[resultIndex][0].transcript;
          
          if (capturedTextOutput && capturedTextOutput.trim().length > 0) {
            setTerminalLogs(prev => [`🎙️ [COMMAND]: "${capturedTextOutput.trim()}"`, ...prev]);
            
            if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
              socketRef.current.send(JSON.stringify({ command: String(capturedTextOutput.trim()) }));
            }
          }
        }
      };

      recognizer.onerror = () => {
        setTerminalLogs(prev => ["⚠️ Cognitive error processing speech frequency modules.", ...prev]);
      };

      recognizer.onend = () => {
        setIsListening(false);
        setSystemAction("STANDBY");
      };

      recognitionRef.current = recognizer;
    }

    return () => {
      socket.close();
    };
  }, [systemAction]);

  const triggerVoiceCaptureSession = () => {
    if (!recognitionRef.current) {
      alert("Speech recognition metrics not supported on this browser engine layer. Please utilize Google Chrome.");
      return;
    }
    if (isListening) recognitionRef.current.stop();
    else recognitionRef.current.start();
  };

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100 p-8 font-mono flex flex-col justify-between selection:bg-cyan-500/30">
      {/* HUD HEADER PANEL SECTION WITH HARDWARE METRICS */}
      <header className="grid grid-cols-1 md:grid-cols-3 gap-6 border-b border-slate-800 pb-6 items-center">
        <div className="flex items-center gap-3">
          <Cpu className={`h-6 w-6 ${isConnected ? 'text-cyan-400 animate-spin [animation-duration:10s]' : 'text-slate-600'}`} />
          <div>
            <h1 className="text-sm font-bold tracking-widest text-cyan-400">NEXORA :: JARVIS v2.5</h1>
            <p className="text-[10px] text-slate-500 uppercase mt-0.5">Tactical Command Platform Node // Commander Lee</p>
          </div>
        </div>

        {/* REAL-TIME HARDWARE SENSOR MONITOR BARS */}
        <div className="flex items-center justify-center gap-6 bg-slate-900/60 border border-slate-900 px-4 py-2 rounded-xl">
          <div className="flex items-center gap-2">
            {vitals.isCharging ? <BatteryCharging className="h-4 w-4 text-emerald-400" /> : <Battery className="h-4 w-4 text-cyan-400" />}
            <div className="text-[11px]">
              <p className="text-slate-500 uppercase font-bold text-[9px] tracking-wide">Battery</p>
              <p className="text-slate-200 font-bold">{vitals.batteryPercent}%</p>
            </div>
          </div>
          <div className="h-6 w-px bg-slate-800" />
          <div className="flex items-center gap-2">
            <Cpu className="h-4 w-4 text-indigo-400" />
            <div className="text-[11px]">
              <p className="text-slate-500 uppercase font-bold text-[9px] tracking-wide">CPU Load</p>
              <p className="text-slate-200 font-bold">{vitals.cpuLoad}%</p>
            </div>
          </div>
          <div className="h-6 w-px bg-slate-800" />
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-amber-400" />
            <div className="text-[11px]">
              <p className="text-slate-500 uppercase font-bold text-[9px] tracking-wide">RAM Free</p>
              <p className="text-slate-200 font-bold">{vitals.freeMemory} GB</p>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-3">
          <div className={`flex items-center gap-2 bg-slate-900 border px-3 py-1.5 rounded text-xs transition-all ${
            systemAction === 'VAULT_LOCK' ? 'border-rose-900 text-rose-400 bg-rose-950/20' : 'border-slate-800 text-cyan-400'
          }`}>
            {systemAction === 'VAULT_LOCK' ? <ShieldAlert className="h-3.5 w-3.5 animate-bounce" /> : <Shield className="h-3.5 w-3.5" />}
            <span className="text-[10px] font-bold uppercase tracking-wider">{systemAction === 'VAULT_LOCK' ? 'Vault Sealed' : 'Vault Armed'}</span>
          </div>
          <div className="flex items-center gap-2 bg-slate-900 border border-slate-800 px-3 py-1.5 rounded text-xs">
            <Radio className={`h-3 w-3 ${isConnected ? 'text-cyan-400 animate-pulse' : 'text-rose-500'}`} />
            <span className="text-slate-400 text-[11px] font-bold uppercase tracking-wider">{isConnected ? 'ONLINE' : 'OFFLINE'}</span>
          </div>
        </div>
      </header>

      {/* CENTER COGNITIVE RING INTERFACE COMPONENT */}
      <section className="flex flex-col items-center justify-center my-12 flex-1 gap-8">
        <div className="relative flex items-center justify-center">
          <div className={`absolute rounded-full border border-dashed h-72 w-72 animate-spin [animation-duration:40s] ${
            systemAction === 'VAULT_LOCK' ? 'border-rose-500/20' : 'border-cyan-500/20'
          }`}></div>
          <div className={`absolute rounded-full border border-double h-64 w-64 animate-spin [animation-duration:15s] [animation-direction:reverse] ${
            systemAction === 'VAULT_LOCK' ? 'border-rose-400/10' : 'border-cyan-400/10'
          }`}></div>

          <button 
            type="button"
            onClick={triggerVoiceCaptureSession}
            className={`relative rounded-full h-48 w-48 bg-slate-900 border flex flex-col items-center justify-center shadow-2xl transition-all duration-500 cursor-pointer group focus:outline-none ${
              systemAction === "LISTENING" ? 'border-cyan-400 shadow-[0_0_40px_rgba(34,211,238,0.25)] scale-105' :
              systemAction === "VAULT_LOCK" ? 'border-rose-500 shadow-[0_0_40px_rgba(244,63,94,0.25)]' :
              systemAction === "VAULT_UNLOCK" ? 'border-emerald-400 shadow-[0_0_40px_rgba(52,211,153,0.25)]' :
              'border-slate-800 hover:border-cyan-500/50 shadow-[0_0_20px_rgba(0,0,0,0.5)]'
            }`}
          >
            <Mic className={`h-12 w-12 transition-colors ${
              systemAction === "LISTENING" ? 'text-cyan-400 animate-pulse' :
              systemAction === "VAULT_LOCK" ? 'text-rose-400' :
              'text-slate-400 group-hover:text-cyan-400'
            }`} />
            <span className="text-[9px] uppercase tracking-widest text-slate-500 font-bold mt-2 group-hover:text-cyan-400/70 transition-colors">
              {isListening ? 'Intercepting' : 'Initialize'}
            </span>
          </button>
        </div>

        <div className="w-full max-w-xl text-center bg-slate-900/40 border border-slate-900 p-4 rounded-xl min-h-16 flex items-center justify-center shadow-inner">
        <p className={`text-xs tracking-wide leading-relaxed font-sans ${ systemAction === "LISTENING" ? 'text-cyan-300 italic' :  systemAction === "VAULT_LOCK" ? 'text-rose-300 font-semibold' : 'text-slate-300' }`}>
          {jarvisThought}
        </p>
        {terminalLogs.map((log, index) => (
          <p key={index} className={`text-xs tracking-wide leading-relaxed font-sans ${ log.includes('[JARVIS]') ? 'text-cyan-300' : log.includes('[COMMAND]') ? 'text-amber-400' : 'text-slate-300' }`}>
            {log}
          </p>
        ))}
        </div>
      </section>

      {/* TERMINAL LOGS PANEL */} 
      <footer className="bg-slate-900/40 border-t border-slate-800 p-4 rounded-xl shadow-inner">
        <div className="max-h-48 overflow-y-auto scrollbar-thin scrollbar-thumb-slate-700 scrollbar-track-slate-900">
          {terminalLogs.map((log, index) => (
            <p key={index} className={`text-xs tracking-wide leading-relaxed font-sans ${ log.includes('[JARVIS]') ? 'text-cyan-300' : log.includes('[COMMAND]') ? 'text-amber-400' : 'text-slate-300' }`}>   
            {log}
            </p>
          ))}
        </div>  
      </footer>
    </main>
  );
} 

