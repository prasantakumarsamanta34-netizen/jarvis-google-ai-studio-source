import React, { useEffect, useRef, useState } from 'react';
import { Scan, ShieldAlert, ShieldCheck, Camera, Loader2, Lock, Unlock } from 'lucide-react';

// Declare faceapi as it is loaded via script tag
declare const faceapi: any;

interface FaceLoginProps {
  onLogin: () => void;
}

const MODELS_URI = 'https://justadudewhohacks.github.io/face-api.js/models';

export default function FaceLogin({ onLogin }: FaceLoginProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const matchCounterRef = useRef(0);
  const scanProgressRef = useRef(0);
  const isRegisteredRef = useRef(false);
  const storedDescriptorRef = useRef<Float32Array | null>(null);
  const intervalRef = useRef<number | null>(null);
  
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState('INITIALIZING BIOMETRICS...');
  const [error, setError] = useState<string | null>(null);
  const [visualScanProgress, setVisualScanProgress] = useState(0);
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [isRegisteredState, setIsRegisteredState] = useState(false); // For UI rendering only

  useEffect(() => {
    const existingDescriptor = localStorage.getItem('jarvis_face_descriptor');
    if (existingDescriptor) {
      isRegisteredRef.current = true;
      setIsRegisteredState(true);
      storedDescriptorRef.current = new Float32Array(JSON.parse(existingDescriptor));
    }
    
    const loadModels = async () => {
      try {
        setStatus('LOADING NEURAL NETWORKS...');
        // Load the Tiny Face Detector and Recognition models
        await Promise.all([
          faceapi.nets.tinyFaceDetector.loadFromUri(MODELS_URI),
          faceapi.nets.faceLandmark68Net.loadFromUri(MODELS_URI),
          faceapi.nets.faceRecognitionNet.loadFromUri(MODELS_URI),
        ]);
        startVideo();
      } catch (e) {
        console.error(e);
        setError('NEURAL NETWORKS OFFLINE. MANUAL OVERRIDE REQUIRED.');
        setLoading(false);
      }
    };
    
    loadModels();

    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, []);

  const startVideo = () => {
    setStatus('ACCESSING CAMERA FEED...');
    navigator.mediaDevices.getUserMedia({ video: {} })
      .then((stream) => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      })
      .catch((err) => {
        setError('CAMERA ACCESS DENIED');
        setLoading(false);
      });
  };

  const handleVideoPlay = () => {
    setLoading(false);
    setStatus(isRegisteredRef.current ? 'SCANNING IDENTITY...' : 'ALIGN FACE FOR REGISTRATION');
    
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;

    const displaySize = { width: video.width, height: video.height };
    faceapi.matchDimensions(canvas, displaySize);

    intervalRef.current = window.setInterval(async () => {
      if (video.paused || video.ended || isUnlocked) return;

      // Detect face with landmarks and descriptor
      // OPTIMIZATION: Reduced inputSize to 224 for faster processing
      const detection = await faceapi.detectSingleFace(video, new faceapi.TinyFaceDetectorOptions({ inputSize: 224, scoreThreshold: 0.5 }))
        .withFaceLandmarks()
        .withFaceDescriptor();

      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        
        if (detection) {
            const resizedDetection = faceapi.resizeResults(detection, displaySize);
            const box = resizedDetection.detection.box;
            
            // Draw Sci-Fi Box
            ctx.strokeStyle = isUnlocked ? '#22d3ee' : (isRegisteredRef.current ? '#ffffff' : '#06b6d4');
            ctx.lineWidth = 2;
            const lineLen = 30;

            // Corners
            ctx.beginPath(); 
            ctx.moveTo(box.x, box.y + lineLen); ctx.lineTo(box.x, box.y); ctx.lineTo(box.x + lineLen, box.y); 
            ctx.moveTo(box.x + box.width - lineLen, box.y); ctx.lineTo(box.x + box.width, box.y); ctx.lineTo(box.x + box.width, box.y + lineLen); 
            ctx.moveTo(box.x, box.y + box.height - lineLen); ctx.lineTo(box.x, box.y + box.height); ctx.lineTo(box.x + lineLen, box.y + box.height); 
            ctx.moveTo(box.x + box.width - lineLen, box.y + box.height); ctx.lineTo(box.x + box.width, box.y + box.height); ctx.lineTo(box.x + box.width, box.y + box.height - lineLen); 
            ctx.stroke();

            // Logic Processing
            if (!isRegisteredRef.current) {
               // --- REGISTRATION MODE ---
               // Only register if face is clearly visible and stable (score > 0.8)
               if (detection.detection.score > 0.8) {
                   scanProgressRef.current += 10; // FASTER REGISTRATION (was 4)
                   setVisualScanProgress(Math.min(scanProgressRef.current, 100));
                   setStatus(`ACQUIRING BIOMETRICS... ${Math.min(scanProgressRef.current, 100)}%`);

                   if (scanProgressRef.current >= 100) {
                       // Complete Registration
                       localStorage.setItem('jarvis_face_descriptor', JSON.stringify(Array.from(detection.descriptor)));
                       isRegisteredRef.current = true;
                       storedDescriptorRef.current = detection.descriptor;
                       setIsRegisteredState(true);
                       
                       setStatus('IDENTITY CONFIRMED. PROFILE CREATED.');
                       scanProgressRef.current = 0;
                       setVisualScanProgress(0);
                       
                       // Auto login after registration
                       handleSuccess();
                   }
               } else {
                   setStatus('HOLD STILL - IMPROVING FOCUS...');
               }
            } else {
               // --- LOGIN MODE ---
               if (storedDescriptorRef.current) {
                   const distance = faceapi.euclideanDistance(detection.descriptor, storedDescriptorRef.current);
                   
                   // Draw Distance for Debug/Cool factor
                   ctx.fillStyle = '#22d3ee';
                   ctx.font = '12px Share Tech Mono';
                   ctx.fillText(`MATCH_DELTA: ${distance.toFixed(4)}`, box.x, box.y - 10);

                   // Threshold: 0.5 is strict, 0.6 is standard. 
                   if (distance < 0.5) {
                       matchCounterRef.current += 1;
                       const progress = (matchCounterRef.current / 3) * 100; // FASTER UNLOCK: Need 3 consecutive frames (was 10)
                       setVisualScanProgress(progress);
                       
                       if (matchCounterRef.current >= 3) {
                           handleSuccess();
                       } else {
                           setStatus('VERIFYING...');
                       }
                   } else {
                       matchCounterRef.current = Math.max(0, matchCounterRef.current - 1); // Decay if match fails
                       setVisualScanProgress(0);
                       setStatus('SUBJECT UNRECOGNIZED');
                   }
               }
            }
        } else {
            setStatus('NO FACE DETECTED');
            matchCounterRef.current = 0;
            setVisualScanProgress(0);
        }
      }
    }, 50); // FASTER POLLING (was 100ms)
  };

  const handleSuccess = () => {
      setIsUnlocked(true);
      setStatus('ACCESS GRANTED. WELCOME SIR.');
      if (intervalRef.current) clearInterval(intervalRef.current);
      setTimeout(() => {
          onLogin();
      }, 500); // FASTER TRANSITION (was 1500ms)
  };

  const manualOverride = () => {
    setIsUnlocked(true);
    setStatus('MANUAL OVERRIDE ACCEPTED.');
    setTimeout(() => {
        onLogin();
    }, 1000);
  };

  return (
    <div className="absolute inset-0 z-50 bg-black flex flex-col items-center justify-center font-[Rajdhani] text-cyan-500 overflow-hidden">
       
       <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,#062d42_0%,#000000_90%)] opacity-80"></div>
       
       {/* Animated Scan Line Background */}
       <div className="absolute inset-0 opacity-20 pointer-events-none" 
            style={{background: 'linear-gradient(rgba(18, 16, 16, 0) 50%, rgba(0, 0, 0, 0.25) 50%), linear-gradient(90deg, rgba(255, 0, 0, 0.06), rgba(0, 255, 0, 0.02), rgba(0, 0, 255, 0.06))', backgroundSize: '100% 2px, 3px 100%'}}>
       </div>

       <div className="relative z-10 flex flex-col items-center gap-6 w-full max-w-4xl px-4">
          <div className="flex flex-col items-center mb-4">
            <h1 className="text-4xl md:text-6xl font-bold tracking-[0.2em] text-white drop-shadow-[0_0_15px_rgba(6,182,212,0.8)]">
                BIOMETRIC LOGIN
            </h1>
            <div className="h-1 w-32 bg-cyan-500 mt-4 shadow-[0_0_10px_#06b6d4]"></div>
          </div>

          <div className="relative w-full max-w-[640px] aspect-[4/3] border-2 border-cyan-900 bg-black/50 rounded-lg overflow-hidden shadow-[0_0_30px_rgba(6,182,212,0.2)]">
             {/* Loading State */}
             {loading && (
               <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/80 z-20 gap-4">
                 <Loader2 className="w-16 h-16 animate-spin text-cyan-500" />
                 <span className="animate-pulse tracking-widest">{status}</span>
               </div>
             )}
             
             {/* Error State */}
             {error ? (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-black/90 z-20">
                   <ShieldAlert className="w-20 h-20 text-red-500" />
                   <span className="text-red-500 tracking-widest text-xl text-center px-4">{error}</span>
                   <button 
                     onClick={manualOverride}
                     className="px-8 py-3 border border-red-500 text-red-500 hover:bg-red-500/20 transition-all uppercase tracking-widest text-sm mt-4"
                   >
                     Initiate Override
                   </button>
                </div>
             ) : (
                <>
                   {/* Video Feed */}
                   <video 
                     ref={videoRef} 
                     autoPlay 
                     muted 
                     onPlay={handleVideoPlay}
                     width={640}
                     height={480}
                     className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-500 ${isUnlocked ? 'opacity-100 contrast-125' : 'opacity-60 grayscale'}`}
                   />
                   <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" />
                   
                   {/* Success Overlay */}
                   {isUnlocked && (
                       <div className="absolute inset-0 flex items-center justify-center bg-cyan-500/20 z-30 animate-pulse">
                           <Unlock className="w-32 h-32 text-cyan-200 drop-shadow-[0_0_20px_rgba(255,255,255,0.8)]" />
                       </div>
                   )}

                   {/* HUD Overlay */}
                   <div className="absolute top-0 left-0 w-full h-full pointer-events-none">
                      {!isUnlocked && <div className="scan-line"></div>}
                      
                      <div className="absolute top-4 left-4 flex items-center gap-2 bg-black/40 px-3 py-1 rounded border border-cyan-500/30">
                         <div className={`w-2 h-2 rounded-full ${visualScanProgress > 0 ? 'bg-red-500 animate-pulse' : 'bg-slate-500'}`}></div>
                         <span className="text-xs tracking-widest text-cyan-100">LIVE FEED</span>
                      </div>
                      
                      <div className="absolute bottom-4 right-4 text-xs font-mono text-cyan-500/50">
                        SYS_SECURE // V.4.2
                      </div>
                      
                      {/* Decorative Target Reticle */}
                      {!isUnlocked && (
                        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-48 h-48 border border-cyan-500/10 rounded-full flex items-center justify-center">
                             <div className="absolute top-0 w-[1px] h-4 bg-cyan-500/50"></div>
                             <div className="absolute bottom-0 w-[1px] h-4 bg-cyan-500/50"></div>
                             <div className="absolute left-0 h-[1px] w-4 bg-cyan-500/50"></div>
                             <div className="absolute right-0 h-[1px] w-4 bg-cyan-500/50"></div>
                        </div>
                      )}
                   </div>
                </>
             )}
          </div>

          {/* Status Bar */}
          <div className="w-full max-w-[640px] flex items-center justify-between px-6 py-4 bg-cyan-950/20 border border-cyan-900/50 rounded backdrop-blur-md">
             <div className="flex items-center gap-4">
                {isUnlocked ? 
                    <Unlock className="text-emerald-400 w-6 h-6" /> : 
                    (isRegisteredState ? <Lock className="text-cyan-400 w-6 h-6" /> : <Scan className="text-amber-400 w-6 h-6" />)
                }
                <div className="flex flex-col">
                    <span className="font-mono text-lg tracking-widest text-cyan-100 leading-none">{isUnlocked ? 'GRANTED' : (isRegisteredState ? 'LOCKED' : 'REGISTERING')}</span>
                    <span className="text-[10px] text-cyan-500 tracking-[0.2em] mt-1">{status}</span>
                </div>
             </div>
             
             {/* Progress Bar */}
             {(visualScanProgress > 0 || isUnlocked) && (
                <div className="flex flex-col items-end gap-1 w-32 md:w-48">
                   <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                      <div 
                        className={`h-full transition-all duration-300 ${isUnlocked ? 'bg-emerald-500' : 'bg-cyan-500'}`}
                        style={{ width: `${isUnlocked ? 100 : visualScanProgress}%` }}
                      ></div>
                   </div>
                   <span className="font-mono text-[10px] text-cyan-400">{Math.round(isUnlocked ? 100 : visualScanProgress)}% MATCH</span>
                </div>
             )}
          </div>
          
          <button 
            onClick={manualOverride}
            className="mt-2 text-[10px] text-cyan-900 hover:text-cyan-500 transition-colors tracking-[0.3em] uppercase"
          >
             [ System Bypass ]
          </button>
       </div>
    </div>
  );
}