import React from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  ShieldCheck,
  AlertTriangle,
  ShieldAlert,
  WifiOff,
  Camera,
  Radio,
  Server,
  Cpu,
  Monitor,
  Info,
} from 'lucide-react';
import { ContourBackdrop } from '../components/ContourBackdrop';
import { MineGuardMark } from '../components/MineGuardMark';

const SAFETY_RULES = [
  {
    state: 'SAFE',
    color: 'bg-emerald-600/90 border-emerald-400/60',
    rule: 'All clear continuously for 3.0 s with fresh camera and range readings.',
    Icon: ShieldCheck,
  },
  {
    state: 'CAUTION',
    color: 'bg-amber-600/90 border-amber-300/60',
    rule: 'Reduced/low visibility, medium-distance object, obstacle ≤ 80 cm, or silent/faulty sensor.',
    Icon: AlertTriangle,
  },
  {
    state: 'DANGER',
    color: 'bg-red-600/90 border-red-300/70',
    rule: 'Obstacle ≤ 30 cm, close person/vehicle, or emergency stop. Escalates immediately.',
    Icon: ShieldAlert,
  },
  {
    state: 'NO DATA',
    color: 'bg-gray-600/90 border-gray-400/50',
    rule: 'Server unreachable on dashboard. Vehicle unit enters FAULT (red, no buzzer); local ≤ 30 cm still buzzes.',
    Icon: WifiOff,
  },
];

export const LandingPage: React.FC = () => {
  return (
    <div className="relative min-h-screen bg-[#0b0f14] text-[#eef2f6] overflow-x-hidden">
      <ContourBackdrop />

      <div className="relative z-10 max-w-[1280px] mx-auto px-5 md:px-8 py-8 md:py-12 space-y-12 mg-page-enter">
        {/* TOP STRIP — Asymmetric mining bench masthead */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-end border-b border-[#24303e] pb-10">
          <div className="lg:col-span-8 space-y-5">
            <div className="flex flex-wrap items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-[#111821] border border-[#2F6BFF]/60 flex items-center justify-center shrink-0">
                <MineGuardMark className="w-7 h-7" />
              </div>
              <span className="font-mono-tabular text-[11px] font-bold tracking-widest uppercase px-2.5 py-1 rounded bg-[#2F6BFF]/20 text-[#22D3EE] border border-[#2F6BFF]/50">
                SIH26007 · Tabletop Prototype
              </span>
              <span className="font-mono-tabular text-[11px] font-bold tracking-widest uppercase px-2.5 py-1 rounded bg-[#D97736]/20 text-[#f3a86b] border border-[#D97736]/50">
                Warning Only · No Braking
              </span>
            </div>

            <h1 className="text-4xl sm:text-5xl lg:text-[56px] font-bold tracking-tight leading-[1.06] text-white">
              Fail-safe obstacle warnings for mine vehicles in{' '}
              <span className="text-[#22D3EE]">low visibility.</span>
            </h1>

            <p className="text-base sm:text-lg text-[#b3c1d1] max-w-2xl leading-relaxed">
              MineGuard AI pairs a camera node with a light-independent ultrasonic range sensor,
              evaluates both inputs with deterministic worst-of safety rules every second, and
              surfaces clear driver and dispatch warnings — designed so missing data never shows as
              safe.
            </p>

            <div className="flex flex-wrap items-center gap-4 pt-2">
              <Link
                to="/"
                className="inline-flex items-center gap-2.5 px-6 py-3.5 rounded-xl bg-[#2F6BFF] hover:bg-[#2558d6] text-white font-bold text-sm uppercase tracking-wider border border-[#22D3EE]/50 shadow-lg shadow-[#2F6BFF]/25 transition-colors"
              >
                <span>Open Dashboard</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
              <a
                href="#architecture"
                className="inline-flex items-center gap-2 px-5 py-3.5 rounded-xl bg-[#111821] hover:bg-[#161f2b] text-[#eef2f6] font-mono-tabular text-xs uppercase tracking-wider border border-[#24303e] hover:border-[#D97736]/60 transition-colors"
              >
                <span>View System Architecture</span>
              </a>
            </div>
          </div>

          {/* Right bench-card: Prototype Scope (honest, no fake stats) */}
          <div className="lg:col-span-4 mg-panel rounded-xl p-5 border-t-2 border-t-[#D97736] space-y-3 mg-enter mg-enter-d1">
            <div className="flex items-center justify-between text-[11px] font-mono-tabular uppercase tracking-widest text-[#f3a86b]">
              <span>Prototype Spec</span>
              <span>device001</span>
            </div>
            <dl className="space-y-2.5 text-xs">
              <div className="flex justify-between gap-3 border-b border-[#24303e] pb-2">
                <dt className="text-[#8fa0b3]">Loop cadence</dt>
                <dd className="font-mono-tabular font-bold text-white">1.0 s</dd>
              </div>
              <div className="flex justify-between gap-3 border-b border-[#24303e] pb-2">
                <dt className="text-[#8fa0b3]">Stale sensor timeout</dt>
                <dd className="font-mono-tabular font-bold text-[#22D3EE]">3.0 s</dd>
              </div>
              <div className="flex justify-between gap-3 border-b border-[#24303e] pb-2">
                <dt className="text-[#8fa0b3]">Step-down clear hold</dt>
                <dd className="font-mono-tabular font-bold text-[#22D3EE]">3.0 s</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-[#8fa0b3]">Tabletop thresholds</dt>
                <dd className="font-mono-tabular font-bold text-[#f3a86b]">≤ 30 / ≤ 80 cm</dd>
              </div>
            </dl>
          </div>
        </section>

        {/* 01 / 02: PROBLEM & SOLUTION — Offset mining ledger layout */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="mg-panel rounded-xl p-6 space-y-3 border-l-4 border-l-[#D97736] mg-enter mg-enter-d1">
            <div className="font-mono-tabular text-[11px] font-bold tracking-widest uppercase text-[#f3a86b]">
              01 · The Mining Safety Problem
            </div>
            <h2 className="text-2xl font-bold text-white">
              Dust, fog, and blind zones blind camera-only aids
            </h2>
            <p className="text-sm text-[#b3c1d1] leading-relaxed">
              In open-cast mines and haul roads, dense fog, airborne dust, and low light strip
              contrast from standard optical cameras. A driver-assistance unit that relies only on
              vision can miss a close obstacle — or worse, silently freeze on a stale green reading
              when a sensor or server drops out.
            </p>
          </div>

          <div className="mg-panel rounded-xl p-6 space-y-3 border-l-4 border-l-[#2F6BFF] mg-enter mg-enter-d2">
            <div className="font-mono-tabular text-[11px] font-bold tracking-widest uppercase text-[#22D3EE]">
              02 · Our Prototype Solution
            </div>
            <h2 className="text-2xl font-bold text-white">
              Two inputs, deterministic worst-of rules, fail-safe defaults
            </h2>
            <p className="text-sm text-[#b3c1d1] leading-relaxed">
              MineGuard AI runs a webcam node (YOLOv8n for people and vehicles plus contrast-based
              visibility estimation) alongside an HC-SR04 range sensor that does not depend on
              light. A single 1-second backend loop takes the highest severity across both inputs
              and Emergency Stop, escalating immediately and waiting 3 seconds of all-clear readings
              before stepping down.
            </p>
          </div>
        </section>

        {/* 03: ANIMATED ARCHITECTURE DIAGRAM (offline inline SVG) */}
        <section id="architecture" className="mg-panel rounded-2xl p-6 md:p-8 space-y-6 mg-enter mg-enter-d2">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-[#24303e] pb-4">
            <div>
              <div className="font-mono-tabular text-[11px] font-bold tracking-widest uppercase text-[#22D3EE]">
                03 · System Architecture
              </div>
              <h2 className="text-2xl sm:text-3xl font-bold text-white mt-1">
                Camera &amp; sensor → MQTT → Backend → Hardware &amp; Dashboard
              </h2>
            </div>
            <span className="text-[11px] font-mono-tabular text-[#f3a86b] bg-[#D97736]/15 border border-[#D97736]/40 px-2.5 py-1 rounded shrink-0">
              Single vehicle ID: device001
            </span>
          </div>

          <div className="overflow-x-auto">
            <svg
              viewBox="0 0 1080 260"
              className="w-full min-w-[780px] h-auto"
              role="img"
              aria-label="Animated system architecture: Camera and HC-SR04 sensor send telemetry through Mosquitto MQTT to the FastAPI backend 1 second loop, which commands the ESP8266 LEDs and buzzer and updates the React dashboard."
            >
              {/* Subtle grid track lines */}
              <rect x="0" y="0" width="1080" height="260" rx="12" fill="#0d131a" stroke="#24303e" />

              {/* Node 1a: Camera */}
              <rect x="28" y="34" width="190" height="80" rx="10" fill="#111821" stroke="#22D3EE" strokeWidth="1.75" />
              <text x="123" y="64" textAnchor="middle" fill="#22D3EE" fontSize="11" fontWeight="700" fontFamily="JetBrains Mono, monospace">CAMERA NODE</text>
              <text x="123" y="84" textAnchor="middle" fill="#eef2f6" fontSize="12" fontWeight="600" fontFamily="IBM Plex Sans, sans-serif">Webcam · YOLOv8n</text>
              <text x="123" y="101" textAnchor="middle" fill="#8fa0b3" fontSize="9.5" fontFamily="JetBrains Mono, monospace">cv-telemetry · 0.5 s</text>

              {/* Node 1b: Range sensor */}
              <rect x="28" y="146" width="190" height="80" rx="10" fill="#111821" stroke="#D97736" strokeWidth="1.75" />
              <text x="123" y="176" textAnchor="middle" fill="#f3a86b" fontSize="11" fontWeight="700" fontFamily="JetBrains Mono, monospace">RANGE SENSOR</text>
              <text x="123" y="196" textAnchor="middle" fill="#eef2f6" fontSize="12" fontWeight="600" fontFamily="IBM Plex Sans, sans-serif">HC-SR04 Ultrasonic</text>
              <text x="123" y="213" textAnchor="middle" fill="#8fa0b3" fontSize="9.5" fontFamily="JetBrains Mono, monospace">range · distance_cm</text>

              {/* Animated lines: Sensors -> MQTT Broker */}
              <path d="M 218 74 L 296 112" stroke="#22D3EE" strokeWidth="2.2" fill="none" className="mg-flow-dash" />
              <polygon points="292,105 302,115 288,115" fill="#22D3EE" />
              <path d="M 218 186 L 296 148" stroke="#D97736" strokeWidth="2.2" fill="none" className="mg-flow-dash" />
              <polygon points="288,145 302,145 292,155" fill="#D97736" />

              {/* Node 2: MQTT Broker */}
              <rect x="304" y="80" width="176" height="100" rx="10" fill="#111821" stroke="#2F6BFF" strokeWidth="2" />
              <text x="392" y="114" textAnchor="middle" fill="#2F6BFF" fontSize="11" fontWeight="700" fontFamily="JetBrains Mono, monospace">MQTT BROKER</text>
              <text x="392" y="135" textAnchor="middle" fill="#eef2f6" fontSize="13" fontWeight="700" fontFamily="IBM Plex Sans, sans-serif">Mosquitto</text>
              <text x="392" y="155" textAnchor="middle" fill="#8fa0b3" fontSize="9.5" fontFamily="JetBrains Mono, monospace">auth + ACL · port 1883</text>

              {/* Animated line: MQTT -> Backend */}
              <line x1="480" y1="118" x2="556" y2="118" stroke="#22D3EE" strokeWidth="2.2" className="mg-flow-dash" />
              <polygon points="556,113 566,118 556,123" fill="#22D3EE" />

              {/* Return command line: Backend -> MQTT */}
              <line x1="566" y1="146" x2="490" y2="146" stroke="#f59e0b" strokeWidth="2" className="mg-flow-dash" />
              <polygon points="490,141 480,146 490,151" fill="#f59e0b" />
              <text x="523" y="164" textAnchor="middle" fill="#fbbf24" fontSize="9" fontFamily="JetBrains Mono, monospace">cmd/risk · stop</text>

              {/* Node 3: FastAPI Backend */}
              <rect x="568" y="64" width="208" height="132" rx="12" fill="#161f2b" stroke="#2F6BFF" strokeWidth="2.2" />
              <text x="672" y="96" textAnchor="middle" fill="#22D3EE" fontSize="11" fontWeight="700" fontFamily="JetBrains Mono, monospace">FASTAPI BACKEND</text>
              <text x="672" y="118" textAnchor="middle" fill="#ffffff" fontSize="13" fontWeight="700" fontFamily="IBM Plex Sans, sans-serif">1 s Safety Loop</text>
              <text x="672" y="139" textAnchor="middle" fill="#cbd5e1" fontSize="10" fontFamily="JetBrains Mono, monospace">Max-severity rule</text>
              <text x="672" y="156" textAnchor="middle" fill="#8fa0b3" fontSize="9.5" fontFamily="JetBrains Mono, monospace">SQLite · ALT_CV_* alerts</text>
              <text x="672" y="173" textAnchor="middle" fill="#8fa0b3" fontSize="9.5" fontFamily="JetBrains Mono, monospace">Single worker owner</text>

              {/* Animated lines: Backend -> Dashboard & MQTT -> ESP8266 */}
              <path d="M 776 112 L 852 74" stroke="#2F6BFF" strokeWidth="2.2" fill="none" className="mg-flow-dash" />
              <polygon points="846,71 860,70 852,81" fill="#2F6BFF" />
              <text x="818" y="81" textAnchor="middle" fill="#93c5fd" fontSize="9" fontFamily="JetBrains Mono, monospace">REST 1 s</text>

              <path d="M 776 154 L 852 186" stroke="#f59e0b" strokeWidth="2.2" fill="none" className="mg-flow-dash" />
              <polygon points="852,180 860,190 846,190" fill="#f59e0b" />
              <text x="816" y="185" textAnchor="middle" fill="#fbbf24" fontSize="9" fontFamily="JetBrains Mono, monospace">via MQTT</text>

              {/* Node 4a: React Dashboard */}
              <rect x="862" y="34" width="190" height="80" rx="10" fill="#111821" stroke="#2F6BFF" strokeWidth="1.75" />
              <text x="957" y="64" textAnchor="middle" fill="#93c5fd" fontSize="11" fontWeight="700" fontFamily="JetBrains Mono, monospace">CONTROL DASHBOARD</text>
              <text x="957" y="84" textAnchor="middle" fill="#eef2f6" fontSize="12" fontWeight="600" fontFamily="IBM Plex Sans, sans-serif">React · Vite UI</text>
              <text x="957" y="101" textAnchor="middle" fill="#8fa0b3" fontSize="9.5" fontFamily="JetBrains Mono, monospace">Status · E-Stop · Resume</text>

              {/* Node 4b: ESP8266 Vehicle Unit */}
              <rect x="862" y="146" width="190" height="80" rx="10" fill="#111821" stroke="#D97736" strokeWidth="1.75" />
              <text x="957" y="176" textAnchor="middle" fill="#f3a86b" fontSize="11" fontWeight="700" fontFamily="JetBrains Mono, monospace">VEHICLE UNIT</text>
              <text x="957" y="196" textAnchor="middle" fill="#eef2f6" fontSize="12" fontWeight="600" fontFamily="IBM Plex Sans, sans-serif">ESP8266 NodeMCU</text>
              <text x="957" y="213" textAnchor="middle" fill="#8fa0b3" fontSize="9.5" fontFamily="JetBrains Mono, monospace">LEDs · Buzzer (local DANGER)</text>
            </svg>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-[11px] font-mono-tabular text-[#cbd5e1]">
            <div className="mg-subpanel rounded-lg p-3 flex items-center gap-2">
              <Camera className="w-4 h-4 text-[#22D3EE] shrink-0" aria-hidden="true" />
              <span>YOLOv8n node</span>
            </div>
            <div className="mg-subpanel rounded-lg p-3 flex items-center gap-2">
              <Radio className="w-4 h-4 text-[#f3a86b] shrink-0" aria-hidden="true" />
              <span>HC-SR04 range</span>
            </div>
            <div className="mg-subpanel rounded-lg p-3 flex items-center gap-2">
              <Server className="w-4 h-4 text-[#2F6BFF] shrink-0" aria-hidden="true" />
              <span>Mosquitto ACL</span>
            </div>
            <div className="mg-subpanel rounded-lg p-3 flex items-center gap-2">
              <Cpu className="w-4 h-4 text-[#22D3EE] shrink-0" aria-hidden="true" />
              <span>ESP8266 unit</span>
            </div>
            <div className="mg-subpanel rounded-lg p-3 flex items-center gap-2 col-span-2 sm:col-span-1">
              <Monitor className="w-4 h-4 text-[#2F6BFF] shrink-0" aria-hidden="true" />
              <span>Live console</span>
            </div>
          </div>
        </section>

        {/* 04: DETERMINISTIC STATE RULES */}
        <section className="space-y-4">
          <div className="font-mono-tabular text-[11px] font-bold tracking-widest uppercase text-[#22D3EE]">
            04 · Safety State Rules
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {SAFETY_RULES.map(({ state, color, rule, Icon }) => (
              <div key={state} className={`rounded-xl border p-4 text-white space-y-2 ${color}`}>
                <div className="flex items-center gap-2">
                  <Icon className="w-5 h-5 shrink-0" aria-hidden="true" />
                  <span className="font-mono-tabular text-lg font-black tracking-wide">{state}</span>
                </div>
                <p className="text-xs leading-relaxed text-white/95">{rule}</p>
              </div>
            ))}
          </div>
        </section>

        {/* HONEST PROTOTYPE LIMITS */}
        <section className="mg-panel rounded-xl p-5 border border-[#D97736]/40 flex flex-col sm:flex-row gap-4 items-start">
          <div className="w-10 h-10 rounded-lg bg-[#D97736]/20 border border-[#D97736]/50 flex items-center justify-center shrink-0">
            <Info className="w-5 h-5 text-[#f3a86b]" aria-hidden="true" />
          </div>
          <div className="space-y-1.5 text-xs text-[#cbd5e1] leading-relaxed">
            <h3 className="font-mono-tabular font-bold uppercase tracking-wider text-[#f3a86b]">
              Prototype Scope &amp; Known Limits
            </h3>
            <p>
              This is a tabletop prototype built to demonstrate fail-safe warning logic — it does{' '}
              <strong className="text-white">not</strong> brake a vehicle, see through 3–5 m mine
              fog, or predict mechanical failures. Thresholds are demo-scaled; YOLOv8n is a
              general-purpose model (AGPL-3.0) not field-tested on real mine fog; and local traffic
              is not TLS-encrypted.
            </p>
            <p className="text-[#8fa0b3]">
              Hardware verification status: Mosquitto authentication/ACL, live webcam capture,
              ESP8266 firmware compilation/flashing, and the physical 7-step bench demo remain
              untested on this macOS build host and are tracked in WINDOWS_SETUP.md.
            </p>
          </div>
        </section>
      </div>
    </div>
  );
};
