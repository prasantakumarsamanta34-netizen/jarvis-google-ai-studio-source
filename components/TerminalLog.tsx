import React, { useEffect, useRef } from 'react';
import { LogMessage } from '../types';

interface TerminalLogProps {
  logs: LogMessage[];
}

const TerminalLog: React.FC<TerminalLogProps> = ({ logs }) => {
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [logs]);

  return (
    <div className="h-full w-full overflow-y-auto font-mono text-xs md:text-sm p-4 text-cyan-500/80 bg-slate-950/50 border border-cyan-900/50 rounded backdrop-blur-sm shadow-[0_0_10px_rgba(8,145,178,0.1)]">
      <div className="mb-2 text-cyan-300 font-bold border-b border-cyan-800 pb-1">
        &gt; SYSTEM_LOGS // MONITORING
      </div>
      <div className="flex flex-col gap-1">
        {logs.map((log) => (
          <div key={log.id} className="flex gap-2 break-all opacity-80 hover:opacity-100 transition-opacity">
            <span className="text-slate-500 whitespace-nowrap">[{log.timestamp}]</span>
            <span className={`font-bold ${
              log.source === 'USER' ? 'text-emerald-400' : 
              log.source === 'AI' ? 'text-cyan-300' : 'text-amber-400'
            }`}>
              {log.source}:
            </span>
            <span className="text-slate-300">{log.message}</span>
          </div>
        ))}
        <div ref={bottomRef} />
      </div>
    </div>
  );
};

export default TerminalLog;
