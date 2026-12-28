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
import { OceanBackdrop } from '../components/OceanBackdrop';
import { MineGuardMark } from '../components/MineGuardMark';

const SAFETY_RULES = [
  {
    state: 'SAFE',
    color: 'bg-[#15803D] border-white/30 text-white',
    rule: 'All clear continuously for 3.0 s with fresh camera and range readings.',
    Icon: ShieldCheck,
  },
  {
    state: 'CAUTION',
    color: 'bg-[#F59E0B] border-[#14202A]/15 text-[#14202A]',
    rule: 'Reduced/low visibility, medium-distance object, obstacle ≤ 80 cm, or silent/faulty sensor.',
    Icon: AlertTriangle,
  },
  {
    state: 'DANGER',
    color: 'bg-[#DC2626] border-white/35 text-white',
    rule: 'Obstacle ≤ 30 cm, close person/vehicle, or emergency stop. Escalates immediately.',
    Icon: ShieldAlert,
  },
  {
    state: 'NO DATA',
    color: 'bg-[#6B7280] border-white/25 text-white',
    rule: 'Server unreachable on dashboard. Vehicle unit enters FAULT (red, no buzzer); local ≤ 30 cm still buzzes.',
    Icon: WifiOff,
  },
];

export const LandingPage: React.FC = () => {
  return (
    <div className="relative min-h-screen text-[#14202A] font-urbanist overflow-x-hidden">
      <OceanBackdrop />

      <div className="relative z-10 max-w-[1280px] mx-auto px-5 md:px-8 pt-4 pb-12 space-y-10 mg-page-enter">
        {/* TOP PILL BAR */}
        <header className="oc-pill-bar rounded-[24px] px-4 sm:px-5 py-2.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#14202A] flex items-center justify-center shrink-0">
              <MineGuardMark className="w-6 h-6" />
            </div>
            <span className="text-lg font-extrabold tracking-tight text-[#14202A]">MineGuard AI</span>
            <span className="text-[10px] font-mono-tabular font-bold px-2.5 py-0.5 rounded-full bg-[#173F5F] text-white hidden sm:inline-block">
              SIH26007
            </span>
          </div>

          <div className="flex items-center gap-2">
            <a
              href="#architecture"
              className="hidden sm:inline-flex items-center px-4 py-2 rounded-full text-xs font-bold text-[#173F5F] hover:bg-white/80 transition-colors"
            >
              Architecture
            </a>
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-[#14202A] hover:bg-[#1E3140] text-white text-xs font-bold transition-colors"
            >
              <span>Dashboard</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
          </div>
        </header>

        {/* HERO */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center py-4">
          <div className="lg:col-span-8 space-y-5">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="font-mono-tabular text-[11px] font-bold tracking-wider uppercase px-3 py-1 rounded-full bg-[#173F5F] text-white">
                SIH26007 · Tabletop Prototype
              </span>
              <span className="font-mono-tabular text-[11px] font-bold tracking-wider uppercase px-3 py-1 rounded-full bg-white/80 text-[#173F5F] border border-white">
                Warning Only · No Braking
              </span>
            </div>

            <h1 className="text-4xl sm:text-5xl lg:text-[58px] font-extrabold tracking-tight leading-[1.06] text-[#14202A]">
              Fail-safe obstacle warnings for mine vehicles in{' '}
              <span className="text-[#2A6F9A]">low visibility.</span>
            </h1>

            <p className="text-base sm:text-lg text-[#4A6072] max-w-2xl leading-relaxed font-medium">
              MineGuard AI pairs a camera node with a light-independent ultrasonic range sensor,
              evaluates both inputs with deterministic worst-of safety rules every second, and
              surfaces clear driver and dispatch warnings — designed so missing data never shows as
              safe.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                to="/"
                className="inline-flex items-center gap-2.5 px-6 py-3.5 rounded-full bg-[#2A6F9A] hover:bg-[#173F5F] text-white font-bold text-sm uppercase tracking-wider shadow-[0_14px_28px_-12px_rgba(42,111,154,0.65)] transition-colors"
              >
                <span>Open Dashboard</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
              <a
                href="#architecture"
                className="inline-flex items-center gap-2 px-5 py-3.5 rounded-full bg-white/75 hover:bg-white text-[#14202A] font-bold text-xs uppercase tracking-wider border border-white shadow-sm transition-colors"
              >
                <span>View System Architecture</span>
              </a>
            </div>
          </div>

          {/* Right Ocean Spec Card (honest prototype parameters only) */}
          <div className="lg:col-span-4 rounded-[22px] p-6 border border-white/60 shadow-[0_18px_40px_-22px_rgba(20,32,42,0.28)] space-y-4 mg-enter mg-enter-d1" style={{ backgroundColor: '#CFE3F5' }}>
            <div className="flex items-center justify-between text-[11px] font-mono-tabular font-bold uppercase tracking-widest text-[#173F5F]">
              <span>Prototype Spec</span>
              <span>device001</span>
            </div>
            <dl className="space-y-3 text-sm">
              <div className="flex justify-between gap-3 border-b border-[#14202A]/10 pb-2.5">
                <dt className="text-[#4A6072] font-medium">Loop cadence</dt>
                <dd className="font-mono-tabular font-extrabold text-[#14202A]">1.0 s</dd>
              </div>
              <div className="flex justify-between gap-3 border-b border-[#14202A]/10 pb-2.5">
                <dt className="text-[#4A6072] font-medium">Stale sensor timeout</dt>
                <dd className="font-mono-tabular font-extrabold text-[#173F5F]">3.0 s</dd>
              </div>
              <div className="flex justify-between gap-3 border-b border-[#14202A]/10 pb-2.5">
                <dt className="text-[#4A6072] font-medium">Step-down clear hold</dt>
                <dd className="font-mono-tabular font-extrabold text-[#173F5F]">3.0 s</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-[#4A6072] font-medium">Tabletop thresholds</dt>
                <dd className="font-mono-tabular font-extrabold text-[#14202A]">≤ 30 / ≤ 80 cm</dd>
              </div>
            </dl>
          </div>
        </section>

        {/* 01 / 02: PROBLEM & SOLUTION */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="oc-panel p-6 sm:p-7 space-y-3 mg-enter mg-enter-d1">
            <div className="font-mono-tabular text-[11px] font-bold tracking-widest uppercase text-[#2A6F9A]">
              01 · The Mining Safety Problem
            </div>
            <h2 className="text-2xl font-extrabold text-[#14202A]">
              Dust, fog, and blind zones blind camera-only aids
            </h2>
            <p className="text-sm text-[#4A6072] leading-relaxed font-medium">
              In open-cast mines and haul roads, dense fog, airborne dust, and low light strip
              contrast from standard optical cameras. A driver-assistance unit that relies only on
              vision can miss a close obstacle — or worse, silently freeze on a stale green reading
              when a sensor or server drops out.
            </p>
          </div>

          <div className="oc-panel p-6 sm:p-7 space-y-3 mg-enter mg-enter-d2">
            <div className="font-mono-tabular text-[11px] font-bold tracking-widest uppercase text-[#2A6F9A]">
              02 · Our Prototype Solution
            </div>
            <h2 className="text-2xl font-extrabold text-[#14202A]">
              Two inputs, deterministic worst-of rules, fail-safe defaults
            </h2>
            <p className="text-sm text-[#4A6072] leading-relaxed font-medium">
              MineGuard AI runs a webcam node (YOLOv8n for people and vehicles plus contrast-based
              visibility estimation) alongside an HC-SR04 range sensor that does not depend on
              light. A single 1-second backend loop takes the highest severity across both inputs
              and Emergency Stop, escalating immediately and waiting 3 seconds of all-clear readings
              before stepping down.
            </p>
          </div>
        </section>

        {/* 03: ANIMATED ARCHITECTURE DIAGRAM (exact Mosquitto -> ESP8266 path) */}
        <section id="architecture" className="oc-panel p-6 md:p-8 space-y-6 mg-enter mg-enter-d2">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-[#14202A]/10 pb-4">
            <div>
              <div className="font-mono-tabular text-[11px] font-bold tracking-widest uppercase text-[#2A6F9A]">
                03 · System Architecture
              </div>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-[#14202A] mt-1">
                Camera &amp; sensor → MQTT → Backend → Hardware &amp; Dashboard
              </h2>
            </div>
            <span className="text-[11px] font-mono-tabular font-bold text-white bg-[#173F5F] px-3 py-1 rounded-full shrink-0">
              Single vehicle ID: device001
            </span>
          </div>

          <div className="overflow-x-auto">
            <svg
              viewBox="0 0 1080 280"
              className="w-full min-w-[780px] h-auto"
              role="img"
              aria-label="Animated system architecture: Camera and HC-SR04 sensor publish to Mosquitto MQTT; FastAPI backend consumes from Mosquitto and publishes cmd/risk and cmd/stop back to Mosquitto; Mosquitto delivers commands to the ESP8266 LEDs and buzzer; React dashboard polls the backend over REST."
            >
              <rect x="0" y="0" width="1080" height="280" rx="18" fill="rgba(255,255,255,0.65)" stroke="rgba(20,32,42,0.10)" />

              {/* Node 1a: Camera */}
              <rect x="24" y="32" width="186" height="82" rx="14" fill="#CFE3F5" stroke="#2A6F9A" strokeWidth="1.75" />
              <text x="117" y="61" textAnchor="middle" fill="#173F5F" fontSize="11" fontWeight="700" fontFamily="JetBrains Mono, monospace">CAMERA NODE</text>
              <text x="117" y="81" textAnchor="middle" fill="#14202A" fontSize="12.5" fontWeight="700" fontFamily="Urbanist, sans-serif">Webcam · YOLOv8n</text>
              <text x="117" y="99" textAnchor="middle" fill="#4A6072" fontSize="9.5" fontFamily="JetBrains Mono, monospace">cv-telemetry · 0.5 s</text>

              {/* Node 1b: Range sensor */}
              <rect x="24" y="160" width="186" height="82" rx="14" fill="#9FDCE0" stroke="#173F5F" strokeWidth="1.75" />
              <text x="117" y="189" textAnchor="middle" fill="#173F5F" fontSize="11" fontWeight="700" fontFamily="JetBrains Mono, monospace">RANGE SENSOR</text>
              <text x="117" y="209" textAnchor="middle" fill="#14202A" fontSize="12.5" fontWeight="700" fontFamily="Urbanist, sans-serif">HC-SR04 Ultrasonic</text>
              <text x="117" y="227" textAnchor="middle" fill="#173F5F" fontSize="9.5" fontFamily="JetBrains Mono, monospace">range · 600 ms</text>

              {/* Sensors -> Mosquitto */}
              <path d="M 210 73 L 288 118" stroke="#2A6F9A" strokeWidth="2.4" fill="none" className="mg-flow-dash" />
              <polygon points="284,111 294,121 280,121" fill="#2A6F9A" />
              <path d="M 210 201 L 288 156" stroke="#173F5F" strokeWidth="2.4" fill="none" className="mg-flow-dash" />
              <polygon points="280,153 294,153 284,163" fill="#173F5F" />

              {/* Node 2: MQTT Broker (Mosquitto) */}
              <rect x="296" y="84" width="182" height="106" rx="16" fill="#FFFFFF" stroke="#2A6F9A" strokeWidth="2.2" />
              <text x="387" y="118" textAnchor="middle" fill="#2A6F9A" fontSize="11" fontWeight="700" fontFamily="JetBrains Mono, monospace">MQTT BROKER</text>
              <text x="387" y="140" textAnchor="middle" fill="#14202A" fontSize="14" fontWeight="800" fontFamily="Urbanist, sans-serif">Mosquitto</text>
              <text x="387" y="160" textAnchor="middle" fill="#4A6072" fontSize="9.5" fontFamily="JetBrains Mono, monospace">auth + ACL · port 1883</text>
              <text x="387" y="176" textAnchor="middle" fill="#4A6072" fontSize="9" fontFamily="JetBrains Mono, monospace">mineguard/device001/#</text>

              {/* Mosquitto -> FastAPI (telemetry) */}
              <line x1="478" y1="118" x2="564" y2="118" stroke="#2A6F9A" strokeWidth="2.4" className="mg-flow-dash" />
              <polygon points="564,113 574,118 564,123" fill="#2A6F9A" />
              <text x="526" y="108" textAnchor="middle" fill="#173F5F" fontSize="8.8" fontFamily="JetBrains Mono, monospace">sub cv + range</text>

              {/* FastAPI -> Mosquitto (cmd/risk + cmd/stop) */}
              <line x1="574" y1="154" x2="488" y2="154" stroke="#14202A" strokeWidth="2.4" className="mg-flow-dash" />
              <polygon points="488,149 478,154 488,159" fill="#14202A" />
              <text x="526" y="172" textAnchor="middle" fill="#14202A" fontSize="8.8" fontFamily="JetBrains Mono, monospace">cmd/risk · stop</text>

              {/* Node 3: FastAPI Backend */}
              <rect x="576" y="64" width="212" height="140" rx="18" fill="#14202A" stroke="#173F5F" strokeWidth="2" />
              <text x="682" y="96" textAnchor="middle" fill="#9FDCE0" fontSize="11" fontWeight="700" fontFamily="JetBrains Mono, monospace">FASTAPI BACKEND</text>
              <text x="682" y="118" textAnchor="middle" fill="#FFFFFF" fontSize="14" fontWeight="800" fontFamily="Urbanist, sans-serif">1 s Safety Loop</text>
              <text x="682" y="139" textAnchor="middle" fill="#CFE3F5" fontSize="10" fontFamily="JetBrains Mono, monospace">Max-severity rule</text>
              <text x="682" y="156" textAnchor="middle" fill="#9FCBEF" fontSize="9.5" fontFamily="JetBrains Mono, monospace">Embedded MQTT consumer</text>
              <text x="682" y="173" textAnchor="middle" fill="#9FCBEF" fontSize="9.5" fontFamily="JetBrains Mono, monospace">SQLite · ALT_CV_* alerts</text>
              <text x="682" y="190" textAnchor="middle" fill="#8FC6D6" fontSize="9" fontFamily="JetBrains Mono, monospace">Single worker owner</text>

              {/* FastAPI -> React Dashboard (REST 1 s) */}
              <path d="M 788 106 L 858 76" stroke="#2A6F9A" strokeWidth="2.4" fill="none" className="mg-flow-dash" />
              <polygon points="852,73 866,72 858,83" fill="#2A6F9A" />
              <text x="826" y="76" textAnchor="middle" fill="#173F5F" fontSize="9" fontFamily="JetBrains Mono, monospace">REST 1 s</text>

              {/* Mosquitto -> ESP8266 (exact broker path) */}
              <path d="M 387 190 L 387 254 L 960 254 L 960 236" stroke="#14202A" strokeWidth="2.4" fill="none" className="mg-flow-dash" />
              <polygon points="955,236 960,226 965,236" fill="#14202A" />
              <text x="674" y="247" textAnchor="middle" fill="#14202A" fontSize="9.4" fontWeight="700" fontFamily="JetBrains Mono, monospace">Mosquitto delivers cmd/risk (1 s) &amp; cmd/stop (retained) → ESP8266</text>

              {/* Node 4a: React Dashboard */}
              <rect x="866" y="32" width="190" height="82" rx="14" fill="#9FCBEF" stroke="#2A6F9A" strokeWidth="1.75" />
              <text x="961" y="61" textAnchor="middle" fill="#173F5F" fontSize="11" fontWeight="700" fontFamily="JetBrains Mono, monospace">CONTROL DASHBOARD</text>
              <text x="961" y="81" textAnchor="middle" fill="#14202A" fontSize="12.5" fontWeight="700" fontFamily="Urbanist, sans-serif">React · Vite UI</text>
              <text x="961" y="99" textAnchor="middle" fill="#173F5F" fontSize="9.5" fontFamily="JetBrains Mono, monospace">Status · E-Stop · Resume</text>

              {/* Node 4b: ESP8266 Vehicle Unit */}
              <rect x="866" y="144" width="190" height="82" rx="14" fill="#8FC6D6" stroke="#173F5F" strokeWidth="1.75" />
              <text x="961" y="173" textAnchor="middle" fill="#14202A" fontSize="11" fontWeight="700" fontFamily="JetBrains Mono, monospace">VEHICLE UNIT</text>
              <text x="961" y="193" textAnchor="middle" fill="#14202A" fontSize="12.5" fontWeight="700" fontFamily="Urbanist, sans-serif">ESP8266 NodeMCU</text>
              <text x="961" y="211" textAnchor="middle" fill="#173F5F" fontSize="9.5" fontFamily="JetBrains Mono, monospace">LEDs · Buzzer (local DANGER)</text>
            </svg>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs font-bold text-[#14202A]">
            <div className="oc-subpanel p-3 flex items-center gap-2">
              <Camera className="w-4 h-4 text-[#2A6F9A] shrink-0" aria-hidden="true" />
              <span>YOLOv8n node</span>
            </div>
            <div className="oc-subpanel p-3 flex items-center gap-2">
              <Radio className="w-4 h-4 text-[#173F5F] shrink-0" aria-hidden="true" />
              <span>HC-SR04 range</span>
            </div>
            <div className="oc-subpanel p-3 flex items-center gap-2">
              <Server className="w-4 h-4 text-[#2A6F9A] shrink-0" aria-hidden="true" />
              <span>Mosquitto ACL</span>
            </div>
            <div className="oc-subpanel p-3 flex items-center gap-2">
              <Cpu className="w-4 h-4 text-[#173F5F] shrink-0" aria-hidden="true" />
              <span>ESP8266 unit</span>
            </div>
            <div className="oc-subpanel p-3 flex items-center gap-2 col-span-2 sm:col-span-1">
              <Monitor className="w-4 h-4 text-[#2A6F9A] shrink-0" aria-hidden="true" />
              <span>Live console</span>
            </div>
          </div>
        </section>

        {/* 04: DETERMINISTIC STATE RULES */}
        <section className="space-y-4">
          <div className="font-mono-tabular text-[11px] font-bold tracking-widest uppercase text-[#2A6F9A]">
            04 · Safety State Rules
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {SAFETY_RULES.map(({ state, color, rule, Icon }) => (
              <div key={state} className={`rounded-[22px] border p-5 space-y-2 shadow-sm ${color}`}>
                <div className="flex items-center gap-2">
                  <Icon className="w-5 h-5 shrink-0" aria-hidden="true" />
                  <span className="text-xl font-extrabold tracking-wide">{state}</span>
                </div>
                <p className="text-xs leading-relaxed font-medium">{rule}</p>
              </div>
            ))}
          </div>
        </section>

        {/* HONEST PROTOTYPE LIMITS */}
        <section className="oc-panel p-5 sm:p-6 flex flex-col sm:flex-row gap-4 items-start">
          <div className="w-10 h-10 rounded-2xl bg-[#CFE3F5] flex items-center justify-center shrink-0">
            <Info className="w-5 h-5 text-[#173F5F]" aria-hidden="true" />
          </div>
          <div className="space-y-1.5 text-xs text-[#4A6072] leading-relaxed">
            <h3 className="font-mono-tabular font-bold uppercase tracking-wider text-[#173F5F]">
              Prototype Scope &amp; Known Limits
            </h3>
            <p>
              This is a tabletop prototype built to demonstrate fail-safe warning logic — it does{' '}
              <strong className="text-[#14202A]">not</strong> brake a vehicle, see through 3–5 m mine
              fog, or predict mechanical failures. Thresholds are demo-scaled; YOLOv8n is a
              general-purpose model (AGPL-3.0) not field-tested on real mine fog; and local traffic
              is not TLS-encrypted.
            </p>
            <p>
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
