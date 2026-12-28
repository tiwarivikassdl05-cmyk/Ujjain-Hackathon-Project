import React from 'react';

export const StatusBar: React.FC = () => {
  return (
    <footer className="bg-gray-950 border-t border-gray-800 py-2 px-4 text-xs text-gray-400">
      <div className="max-w-7xl mx-auto flex items-center justify-between">
        <div className="flex items-center space-x-4 font-mono">
          <span className="flex items-center space-x-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
            <span>MQTT: Active</span>
          </span>
          <span>|</span>
          <span>DB: Connected</span>
          <span>|</span>
          <span>Backend: Online</span>
        </div>
        <div className="text-gray-500 font-mono text-[11px]">
          MineGuard AI System v0.1.0 (P0 Foundation)
        </div>
      </div>
    </footer>
  );
};
