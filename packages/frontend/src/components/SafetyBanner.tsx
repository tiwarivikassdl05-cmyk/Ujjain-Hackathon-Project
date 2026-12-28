import React, { useEffect, useState } from 'react';
import api from '../api/axios_client';

type State = { risk_state: 'SAFE' | 'CAUTION' | 'DANGER' | 'NO DATA'; reasons: string[] };
const NO_DATA: State = { risk_state: 'NO DATA', reasons: ['No connection to server'] };
const COLOR = { SAFE: 'bg-emerald-600', CAUTION: 'bg-amber-500', DANGER: 'bg-red-600', 'NO DATA': 'bg-gray-600' };

export const SafetyBanner: React.FC = () => {
  const [s, setS] = useState<State>(NO_DATA);
  useEffect(() => {
    let alive = true;
    let timer: number;
    const poll = async () => {
      try {
        const res = await api.get('/safety/state', { timeout: 2000 });
        if (alive) setS(res.data);
      } catch {
        if (alive) setS(NO_DATA);
      }
      if (alive) timer = window.setTimeout(poll, 1000);
    };
    poll();
    return () => { alive = false; window.clearTimeout(timer); };
  }, []);
  return (
    <div role="status" className={`${COLOR[s.risk_state]} rounded-xl p-6 text-white text-center`}>
      <div className="text-5xl font-black">{s.risk_state}</div>
      <div className="mt-2 text-sm">{s.reasons.join(' · ') || 'All sensors reporting'}</div>
    </div>
  );
};
