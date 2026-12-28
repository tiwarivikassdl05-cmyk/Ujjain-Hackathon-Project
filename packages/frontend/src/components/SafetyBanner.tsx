import React, { useEffect, useState } from 'react';
import { ShieldCheck, AlertTriangle, ShieldAlert, WifiOff } from 'lucide-react';
import api from '../api/axios_client';

export type SafetyStatePayload = {
  risk_state: 'SAFE' | 'CAUTION' | 'DANGER' | 'NO DATA';
  reasons: string[];
};

const NO_DATA: SafetyStatePayload = {
  risk_state: 'NO DATA',
  reasons: ['No connection to server'],
};

const STYLE: Record<
  SafetyStatePayload['risk_state'],
  { bg: string; subtitle: string; badge: string; pulse: boolean; Icon: React.FC<{ className?: string }> }
> = {
  SAFE: {
    bg: 'bg-emerald-600 border-emerald-400/50',
    subtitle: 'All sensors reporting · Path clear',
    badge: 'CLEAR HOLD',
    pulse: false,
    Icon: ShieldCheck,
  },
  CAUTION: {
    bg: 'bg-amber-600 border-amber-300/60',
    subtitle: 'Reduced visibility or object ahead — slow down',
    badge: 'CAUTION ACTIVE',
    pulse: false,
  Icon: AlertTriangle,
  },
  DANGER: {
    bg: 'bg-red-600 border-red-300/70',
    subtitle: 'Immediate hazard — clear lane / buzzer active',
    badge: 'IMMEDIATE ALERT',
    pulse: true,
    Icon: ShieldAlert,
  },
  'NO DATA': {
    bg: 'bg-gray-600 border-gray-400/50',
    subtitle: 'No connection to server — treat path as unverified',
    badge: 'LINK LOST',
    pulse: false,
    Icon: WifiOff,
  },
};

interface SafetyBannerProps {
  onStateChange?: (state: SafetyStatePayload) => void;
}

export const SafetyBanner: React.FC<SafetyBannerProps> = ({ onStateChange }) => {
  const [s, setS] = useState<SafetyStatePayload>(NO_DATA);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    let timer: number;
    const poll = async () => {
      try {
        const res = await api.get('/safety/state', { timeout: 2000 });
        if (alive && res.data && STYLE[res.data.risk_state as SafetyStatePayload['risk_state']]) {
          const next: SafetyStatePayload = {
            risk_state: res.data.risk_state,
            reasons: Array.isArray(res.data.reasons) ? res.data.reasons : [],
          };
          setS(next);
          setUpdatedAt(new Date().toLocaleTimeString());
          onStateChange?.(next);
        }
      } catch {
        if (alive) {
          setS(NO_DATA);
          setUpdatedAt(null);
          onStateChange?.(NO_DATA);
        }
      }
      if (alive) timer = window.setTimeout(poll, 1000);
    };
    poll();
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [onStateChange]);

  const meta = STYLE[s.risk_state];
  const Icon = meta.Icon;

  return (
    <section
      role="status"
      aria-live="assertive"
      aria-atomic="true"
      className={`${meta.bg} ${meta.pulse ? 'mg-danger-pulse' : ''} rounded-2xl border px-5 py-5 sm:px-7 sm:py-6 text-white shadow-xl flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4`}
    >
      <div className="flex items-center gap-4 sm:gap-6 min-w-0">
        <div
          className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl bg-black/20 border border-white/25 flex items-center justify-center shrink-0"
          aria-hidden="true"
        >
          <Icon className="w-10 h-10 sm:w-12 sm:h-12 text-white" />
        </div>
        <div className="min-w-0">
          <div className="text-5xl sm:text-7xl font-black font-mono-tabular tracking-wide leading-none">
            {s.risk_state}
          </div>
          <p className="mt-2 text-sm sm:text-base font-semibold text-white/95">
            {meta.subtitle}
          </p>
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {s.reasons.length > 0 ? (
              s.reasons.map((reason) => (
                <span
                  key={reason}
                  className="font-mono-tabular text-[11px] font-bold px-2.5 py-0.5 rounded bg-black/25 border border-white/25 text-white"
                >
                  {reason}
                </span>
              ))
            ) : (
              <span className="font-mono-tabular text-[11px] font-bold px-2.5 py-0.5 rounded bg-black/20 border border-white/20 text-white/90">
                All sensors reporting
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="lg:text-right font-mono-tabular shrink-0 border-t lg:border-t-0 border-white/20 pt-3 lg:pt-0">
        <div className="text-[10px] font-bold tracking-widest uppercase text-white/80">
          Combined Vehicle State
        </div>
        <div className="text-lg sm:text-xl font-bold mt-0.5">
          {meta.badge}
        </div>
        <div className="text-[11px] text-white/85 mt-1">
          {updatedAt ? `Updated ${updatedAt} · 1 s loop` : 'Waiting for /api/v1/safety/state'}
        </div>
      </div>
    </section>
  );
};
