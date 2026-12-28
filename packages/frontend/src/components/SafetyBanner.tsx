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
  {
    bg: string;
    text: string;
    subtext: string;
    chip: string;
    iconBox: string;
    divider: string;
    subtitle: string;
    badge: string;
    pulse: boolean;
    Icon: React.FC<{ className?: string }>;
  }
> = {
  SAFE: {
    bg: 'bg-[#15803D] border-white/30',
    text: 'text-white',
    subtext: 'text-white/90',
    chip: 'bg-black/20 border-white/30 text-white',
    iconBox: 'bg-white/15 border-white/30 text-white',
    divider: 'border-white/25',
    subtitle: 'All sensors reporting · Path clear',
    badge: 'CLEAR HOLD',
    pulse: false,
    Icon: ShieldCheck,
  },
  CAUTION: {
    bg: 'bg-[#F59E0B] border-[#14202A]/15',
    text: 'text-[#14202A]',
    subtext: 'text-[#14202A]/85',
    chip: 'bg-[#14202A]/10 border-[#14202A]/20 text-[#14202A]',
    iconBox: 'bg-[#14202A]/10 border-[#14202A]/20 text-[#14202A]',
    divider: 'border-[#14202A]/20',
    subtitle: 'Reduced visibility or object ahead — slow down',
    badge: 'CAUTION ACTIVE',
    pulse: false,
    Icon: AlertTriangle,
  },
  DANGER: {
    bg: 'bg-[#DC2626] border-white/35',
    text: 'text-white',
    subtext: 'text-white/95',
    chip: 'bg-black/20 border-white/30 text-white',
    iconBox: 'bg-white/15 border-white/30 text-white',
    divider: 'border-white/25',
    subtitle: 'Immediate hazard — clear lane / buzzer active',
    badge: 'IMMEDIATE ALERT',
    pulse: true,
    Icon: ShieldAlert,
  },
  'NO DATA': {
    bg: 'bg-[#6B7280] border-white/25',
    text: 'text-white',
    subtext: 'text-white/90',
    chip: 'bg-black/20 border-white/25 text-white',
    iconBox: 'bg-white/15 border-white/25 text-white',
    divider: 'border-white/20',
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
      className={`${meta.bg} ${meta.text} ${meta.pulse ? 'mg-danger-pulse' : ''} rounded-[22px] border px-5 py-4 sm:px-7 sm:py-5 shadow-[0_18px_36px_-18px_rgba(20,32,42,0.32)] flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4`}
    >
      <div className="flex items-center gap-4 sm:gap-5 min-w-0">
        <div
          className={`w-14 h-14 sm:w-[72px] sm:h-[72px] rounded-2xl border flex items-center justify-center shrink-0 ${meta.iconBox}`}
          aria-hidden="true"
        >
          <Icon className="w-8 h-8 sm:w-10 sm:h-10" />
        </div>
        <div className="min-w-0">
          <div className="text-4xl sm:text-6xl font-extrabold font-urbanist tracking-tight leading-none">
            {s.risk_state}
          </div>
          <p className={`mt-1.5 text-sm sm:text-base font-semibold ${meta.subtext}`}>
            {meta.subtitle}
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {s.reasons.length > 0 ? (
              s.reasons.map((reason) => (
                <span
                  key={reason}
                  className={`font-mono-tabular text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${meta.chip}`}
                >
                  {reason}
                </span>
              ))
            ) : (
              <span className={`font-mono-tabular text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${meta.chip}`}>
                All sensors reporting
              </span>
            )}
          </div>
        </div>
      </div>

      <div className={`lg:text-right font-mono-tabular shrink-0 border-t lg:border-t-0 pt-3 lg:pt-0 ${meta.divider}`}>
        <div className={`text-[10px] font-bold tracking-widest uppercase ${meta.subtext}`}>
          Combined Vehicle State
        </div>
        <div className="text-base sm:text-lg font-extrabold mt-0.5">
          {meta.badge}
        </div>
        <div className={`text-[11px] mt-1 ${meta.subtext}`}>
          {updatedAt ? `Updated ${updatedAt} · 1 s loop` : 'Waiting for /api/v1/safety/state'}
        </div>
      </div>
    </section>
  );
};
