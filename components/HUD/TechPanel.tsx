import React from 'react';

interface TechPanelProps {
  title: string;
  children: React.ReactNode;
  className?: string;
  isActive?: boolean;
}

export default function TechPanel({ title, children, className = '', isActive = true }: TechPanelProps) {
  return (
    <div className={`relative border border-cyan-900/50 bg-black/40 backdrop-blur-sm p-4 overflow-hidden group ${className}`}>
      {/* Corner Accents */}
      <div className="absolute top-0 left-0 w-2 h-2 border-t-2 border-l-2 border-cyan-500"></div>
      <div className="absolute top-0 right-0 w-2 h-2 border-t-2 border-r-2 border-cyan-500"></div>
      <div className="absolute bottom-0 left-0 w-2 h-2 border-b-2 border-l-2 border-cyan-500"></div>
      <div className="absolute bottom-0 right-0 w-2 h-2 border-b-2 border-r-2 border-cyan-500"></div>

      {/* Header */}
      <div className="flex items-center justify-between mb-2 border-b border-cyan-900/30 pb-1">
        <h3 className="text-xs font-bold tracking-[0.2em] text-cyan-400 uppercase drop-shadow-[0_0_5px_rgba(6,182,212,0.8)]">
          {title}
        </h3>
        <div className={`w-2 h-2 rounded-full ${isActive ? 'bg-cyan-500 shadow-[0_0_8px_#06b6d4]' : 'bg-red-900'}`}></div>
      </div>

      {/* Content */}
      <div className="relative z-10 font-mono text-xs text-cyan-300/80">
        {children}
      </div>

      {/* Background Grid Scanline */}
      <div className="absolute inset-0 pointer-events-none opacity-10" 
           style={{ backgroundImage: 'linear-gradient(rgba(6, 182, 212, 0.1) 1px, transparent 1px), linear-gradient(90deg, rgba(6, 182, 212, 0.1) 1px, transparent 1px)', backgroundSize: '20px 20px' }}>
      </div>
      <div className="absolute inset-0 bg-gradient-to-b from-transparent via-cyan-500/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-1000 pointer-events-none animate-scan"></div>
    </div>
  );
}
