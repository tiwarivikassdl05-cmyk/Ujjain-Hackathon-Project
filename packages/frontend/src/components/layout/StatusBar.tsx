import React, { useEffect, useState } from 'react';
import api from '../../api/axios_client';

type HealthState = { backend: 'ONLINE' | 'OFFLINE' | 'CHECKING'; db: 'ok' | 'error' | 'unknown' };

export const StatusBar: React.FC = () => {
  const [health, setHealth] = useState<HealthState>({ backend: 'CHECKING', db: 'unknown' });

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
      ? 'bg-emerald-500'
      : health.backend === 'OFFLINE'
      ? 'bg-red-500'
      : 'bg-gray-500';

  return (
    <footer className="relative z-10 bg-[#080c10] border-t border-[#24303e] py-2 px-4 text-xs text-[#8fa0b3]">
      <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-3 font-mono-tabular">
          <span className="inline-flex items-center gap-1.5">
            <span className={`w-2 h-2 rounded-full ${dotColor}`} aria-hidden="true" />
            <span>Backend: {health.backend}</span>
          </span>
          <span className="text-[#334357]">|</span>
          <span>DB: {health.db === 'ok' ? 'Connected' : health.db === 'error' ? 'Error' : 'Unknown'}</span>
          <span className="text-[#334357]">|</span>
          <span>MQTT: Not reported by /health</span>
        </div>
        <div className="text-[#8fa0b3] font-mono-tabular text-[11px]">
          MineGuard AI (SIH26007)
        </div>
      </div>
    </footer>
  );
};
