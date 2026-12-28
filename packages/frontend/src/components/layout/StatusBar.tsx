import React, { useEffect, useState } from 'react';
import api from '../../api/axios_client';

type HealthState = { backend: 'ONLINE' | 'OFFLINE' | 'CHECKING'; db: 'ok' | 'error' | 'unknown' };

interface StatusBarProps {
  variant?: 'light' | 'dark';
}

export const StatusBar: React.FC<StatusBarProps> = ({ variant = 'dark' }) => {
  const [health, setHealth] = useState<HealthState>({ backend: 'CHECKING', db: 'unknown' });
  const isLight = variant === 'light';

  useEffect(() => {
    let alive = true;
    const poll = async () => {
      try {
        const res = await api.get('/health', { timeout: 2000 });
        if (alive && res.data) {
          setHealth({
            backend: res.data.status === 'healthy' ? 'ONLINE' : 'OFFLINE',
            db: res.data.db === 'ok' ? 'ok' : 'error',
          });
        }
      } catch {
        if (alive) {
          setHealth({ backend: 'OFFLINE', db: 'unknown' });
        }
      }
    };
    poll();
    const id = window.setInterval(poll, 3000);
    return () => {
      alive = false;
      window.clearInterval(id);
    };
  }, []);

  const dotColor =
    health.backend === 'ONLINE'
      ? 'bg-[#15803D]'
      : health.backend === 'OFFLINE'
      ? 'bg-[#DC2626]'
      : 'bg-[#6B7280]';

  return (
    <footer
      className={`relative z-20 py-2 px-4 text-xs ${
        isLight
          ? 'bg-white/60 backdrop-blur-md border-t border-white/80 text-[#4A6072] lg:pl-[96px]'
          : 'bg-[#080c10] border-t border-[#24303e] text-[#8fa0b3]'
      }`}
    >
      <div className="max-w-[1440px] mx-auto flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-3 font-mono-tabular">
          <span className="inline-flex items-center gap-1.5 font-semibold">
            <span className={`w-2 h-2 rounded-full ${dotColor}`} aria-hidden="true" />
            <span>Backend: {health.backend}</span>
          </span>
          <span className={isLight ? 'text-[#9cb1c2]' : 'text-[#334357]'}>|</span>
          <span>DB: {health.db === 'ok' ? 'Connected' : health.db === 'error' ? 'Error' : 'Unknown'}</span>
          <span className={isLight ? 'text-[#9cb1c2]' : 'text-[#334357]'}>|</span>
          <span>MQTT: Not reported by /health</span>
        </div>
        <div className={`font-mono-tabular text-[11px] ${isLight ? 'text-[#4A6072]' : 'text-[#8fa0b3]'}`}>
          MineGuard AI (SIH26007)
        </div>
      </div>
    </footer>
  );
};
