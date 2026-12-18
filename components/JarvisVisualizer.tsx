import React, { useEffect, useRef } from 'react';

interface JarvisVisualizerProps {
  analyser: AnalyserNode | null;
  inputAnalyser: AnalyserNode | null;
  isActive: boolean;
}

const JarvisVisualizer: React.FC<JarvisVisualizerProps> = ({ analyser, inputAnalyser, isActive }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animationId: number;
    // Use the larger buffer length if available, or default to 1024
    const bufferLength = analyser ? analyser.frequencyBinCount : (inputAnalyser ? inputAnalyser.frequencyBinCount : 1024);
    const dataArray = new Uint8Array(bufferLength);
    const inputDataArray = new Uint8Array(bufferLength);

    // Arc Reactor Configuration
    const COIL_COUNT = 10;
    
    const draw = () => {
      // 1. Setup Canvas & Dimensions
      if (canvas.width !== canvas.clientWidth || canvas.height !== canvas.clientHeight) {
        canvas.width = canvas.clientWidth;
        canvas.height = canvas.clientHeight;
      }

      const { width, height } = canvas;
      const centerX = width / 2;
      const centerY = height / 2;
      const maxRadius = Math.min(width, height) / 2.5;

      // Clear with a slight fade for trail effect if desired, but clearRect is cleaner for sharp tech look
      ctx.clearRect(0, 0, width, height);
      
      // 2. Audio Data Processing
      let average = 0;
      let inputAverage = 0;

      if (isActive) {
        if (analyser) {
            analyser.getByteFrequencyData(dataArray);
            let sum = 0;
            for (let i = 0; i < bufferLength; i++) sum += dataArray[i];
            average = sum / bufferLength;
        }
        
        if (inputAnalyser) {
            inputAnalyser.getByteFrequencyData(inputDataArray);
            let sum = 0;
            for (let i = 0; i < bufferLength; i++) sum += inputDataArray[i];
            inputAverage = sum / bufferLength;
        }
      } else {
        // Idle "breathing" state
        const time = Date.now() / 2000;
        average = 10 + Math.sin(time) * 5; 
      }

      // Combine intensities (Output dominates, but input adds to it)
      // Normalize average (0-1) for intensity calculations
      // Input is often quieter, so boost it slightly
      const combinedAverage = Math.max(average, inputAverage * 1.5);
      const intensity = Math.min(1, combinedAverage / 40); 
      
      // 3. Render Setup (Additive Blending for Glow)
      ctx.globalCompositeOperation = 'screen'; 

      // --- LAYER 1: The Core (Palladium Center) ---
      const coreGradient = ctx.createRadialGradient(centerX, centerY, 0, centerX, centerY, maxRadius * 0.8);
      coreGradient.addColorStop(0, `rgba(255, 255, 255, ${0.9 + intensity * 0.1})`);
      coreGradient.addColorStop(0.2, `rgba(180, 230, 255, ${0.8 + intensity * 0.2})`);
      coreGradient.addColorStop(0.5, `rgba(0, 180, 255, ${0.4 + intensity * 0.4})`);
      coreGradient.addColorStop(1, 'rgba(0, 0, 0, 0)');

      ctx.fillStyle = coreGradient;
      ctx.beginPath();
      ctx.arc(centerX, centerY, maxRadius * 0.8, 0, Math.PI * 2);
      ctx.fill();

      // Core bright ring
      ctx.strokeStyle = `rgba(200, 255, 255, ${0.8 + intensity * 0.2})`;
      ctx.lineWidth = 4;
      ctx.shadowBlur = 20 + intensity * 30;
      ctx.shadowColor = '#00ffff';
      ctx.beginPath();
      ctx.arc(centerX, centerY, maxRadius * 0.3, 0, Math.PI * 2);
      ctx.stroke();
      
      // Reset Shadow
      ctx.shadowBlur = 0;

      // --- LAYER 2: Audio Waveform Ring ---
      const radius = maxRadius * 0.6;
      ctx.beginPath();
      for (let i = 0; i < bufferLength; i++) {
        const rad = (i / bufferLength) * Math.PI * 2;
        const val = isActive ? (analyser ? dataArray[i] : (inputAnalyser ? inputDataArray[i] : 0)) : 0;
        const r = radius + (val / 255) * 40;
        const x = centerX + Math.cos(rad) * r;
        const y = centerY + Math.sin(rad) * r;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.strokeStyle = `rgba(0, 255, 255, ${0.3 + intensity * 0.5})`;
      ctx.lineWidth = 2;
      ctx.stroke();

      animationId = requestAnimationFrame(draw);
    };

    draw();

    return () => {
      cancelAnimationFrame(animationId);
    };
  }, [analyser, isActive]);

  return <canvas ref={canvasRef} className="w-full h-full absolute inset-0 z-10 pointer-events-none" />;
};

export default JarvisVisualizer;
