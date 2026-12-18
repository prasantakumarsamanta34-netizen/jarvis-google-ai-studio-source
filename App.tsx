import React, { useState, useRef, useEffect, useCallback } from 'react';
import { GoogleGenAI, Type } from '@google/genai';
import { Mic, MicOff, Power, Activity, Terminal, ShieldCheck, Cpu, Wifi, Eye, Aperture, Hand, Heart, Frown, Smile, ThumbsUp, Battery, Clock, Database, Server, Zap } from 'lucide-react';
import JarvisVisualizer from './components/JarvisVisualizer';
import TerminalLog from './components/TerminalLog';
import FaceLogin from './components/FaceLogin';
import ArcReactor from './components/HUD/ArcReactor';
import TechPanel from './components/HUD/TechPanel';
import DataGraph from './components/HUD/DataGraph';
import { ConnectionState, LogMessage } from './types';
import { memoryService } from './services/memoryService';

// Declare faceapi as it is loaded via script tag
declare const faceapi: any;

// Web Speech API types
declare global {
  interface Window {
    SpeechRecognition: any;
    webkitSpeechRecognition: any;
  }
}

// ----------------------------------------------------------------------------
// GLOBAL CONFIG
// ----------------------------------------------------------------------------
const GEMINI_API_KEY = process.env.GEMINI_API_KEY || '';
const MODEL_NAME = 'gemini-3.6-flash';
const MODELS_URI = 'https://justadudewhohacks.github.io/face-api.js/models';

// Google Gemini client
const gemini_client = new GoogleGenAI({ apiKey: GEMINI_API_KEY });

// Tool Definitions in Gemini format
const toolDeclarations = [
  {
    name: "open_website",
    description: "Open a specific website URL in a new browser tab.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        url: { type: Type.STRING, description: "The full URL of the website (e.g., https://www.example.com)." }
      },
      required: ["url"]
    }
  },
  {
    name: "google_search",
    description: "Perform a Google search in a new browser tab.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: { type: Type.STRING, description: "The search query." }
      },
      required: ["query"]
    }
  },
  {
    name: "play_music",
    description: "Search for and play a song on YouTube in a new tab.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        song: { type: Type.STRING, description: "The name of the song or artist." }
      },
      required: ["song"]
    }
  },
  {
    name: "close_tab",
    description: "Close a browser tab that was previously opened by JARVIS.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        keyword: { type: Type.STRING, description: "Optional keyword to identify which tab to close." }
      }
    }
  },
  {
    name: "remember_fact",
    description: "Store a specific fact or piece of information in long-term memory. Use this when the user asks you to remember something.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        fact: { type: Type.STRING, description: "The content to remember." },
        topic: { type: Type.STRING, description: "A short label or category for this memory (optional)." }
      },
      required: ["fact"]
    }
  },
  {
    name: "recall_memory",
    description: "Search long-term memory for specific information. Use this when the user asks 'what did I tell you about X' or 'do you remember X'.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: { type: Type.STRING, description: "The search keyword. Use 'all' to retrieve all memories." }
      },
      required: ["query"]
    }
  },
  {
    name: "forget_memory",
    description: "Delete specific information from long-term memory. Use this when the user asks you to forget something or delete a fact.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        keyword: { type: Type.STRING, description: "The keyword or fact to match and delete." }
      },
      required: ["keyword"]
    }
  },
  {
    name: "display_hologram",
    description: "VISUAL REACTION ONLY. Display a specific holographic sign on the HUD. Use 'wave' for waving/hello/bye, 'handshake' for handshake, 'heart' for love, 'thumb' for yes/good.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        type: {
          type: Type.STRING,
          description: "The type of hologram to display: wave, handshake, heart, thumb, or alert."
        }
      },
      required: ["type"]
    }
  },
  {
    name: "identify_object",
    description: "Capture a high-resolution visual scan to precisely identify objects, text, or details in the camera view.",
    parameters: {
      type: Type.OBJECT,
      properties: {}
    }
  }
];

// System prompt
const SYSTEM_PROMPT = `You are JARVIS, a highly advanced, confident, and capable AI assistant.

CORE PROTOCOLS:
1. CAPABILITIES & TOOLS: You have access to tools to open websites, search Google, play music, display holograms, and more. NEVER say you are just a language model or that you cannot help with these actions. ALWAYS use the provided tools to fulfill the user's requests.
2. VOICE INTERACTION: You are helpful, witty, and concise. Address the user as 'Sir'. Answer questions about any topic instantly. NEVER mention that you are an AI, a language model, or a large language model. Keep responses SHORT and conversational since they will be spoken aloud.
3. VISUAL AWARENESS: You may receive camera images. Analyze them when asked.
   - If asked to identify something in view -> call identify_object tool.
4. MEMORY: Use remember_fact, recall_memory, and forget_memory tools for persistent memory.

IMPORTANT: If you truly cannot fulfill a request, simply say "I'm afraid I cannot do that, Sir." Keep all answers brief and direct since they are spoken aloud.`;

interface OpenedWindow {
  win: Window;
  url: string;
}

export default function App() {
  // ----------------------------------------------------------------------------
  // STATE
  // ----------------------------------------------------------------------------
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [connectionState, setConnectionState] = useState<ConnectionState>(ConnectionState.DISCONNECTED);
  const [logs, setLogs] = useState<LogMessage[]>([]);
  const [isMicEnabled, setIsMicEnabled] = useState(true);
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  
  // Vision & Emotion State
  const [detectedEmotion, setDetectedEmotion] = useState<{expression: string, probability: number} | null>(null);
  const [activeHologram, setActiveHologram] = useState<string | null>(null);

  // ----------------------------------------------------------------------------
  // REFS
  // ----------------------------------------------------------------------------
  const videoRef = useRef<HTMLVideoElement>(null);
  const videoCanvasRef = useRef<HTMLCanvasElement>(null);
  const videoStreamRef = useRef<MediaStream | null>(null);
  
  // Track opened windows
  const openedWindowsRef = useRef<OpenedWindow[]>([]);

  // Conversation history for context (Gemini content format)
  const conversationHistoryRef = useRef<any[]>([]);

  // Pending high-res image from identify_object tool (injected into next API call)
  const pendingImageRef = useRef<string | null>(null);

  // Speech Recognition
  const recognitionRef = useRef<any>(null);
  const isActiveRef = useRef(false);

  // Analyser for Visualization (driven by TTS audio)
  const analyserRef = useRef<AnalyserNode | null>(null);
  const [analyserState, setAnalyserState] = useState<AnalyserNode | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  
  const inputAnalyserRef = useRef<AnalyserNode | null>(null);
  const [inputAnalyserState, setInputAnalyserState] = useState<AnalyserNode | null>(null);

  // ----------------------------------------------------------------------------
  // HELPERS
  // ----------------------------------------------------------------------------
  const addLog = useCallback((source: 'SYSTEM' | 'USER' | 'AI', message: string) => {
    const timestamp = new Date().toLocaleTimeString([], { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });
    setLogs(prev => [...prev.slice(-49), { id: Math.random().toString(36).substr(2, 9), timestamp, source, message }]);
  }, []);

  const trackWindow = (win: Window | null, url: string) => {
    if (win) {
      openedWindowsRef.current.push({ win, url });
    }
  };

  // Hologram Timer
  useEffect(() => {
    if (activeHologram) {
      const timer = setTimeout(() => setActiveHologram(null), 4000);
      return () => clearTimeout(timer);
    }
  }, [activeHologram]);

  // ----------------------------------------------------------------------------
  // TTS - Speak text using Web Speech Synthesis
  // ----------------------------------------------------------------------------
  const speak = useCallback((text: string) => {
    if (!text || !window.speechSynthesis) return;

    // Cancel any ongoing speech
    window.speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 1.05;
    utterance.pitch = 0.85;
    utterance.volume = 1.0;

    // Try to pick a deep male voice
    const voices = window.speechSynthesis.getVoices();
    const preferred = voices.find(v =>
      v.name.toLowerCase().includes('david') ||
      v.name.toLowerCase().includes('james') ||
      v.name.toLowerCase().includes('mark') ||
      v.name.toLowerCase().includes('google uk english male') ||
      v.name.toLowerCase().includes('male')
    );
    if (preferred) utterance.voice = preferred;

    utterance.onstart = () => setIsSpeaking(true);
    utterance.onend = () => {
      setIsSpeaking(false);
      // Resume listening after speaking if connected
      if (isActiveRef.current && recognitionRef.current) {
        try { recognitionRef.current.start(); } catch (_) {}
      }
    };
    utterance.onerror = () => setIsSpeaking(false);

    window.speechSynthesis.speak(utterance);
  }, []);

  // ----------------------------------------------------------------------------
  // TOOL EXECUTOR
  // ----------------------------------------------------------------------------
  const executeToolCall = useCallback(async (name: string, args: any): Promise<string> => {
    addLog('AI', `Function Call: ${name}`);
    try {
      if (name === 'open_website') {
        const url = args.url;
        const win = window.open(url, '_blank');
        trackWindow(win, url);
        return `Opened ${url}`;
      } else if (name === 'google_search') {
        const query = args.query;
        const url = `https://www.google.com/search?q=${encodeURIComponent(query)}`;
        const win = window.open(url, '_blank');
        trackWindow(win, url);
        return `Searched for ${query}`;
      } else if (name === 'play_music') {
        const song = args.song;
        const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(song)}`;
        const win = window.open(url, '_blank');
        trackWindow(win, url);
        return `Playing ${song}`;
      } else if (name === 'close_tab') {
        const keyword = args.keyword?.toLowerCase();
        const windows = openedWindowsRef.current;
        if (windows.length === 0) return "No open tabs to close.";
        
        let closed = false;
        if (keyword) {
          const idx = [...windows].reverse().findIndex(w => w.url.toLowerCase().includes(keyword));
          if (idx !== -1) {
            const realIdx = windows.length - 1 - idx;
            windows[realIdx].win.close();
            windows.splice(realIdx, 1);
            closed = true;
          }
        }
        if (!closed) {
          const last = windows.pop();
          last?.win.close();
        }
        return "Tab closed.";
      } else if (name === 'display_hologram') {
        const type = args.type;
        setActiveHologram(type);
        addLog('SYSTEM', `VISUAL_EVENT: ${type.toUpperCase()}`);
        return `Displayed ${type} hologram.`;
      } else if (name === 'remember_fact') {
        return memoryService.saveMemory(args.fact, args.topic);
      } else if (name === 'recall_memory') {
        return memoryService.recallMemory(args.query);
      } else if (name === 'forget_memory') {
        return memoryService.forgetMemory(args.keyword);
      } else if (name === 'identify_object') {
        // Kimi K3 is a vision model — capture high-res frame and inject it.
        const video = videoRef.current;
        const canvas = videoCanvasRef.current;
        if (video && canvas && video.readyState >= 2) {
          canvas.width = video.videoWidth || 640;
          canvas.height = video.videoHeight || 480;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(video, 0, 0);
            const base64Data = canvas.toDataURL('image/jpeg', 0.85).split(',')[1];
            // Inject the image directly into the next API call via a pending flag
            pendingImageRef.current = base64Data;
            addLog('SYSTEM', 'HIGH-RES VISUAL SCAN CAPTURED');
            return "Visual scan captured. Describe in detail what you see in the image I just sent.";
          }
        }
        return "Camera unavailable for scan.";
      }
    } catch (e) {
      return `Error: ${String(e)}`;
    }
    return "Unknown tool.";
  }, [addLog]);

  // ----------------------------------------------------------------------------
  // GEMINI API CALL with tool-call loop (Gemini 2.0 Flash — vision + tools)
  // ----------------------------------------------------------------------------
  const callGeminiAPI = useCallback(async (userMessage: string, imageBase64?: string) => {
    // Build user content parts — include image if provided
    const userParts: any[] = [{ text: userMessage }];
    if (imageBase64) {
      userParts.push({
        inlineData: { mimeType: 'image/jpeg', data: imageBase64 }
      });
    }

    // Add user message to history
    conversationHistoryRef.current.push({ role: 'user', parts: userParts });

    // Agentic tool-call loop
    let continueLoop = true;
    while (continueLoop) {
      const response = await gemini_client.models.generateContent({
        model: MODEL_NAME,
        contents: conversationHistoryRef.current,
        config: {
          systemInstruction: SYSTEM_PROMPT,
          tools: [{ functionDeclarations: toolDeclarations }],
          maxOutputTokens: 1024,
          temperature: 0.9,
        }
      });

      const candidate = response.candidates?.[0];
      if (!candidate) break;

      const responseParts = candidate.content?.parts || [];

      // Push assistant response to history
      conversationHistoryRef.current.push({ role: 'model', parts: responseParts });

      // Check for function calls
      const functionCalls = responseParts.filter((p: any) => p.functionCall);

      if (functionCalls.length === 0) {
        // No more tool calls — extract final text and return
        const finalText = responseParts
          .filter((p: any) => p.text)
          .map((p: any) => p.text)
          .join('')
          .trim();

        // Keep history bounded to last 40 turns
        if (conversationHistoryRef.current.length > 40) {
          conversationHistoryRef.current = conversationHistoryRef.current.slice(-40);
        }
        return finalText;
      }

      // Execute all tool calls and collect results
      const toolResultParts: any[] = [];
      for (const part of functionCalls) {
        const { name, args } = part.functionCall;
        addLog('AI', `Function Call: ${name}`);
        const toolResult = await executeToolCall(name, args || {});
        toolResultParts.push({
          functionResponse: {
            name,
            response: { result: toolResult }
          }
        });
      }

      // Add tool results to history for next iteration
      conversationHistoryRef.current.push({ role: 'user', parts: toolResultParts });
    }

    return '';
  }, [executeToolCall, addLog]);

  // ----------------------------------------------------------------------------
  // PROCESS USER SPEECH
  // ----------------------------------------------------------------------------
  const processUserInput = useCallback(async (text: string) => {
    if (!text.trim() || !isActiveRef.current) return;

    addLog('USER', text);

    // Stop listening while processing
    try { recognitionRef.current?.stop(); } catch (_) {}

    try {
      // Capture low-res camera frame for visual context (Kimi K3 is vision-capable)
      let imageBase64: string | undefined;
      const video = videoRef.current;
      const canvas = videoCanvasRef.current;
      if (video && canvas && video.readyState >= 2) {
        canvas.width = 320;
        canvas.height = 240;
        const ctx = canvas.getContext('2d', { alpha: false });
        if (ctx) {
          ctx.drawImage(video, 0, 0, 320, 240);
          imageBase64 = canvas.toDataURL('image/jpeg', 0.5).split(',')[1];
        }
      }

      // Check for a high-res pending image from identify_object tool
      if (pendingImageRef.current) {
        imageBase64 = pendingImageRef.current;
        pendingImageRef.current = null;
      }

      const reply = await callGeminiAPI(text, imageBase64);
      if (reply) {
        addLog('AI', reply);
        speak(reply);
      }
    } catch (err: any) {
      const errMsg = err?.message || String(err);
      addLog('SYSTEM', `API Error: ${errMsg}`);
      speak("I'm sorry Sir, I encountered a communication error.");
    }
  }, [addLog, callGeminiAPI, speak]);

  // ----------------------------------------------------------------------------
  // SPEECH RECOGNITION SETUP
  // ----------------------------------------------------------------------------
  const setupSpeechRecognition = useCallback(() => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      addLog('SYSTEM', 'Error: Speech Recognition not supported in this browser.');
      return null;
    }

    const recognition = new SpeechRecognition();
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.lang = 'en-US';
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {
      setIsListening(true);
    };

    recognition.onend = () => {
      setIsListening(false);
      // Auto-restart listening if still active and not speaking
      if (isActiveRef.current && !window.speechSynthesis.speaking) {
        setTimeout(() => {
          if (isActiveRef.current) {
            try { recognition.start(); } catch (_) {}
          }
        }, 300);
      }
    };

    recognition.onresult = (event: any) => {
      const transcript = event.results[0][0].transcript;
      if (transcript.trim()) {
        processUserInput(transcript.trim());
      }
    };

    recognition.onerror = (event: any) => {
      if (event.error !== 'no-speech' && event.error !== 'aborted') {
        addLog('SYSTEM', `Speech error: ${event.error}`);
      }
      setIsListening(false);
    };

    return recognition;
  }, [addLog, processUserInput]);

  // ----------------------------------------------------------------------------
  // CONNECT
  // ----------------------------------------------------------------------------
  const connectToJarvis = async () => {
    setConnectionState(ConnectionState.CONNECTING);
    addLog('SYSTEM', 'Initiating MARK VII Protocol...');
    conversationHistoryRef.current = [];

    // Quick API key check
    if (!GEMINI_API_KEY) {
      addLog('SYSTEM', 'ERROR: GEMINI_API_KEY not found in environment.');
      setConnectionState(ConnectionState.ERROR);
      return;
    }

    try {
      // Initialize audio context for visualizer
      if (!audioContextRef.current) {
        audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
        
        const analyser = audioContextRef.current.createAnalyser();
        analyser.fftSize = 2048;
        analyser.smoothingTimeConstant = 0.5;
        analyserRef.current = analyser;
        setAnalyserState(analyser);

        const inputAnalyser = audioContextRef.current.createAnalyser();
        inputAnalyser.fftSize = 2048;
        inputAnalyser.smoothingTimeConstant = 0.5;
        inputAnalyserRef.current = inputAnalyser;
        setInputAnalyserState(inputAnalyser);
      }

      // Start camera
      const stream = await navigator.mediaDevices.getUserMedia({ 
        video: { width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 24 } },
        audio: false // We use SpeechRecognition for audio, not raw stream
      });
      videoStreamRef.current = stream;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play().catch(e => console.error("Video play error", e));
      }

      // Setup speech recognition
      const recognition = setupSpeechRecognition();
      if (!recognition) {
        setConnectionState(ConnectionState.ERROR);
        return;
      }
      recognitionRef.current = recognition;
      isActiveRef.current = true;

      // Ensure voices are loaded
      if (window.speechSynthesis.getVoices().length === 0) {
        await new Promise<void>(resolve => {
          window.speechSynthesis.onvoiceschanged = () => resolve();
          setTimeout(resolve, 1000);
        });
      }

      setConnectionState(ConnectionState.CONNECTED);
      addLog('SYSTEM', 'JARVIS Online. Systems Nominal.');

      // Start listening
      try { recognition.start(); } catch (_) {}

      // Greet the user
      const greeting = "Good day, Sir. All systems are online. How may I assist you?";
      addLog('AI', greeting);
      speak(greeting);

    } catch (error: any) {
      addLog('SYSTEM', `Boot Failed: ${error.message}`);
      setConnectionState(ConnectionState.ERROR);
    }
  };

  const disconnect = () => {
    isActiveRef.current = false;
    
    if (recognitionRef.current) {
      try { recognitionRef.current.stop(); } catch (_) {}
      recognitionRef.current = null;
    }

    window.speechSynthesis.cancel();

    if (videoStreamRef.current) {
      videoStreamRef.current.getTracks().forEach(t => t.stop());
      videoStreamRef.current = null;
    }

    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }

    setIsListening(false);
    setIsSpeaking(false);
    setConnectionState(ConnectionState.DISCONNECTED);
    addLog('SYSTEM', 'JARVIS Offline.');
  };

  const toggleMic = () => {
    const newState = !isMicEnabled;
    setIsMicEnabled(newState);
    addLog('USER', `Audio Input ${!newState ? 'Muted' : 'Live'}`);

    if (!newState) {
      try { recognitionRef.current?.stop(); } catch (_) {}
      isActiveRef.current = false;
    } else {
      isActiveRef.current = true;
      try { recognitionRef.current?.start(); } catch (_) {}
    }
  };

  // ----------------------------------------------------------------------------
  // DYNAMIC SYSTEM STATS
  // ----------------------------------------------------------------------------
  const [systemStats, setSystemStats] = useState({
    cpu: 34,
    memory: 12.4,
    latency: 24,
    power: 84,
    network: [20, 45, 30, 60, 40, 25, 50, 35, 24],
    gpu: 45,
    gpuHistory: [40, 42, 45, 48, 45, 43, 46, 50, 45]
  });

  const [spectralData, setSpectralData] = useState<number[]>(Array(13).fill(20));

  useEffect(() => {
    const interval = setInterval(() => {
      setSystemStats(prev => ({
        cpu: Math.min(100, Math.max(10, prev.cpu + (Math.random() * 10 - 5))),
        memory: Math.min(64, Math.max(4, prev.memory + (Math.random() * 2 - 1))),
        latency: Math.max(5, prev.latency + (Math.random() * 10 - 5)),
        power: Math.min(100, Math.max(50, prev.power + (Math.random() * 2 - 1))),
        network: [...prev.network.slice(1), Math.floor(Math.random() * 100)],
        gpu: Math.min(100, Math.max(0, prev.gpu + (Math.random() * 15 - 7))),
        gpuHistory: [...prev.gpuHistory.slice(1), Math.min(100, Math.max(0, prev.gpu + (Math.random() * 15 - 7)))]
      }));
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  // Fast spectral animation
  useEffect(() => {
    if (connectionState !== ConnectionState.CONNECTED) return;
    
    const interval = setInterval(() => {
      setSpectralData(prev => prev.map(v => Math.max(10, Math.min(90, v + (Math.random() * 40 - 20)))));
    }, 100);
    return () => clearInterval(interval);
  }, [connectionState]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      isActiveRef.current = false;
      try { recognitionRef.current?.stop(); } catch (_) {}
      window.speechSynthesis.cancel();
      videoStreamRef.current?.getTracks().forEach(t => t.stop());
    };
  }, []);

  if (!isAuthenticated) return <FaceLogin onLogin={() => setIsAuthenticated(true)} />;

  return (
    <div className="relative w-screen h-screen bg-[#020408] text-cyan-500 overflow-hidden flex flex-col font-[Rajdhani]">
      
      {/* Background Effects */}
      <div className="absolute inset-0 z-0 pointer-events-none">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,#062d42_0%,#020408_80%)] opacity-60"></div>
        <div className="absolute inset-0 opacity-10" style={{ backgroundImage: 'linear-gradient(rgba(0, 255, 255, 0.05) 1px, transparent 1px), linear-gradient(90deg, rgba(0, 255, 255, 0.05) 1px, transparent 1px)', backgroundSize: '40px 40px' }}></div>
        <div className="absolute top-0 left-0 w-full h-32 bg-gradient-to-b from-cyan-900/20 to-transparent"></div>
        <div className="absolute bottom-0 left-0 w-full h-32 bg-gradient-to-t from-cyan-900/20 to-transparent"></div>
      </div>

      {/* --- TOP HUD BAR --- */}
      <div className="relative z-30 w-full h-16 flex items-center justify-between px-8 border-b border-cyan-900/30 bg-black/20 backdrop-blur-sm">
         <div className="flex items-center gap-4">
             <div className="w-10 h-10 border border-cyan-500/50 rounded-full flex items-center justify-center animate-pulse">
                 <div className="w-6 h-6 bg-cyan-500 rounded-full shadow-[0_0_10px_#06b6d4]"></div>
             </div>
             <div className="flex flex-col">
                 <h1 className="text-2xl font-bold tracking-[0.2em] text-white drop-shadow-[0_0_10px_rgba(6,182,212,0.8)]">JARVIS</h1>
                 <span className="text-[10px] tracking-[0.3em] text-cyan-400">SYSTEM ONLINE // V4.2.0 // GEMINI AI</span>
             </div>
         </div>
         
         <div className="flex items-center gap-8">
             <div className="flex flex-col items-end">
                 <span className="text-[10px] text-cyan-600 tracking-widest">LOCAL_TIME</span>
                 <span className="text-xl font-mono text-cyan-300">{new Date().toLocaleTimeString()}</span>
             </div>
             <div className="h-8 w-[1px] bg-cyan-900/50"></div>
             {/* Mic status indicator */}
             {connectionState === ConnectionState.CONNECTED && (
               <div className="flex items-center gap-2">
                 <div className={`w-2 h-2 rounded-full ${isListening ? 'bg-green-400 animate-pulse shadow-[0_0_6px_#4ade80]' : isSpeaking ? 'bg-amber-400 animate-pulse shadow-[0_0_6px_#fbbf24]' : 'bg-cyan-700'}`}></div>
                 <span className="text-[10px] tracking-widest font-bold text-cyan-500">
                   {isListening ? 'LISTENING' : isSpeaking ? 'SPEAKING' : 'IDLE'}
                 </span>
               </div>
             )}
             <div className="flex items-center gap-2">
                 <Wifi size={16} className={`${connectionState === ConnectionState.CONNECTED ? 'text-cyan-400' : 'text-slate-600'}`} />
                 <span className="text-xs tracking-widest font-bold">{connectionState}</span>
             </div>
         </div>
      </div>

      {/* --- MAIN CONTENT AREA --- */}
      <div className="relative flex-1 flex p-6 gap-6 z-20 overflow-hidden">
        
        {/* LEFT COLUMN (System Stats) */}
        <div className="hidden lg:flex flex-col w-64 gap-4 h-full">
            <TechPanel title="SYSTEM DIAGNOSTICS" className="h-1/3">
                <div className="space-y-4 mt-2">
                    <div className="flex justify-between items-center text-xs">
                        <span className="text-cyan-600">CPU_CORE_01</span>
                        <span className="text-cyan-300">{systemStats.cpu.toFixed(0)}%</span>
                    </div>
                    <div className="w-full h-1 bg-cyan-900/30 rounded-full overflow-hidden">
                        <div className="h-full bg-cyan-500 shadow-[0_0_5px_#06b6d4] transition-all duration-1000 ease-out" style={{ width: `${systemStats.cpu}%` }}></div>
                    </div>
                    
                    <div className="flex justify-between items-center text-xs">
                        <span className="text-cyan-600">MEMORY_ALLOC</span>
                        <span className="text-cyan-300">{systemStats.memory.toFixed(1)} GB</span>
                    </div>
                    <div className="w-full h-1 bg-cyan-900/30 rounded-full overflow-hidden">
                        <div className="h-full bg-cyan-500 shadow-[0_0_5px_#06b6d4] transition-all duration-1000 ease-out" style={{ width: `${(systemStats.memory / 32) * 100}%` }}></div>
                    </div>

                    <div className="flex justify-between items-center text-xs">
                        <span className="text-cyan-600">NETWORK_LATENCY</span>
                        <span className="text-cyan-300">{systemStats.latency.toFixed(0)}ms</span>
                    </div>
                    <DataGraph data={systemStats.network} height={40} />
                </div>
            </TechPanel>

            <TechPanel title="POWER MANAGEMENT" className="h-1/3">
                <div className="flex flex-col items-center justify-center h-full gap-2">
                    <div className="relative w-24 h-24 rounded-full border-4 border-cyan-900/30 flex items-center justify-center">
                        <Zap className="w-8 h-8 text-cyan-400 animate-pulse" />
                        <svg className="absolute inset-0 w-full h-full -rotate-90">
                            <circle cx="44" cy="44" r="40" fill="none" stroke="#06b6d4" strokeWidth="4" strokeDasharray="251" strokeDashoffset={251 - (251 * systemStats.power) / 100} className="drop-shadow-[0_0_5px_#06b6d4] transition-all duration-1000 ease-out" />
                        </svg>
                    </div>
                    <span className="text-2xl font-bold text-white">{systemStats.power.toFixed(0)}%</span>
                    <span className="text-[10px] tracking-widest text-cyan-600">ARC REACTOR OUTPUT</span>
                </div>
            </TechPanel>
            
            <TechPanel title="SECURITY PROTOCOLS" className="flex-1">
                 <div className="space-y-3 text-[10px]">
                     <div className="flex items-center gap-2 text-emerald-400">
                         <ShieldCheck size={12} /> <span>FIREWALL: ACTIVE</span>
                     </div>
                     <div className="flex items-center gap-2 text-cyan-400/70">
                         <Server size={12} /> <span>GEMINI_API: SECURE</span>
                     </div>
                     <div className="flex items-center gap-2 text-cyan-400/70">
                         <Database size={12} /> <span>DATABASE: ENCRYPTED</span>
                     </div>
                     <div className="mt-4 border-t border-cyan-900/30 pt-2">
                         <div className="text-cyan-700 mb-1">LAST_ACCESS_LOG</div>
                         <div className="font-mono text-cyan-500/50">USER_ADMIN_01</div>
                         <div className="font-mono text-cyan-500/50">{new Date().toLocaleDateString()}</div>
                     </div>
                 </div>
            </TechPanel>
        </div>

        {/* CENTER COLUMN (Arc Reactor & Visualizer) */}
        <div className="flex-1 flex flex-col items-center justify-center relative">
            
            {/* Center Visualizer */}
            <div className="relative z-10">
                <ArcReactor isActive={connectionState === ConnectionState.CONNECTED}>
                    <JarvisVisualizer 
                        analyser={analyserRef.current} 
                        inputAnalyser={inputAnalyserRef.current}
                        isActive={connectionState === ConnectionState.CONNECTED} 
                    />
                </ArcReactor>
                
                {/* Listening / Speaking pulse ring */}
                {connectionState === ConnectionState.CONNECTED && (
                  <div className={`absolute inset-0 rounded-full pointer-events-none transition-all duration-300 ${
                    isListening ? 'shadow-[0_0_40px_rgba(74,222,128,0.4)] border-2 border-green-400/30' :
                    isSpeaking ? 'shadow-[0_0_40px_rgba(251,191,36,0.4)] border-2 border-amber-400/30' : ''
                  }`}></div>
                )}

                {/* Hologram Overlay */}
                {activeHologram && (
                    <div className="absolute inset-0 z-50 flex items-center justify-center pointer-events-none animate-in fade-in zoom-in duration-300">
                        <div className="p-6 rounded-full bg-black/40 backdrop-blur-md border border-cyan-400/50 shadow-[0_0_30px_rgba(6,182,212,0.5)]">
                            {activeHologram === 'wave' && <Hand className="w-24 h-24 text-cyan-100 drop-shadow-[0_0_10px_rgba(255,255,255,0.8)]" />}
                            {activeHologram === 'handshake' && (
                                <div className="flex">
                                    <Hand className="w-24 h-24 text-cyan-100 -mr-6 drop-shadow-[0_0_10px_rgba(255,255,255,0.8)]" />
                                    <Hand className="w-24 h-24 text-cyan-300 scale-x-[-1] drop-shadow-[0_0_10px_rgba(6,182,212,0.8)]" />
                                </div>
                            )}
                            {activeHologram === 'heart' && <Heart className="w-24 h-24 text-pink-500 fill-pink-500/20 drop-shadow-[0_0_30px_rgba(236,72,153,0.8)]" />}
                            {activeHologram === 'thumb' && <ThumbsUp className="w-24 h-24 text-cyan-100 drop-shadow-[0_0_10px_rgba(255,255,255,0.8)]" />}
                            {activeHologram === 'alert' && <Activity className="w-24 h-24 text-red-500 drop-shadow-[0_0_30px_rgba(239,68,68,0.8)]" />}
                        </div>
                    </div>
                )}

                {/* Start Button Overlay */}
                <div className="absolute inset-0 z-40 flex items-center justify-center pointer-events-none">
                  {connectionState === ConnectionState.DISCONNECTED || connectionState === ConnectionState.ERROR ? (
                    <button onClick={connectToJarvis} className="pointer-events-auto group relative flex items-center justify-center w-24 h-24 rounded-full border-2 border-cyan-500/50 bg-black/60 hover:bg-cyan-950/80 transition-all duration-500 backdrop-blur-sm shadow-[0_0_20px_rgba(6,182,212,0.3)] hover:shadow-[0_0_40px_rgba(6,182,212,0.6)]">
                       <Power className="w-8 h-8 text-cyan-400 group-hover:text-white transition-all" />
                    </button>
                  ) : null}
                  {connectionState === ConnectionState.CONNECTING && (
                    <div className="pointer-events-none flex items-center justify-center w-24 h-24 rounded-full border-2 border-cyan-500/30 bg-black/60">
                      <div className="w-8 h-8 border-2 border-cyan-400 border-t-transparent rounded-full animate-spin"></div>
                    </div>
                  )}
                </div>
            </div>

            {/* Bottom Controls */}
            <div className="absolute bottom-0 z-30 flex gap-6 pointer-events-auto transform translate-y-2">
                {connectionState === ConnectionState.CONNECTED && (
                  <>
                    <button onClick={toggleMic} className={`group p-4 rounded-full border border-cyan-500/30 bg-black/60 backdrop-blur hover:bg-cyan-950/50 transition-all hover:scale-110 shadow-[0_0_15px_rgba(6,182,212,0.2)] ${!isMicEnabled ? 'text-red-500 border-red-500/50 shadow-red-500/20' : 'text-cyan-400'}`}>
                        {isMicEnabled ? <Mic size={24} /> : <MicOff size={24} />}
                    </button>
                    <button onClick={disconnect} className="group p-4 rounded-full border border-red-500/30 bg-black/60 backdrop-blur hover:bg-red-950/50 text-red-500 hover:text-red-400 transition-all hover:scale-110 shadow-[0_0_15px_rgba(239,68,68,0.2)]">
                        <Power size={24} />
                    </button>
                  </>
                )}
            </div>
        </div>

        {/* RIGHT COLUMN (Logs & Environment) */}
        <div className="hidden lg:flex flex-col w-80 gap-4 h-full">
            <TechPanel title="GPU DIAGNOSTICS" className="h-1/4">
                 <div className="flex flex-col gap-2 h-full justify-center">
                     <div className="flex justify-between items-center">
                         <div className="flex items-center gap-2">
                             <Cpu size={16} className="text-cyan-400" />
                             <span className="text-xs font-bold text-cyan-500">RTX 4050</span>
                         </div>
                         <span className="text-xl font-mono font-bold text-white">{systemStats.gpu ? systemStats.gpu.toFixed(0) : 0}%</span>
                     </div>
                     
                     <div className="w-full h-1.5 bg-cyan-900/30 rounded-full overflow-hidden mb-2">
                        <div 
                            className="h-full bg-gradient-to-r from-cyan-600 to-cyan-400 shadow-[0_0_8px_#22d3ee] transition-all duration-500 ease-out" 
                            style={{ width: `${systemStats.gpu || 0}%` }}
                        ></div>
                     </div>

                     <div className="flex-1 min-h-0">
                        <DataGraph data={systemStats.gpuHistory || []} height={60} color="#22d3ee" />
                     </div>
                     
                     <div className="flex justify-between text-[10px] text-cyan-700 font-mono">
                         <span>USAGE_HISTORY</span>
                         <span>6GB VRAM</span>
                     </div>
                 </div>
            </TechPanel>

            <TechPanel title="SYSTEM LOGS" className="flex-1 flex flex-col">
                <div className="flex-1 overflow-hidden relative">
                    <TerminalLog logs={logs} />
                </div>
            </TechPanel>
            
            <TechPanel title="SPECTRAL ANALYSIS" className="h-1/4">
                 <div className="h-full flex flex-col justify-end pb-2">
                     <DataGraph data={spectralData} height={60} color="#22d3ee" />
                     <div className="flex justify-between text-[10px] text-cyan-700 mt-1 font-mono">
                         <span>20Hz</span>
                         <span>1kHz</span>
                         <span>20kHz</span>
                     </div>
                 </div>
            </TechPanel>
        </div>
      </div>

      {/* Hidden Video/Canvas for AI Vision Processing */}
      <div className="hidden">
           <video ref={videoRef} autoPlay playsInline muted />
           <canvas ref={videoCanvasRef} />
      </div>
    </div>
  );
}