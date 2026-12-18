import React from 'react';

interface ArcReactorProps {
  children: React.ReactNode;
  isActive: boolean;
}

export default function ArcReactor({ children, isActive }: ArcReactorProps) {
  return (
    <div className="relative w-[320px] h-[320px] md:w-[450px] md:h-[450px] flex items-center justify-center transition-all duration-500">
      
      {/* --- OUTER STRUCTURE (The "Bulk") --- */}
      
      {/* Base Plate - Dark & Heavy */}
      <div className="absolute inset-0 rounded-full border-[8px] border-cyan-950/80 bg-black/40 shadow-[0_0_50px_rgba(0,0,0,0.8)]"></div>
      
      {/* Mechanical Gear Ring - Slow Rotate */}
      <div className={`absolute inset-[-10px] rounded-full border-[2px] border-cyan-900/30 border-dashed ${isActive ? 'animate-[spin_20s_linear_infinite]' : ''}`}></div>
      
      {/* Outer Retention Ring with Bolts */}
      <div className="absolute inset-2 rounded-full border-[4px] border-cyan-900/60 shadow-[inset_0_0_20px_rgba(6,182,212,0.1)]">
         {[...Array(8)].map((_, i) => (
            <div key={i} className="absolute w-3 h-3 bg-cyan-950 border border-cyan-700 rounded-full" 
                 style={{ 
                     top: '50%', left: '50%', 
                     transform: `rotate(${i * 45}deg) translate(0, -50%) translateY(-160px) md:translateY(-220px)` 
                 }}></div>
         ))}
      </div>

      {/* --- ROTATING ELEMENTS --- */}

      {/* Ring 1: Segmented Outer Ring (Medium Speed) */}
      <div className={`absolute inset-6 rounded-full border-[6px] border-transparent border-t-cyan-500/30 border-b-cyan-500/30 ${isActive ? 'animate-[spin_8s_linear_infinite]' : ''}`}></div>
      
      {/* Ring 2: Counter-Rotating Detail Ring */}
      <div className={`absolute inset-10 rounded-full border-[2px] border-cyan-800/40 ${isActive ? 'animate-[spin_12s_linear_infinite_reverse]' : ''}`}>
         <div className="absolute top-0 left-1/2 -translate-x-1/2 w-1 h-6 bg-cyan-600"></div>
         <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-1 h-6 bg-cyan-600"></div>
         <div className="absolute left-0 top-1/2 -translate-y-1/2 w-6 h-1 bg-cyan-600"></div>
         <div className="absolute right-0 top-1/2 -translate-y-1/2 w-6 h-1 bg-cyan-600"></div>
      </div>

      {/* Ring 3: High Speed Inner Spinner */}
      <div className={`absolute inset-16 rounded-full border-l-[4px] border-r-[4px] border-t-[1px] border-b-[1px] border-cyan-400/20 ${isActive ? 'animate-[spin_2s_linear_infinite]' : ''}`}></div>

      {/* --- CORE ELEMENTS --- */}

      {/* Triangle Core Frame (Mark VI) - Thicker & Glowing */}
      <div className="absolute z-10 pointer-events-none flex items-center justify-center inset-0">
        <svg width="65%" height="65%" viewBox="0 0 100 100" className="drop-shadow-[0_0_20px_rgba(6,182,212,0.6)]">
            {/* Outer Triangle Glow */}
            <path d="M 50 10 L 90 80 L 10 80 Z" fill="none" stroke="#06b6d4" strokeWidth="4" strokeLinejoin="round" className="opacity-30" />
            
            {/* Inner Triangle Detail */}
            <path d="M 50 15 L 85 75 L 15 75 Z" fill="none" stroke="#06b6d4" strokeWidth="2" className="opacity-80" />
            
            {/* Dashed Active Overlay */}
            <path d="M 50 15 L 85 75 L 15 75 Z" fill="none" stroke="#22d3ee" strokeWidth="3" strokeDasharray="5 5" className={isActive ? 'animate-pulse opacity-100' : 'opacity-0'} />
            
            {/* Center Circle */}
            <circle cx="50" cy="50" r="15" fill="none" stroke="#06b6d4" strokeWidth="1" className="opacity-50" />
        </svg>
      </div>

      {/* Energy Plasma Background */}
      <div className={`absolute inset-20 rounded-full bg-[radial-gradient(circle_at_center,#06b6d4_0%,transparent_70%)] blur-md transition-opacity duration-300 ${isActive ? 'opacity-60' : 'opacity-10'}`}></div>

      {/* The Actual Visualizer Content */}
      <div className="absolute inset-0 z-0 flex items-center justify-center scale-75">
        <div className="relative w-full h-full">
            {children}
        </div>
      </div>
      
      {/* Global Glow Overlay */}
      <div className={`absolute inset-[-20px] bg-[radial-gradient(circle_at_center,#06b6d4_0%,transparent_60%)] blur-3xl pointer-events-none transition-opacity duration-500 ${isActive ? 'opacity-30' : 'opacity-5'}`}></div>
    </div>
  );
}
