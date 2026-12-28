import React from 'react';
import {
  Eye,
  AlertTriangle,
  ShieldAlert,
  ShieldCheck,
  Video,
  Compass,
  Radio,
  Scan,
  Sparkles,
} from 'lucide-react';

export interface CVObject {
  class: string;
  confidence: number;
  bbox: number[]; // [x1, y1, x2, y2]
  proximity?: string;
}

export interface CVTelemetry {
  device_id: string;
  timestamp_ms: number;
  sequence_no: number;
  pipeline_status: string;
  visibility_score: number | null;
  visibility_state: string | null;
  risk_state: string;
  reason_codes: string[] | null;
  objects: CVObject[] | null;
}

interface HazardRadarProps {
  cvData: CVTelemetry | null;
  isStale?: boolean;
}

export const HazardRadar: React.FC<HazardRadarProps> = ({ cvData, isStale = false }) => {
  if (!cvData || isStale) {
    return (
      <div className="mg-panel rounded-xl overflow-hidden shadow-lg mg-enter">
        <div className="bg-[#0d131a] px-4 py-2.5 border-b border-[#24303e] flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <Video className="w-4 h-4 text-[#8fa0b3]" aria-hidden="true" />
            <span className="text-[11px] font-mono-tabular font-bold text-[#8fa0b3] tracking-wider uppercase">
              Camera Perception &amp; Hazard Radar
            </span>
          </div>
          <span className="text-[10px] font-mono-tabular font-bold px-2 py-0.5 rounded bg-gray-700/70 text-gray-200 border border-gray-500/50">
            OFFLINE
          </span>
        </div>
        <div className="p-10 text-center bg-[#0f151d]">
          <div className="text-2xl font-black font-mono-tabular tracking-wider uppercase text-gray-200">NO DATA</div>
          <p className="mt-2 text-xs font-mono-tabular text-gray-400">
            {isStale ? 'Camera feed is stale or offline.' : 'No camera telemetry received yet.'}
          </p>
        </div>
      </div>
    );
  }

  const activeCv: CVTelemetry = cvData;
  const isActuallyOffline = activeCv.pipeline_status === 'OFFLINE';

  const visScore = activeCv.visibility_score ?? 0;
  const visState = isActuallyOffline ? 'OFFLINE' : (activeCv.visibility_state || 'NO DATA');
  const riskState = isActuallyOffline ? 'OFFLINE' : (activeCv.risk_state || 'NO DATA');
  const objects = (!isActuallyOffline && activeCv.objects) ? activeCv.objects : [];
  const hasLowVisReason = activeCv.reason_codes?.some(
    (c) => c.includes('VISIBILITY') || c.includes('FOG') || c.includes('DUST')
  );

  // Determine tactical operational advisory based on risk state
  let advisoryText = 'PROCEED: Haul route clear under nominal visual conditions. Continue normal transport velocity.';
  let advisoryBg = 'bg-emerald-950/80 border-emerald-600 text-emerald-300';
  let advisoryIcon = <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0" />;

  if (riskState === 'DANGER' || riskState === 'CRITICAL') {
    advisoryText = 'EMERGENCY_STOP: Immediate collision hazard or zero visibility. Clear lane immediately.';
    advisoryBg = 'bg-red-950/90 border-red-500/80 text-red-100';
    advisoryIcon = <ShieldAlert className="w-5 h-5 text-red-400 shrink-0" aria-hidden="true" />;
  } else if (riskState === 'CAUTION') {
    advisoryText = 'REDUCE_SPEED: Low visibility or object ahead. Slow down and stay alert.';
    advisoryBg = 'bg-amber-950/90 border-amber-500/80 text-amber-100';
    advisoryIcon = <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0" aria-hidden="true" />;
  }

  // Atmospheric fog simulation opacity based on visibility score (0.0 = total blindness, 1.0 = clear)
  const fogOpacity = Math.max(0, Math.min(0.88, (1.0 - visScore) * 0.92));

  return (
    <div className="mg-panel rounded-xl overflow-hidden flex flex-col shadow-lg mg-enter">
      {/* Viewport Header */}
      <div className="bg-[#0d131a] px-4 py-2.5 border-b border-[#24303e] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-center space-x-2.5">
          <div className="p-1.5 rounded-md bg-cyan-500/10 border border-cyan-500/30 text-cyan-400">
            <Video className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <span className="text-xs font-bold text-slate-100 tracking-wider uppercase">
                Mine Vehicle Edge Perception HUD
              </span>
              {activeCv.pipeline_status === 'SIMULATED' && (
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30 font-semibold uppercase">
                  Simulated Feed
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center space-x-2 text-[11px] font-mono">
          <span className="flex items-center space-x-1.5 text-emerald-400 bg-emerald-950/60 border border-emerald-800/80 px-2 py-0.5 rounded-full">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
            <span>AI Edge Active</span>
          </span>
          <span className="text-slate-600">|</span>
          <span className="text-slate-400">Seq: #{activeCv.sequence_no}</span>
        </div>
      </div>

      {/* Camera Viewport with Radar HUD & Hazard Bounding Box Overlays */}
      <div className="relative h-64 sm:h-72 bg-slate-950 overflow-hidden flex items-center justify-center border-b border-slate-800 select-none">
        {/* LIVE CAMERA FEED */}
        {activeCv.pipeline_status !== 'OFFLINE' && activeCv.pipeline_status !== 'DEGRADED' && (
          <img 
            src={typeof window !== 'undefined' && window.location.hostname ? `http://${window.location.hostname}:8001/video_feed` : 'http://localhost:8001/video_feed'}
            alt="Live Camera Feed" 
            className="absolute inset-0 w-full h-full object-contain pointer-events-none z-0" 
            onError={(e) => { e.currentTarget.style.display = 'none'; }}
          />
        )}

        {/* Synthetic Mining Environment / Grid Horizon */}
        <div className="absolute inset-0 opacity-20 pointer-events-none z-0 bg-[radial-gradient(#38bdf8_1px,transparent_1px)] [background-size:16px_16px]" />

        {/* Atmospheric Fog / Dust Plume Simulation Layer */}
        <div
          className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-700 to-amber-100/30 pointer-events-none transition-opacity duration-300"
          style={{ opacity: fogOpacity }}
        />

        {/* Proximity Distance Arc Guidelines + Custom SVG Radar Sweep Cone */}
        <svg className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 400 200" aria-hidden="true">
          <defs>
            <linearGradient id="mgSweepGrad" x1="0" y1="0" x2="1" y2="1">
              <stop
                offset="0%"
                stopColor={riskState === 'DANGER' ? '#ef4444' : riskState === 'CAUTION' ? '#f59e0b' : '#10b981'}
                stopOpacity="0.38"
              />
              <stop
                offset="100%"
                stopColor={riskState === 'DANGER' ? '#ef4444' : riskState === 'CAUTION' ? '#f59e0b' : '#10b981'}
                stopOpacity="0.02"
              />
            </linearGradient>
          </defs>
          {!isActuallyOffline && (
            <g className="mg-radar-sweep">
              <path d="M 200 200 L 145 14 A 194 194 0 0 1 200 6 Z" fill="url(#mgSweepGrad)" />
              <line
                x1="200"
                y1="200"
                x2="200"
                y2="6"
                stroke={riskState === 'DANGER' ? '#f87171' : riskState === 'CAUTION' ? '#fbbf24' : '#34d399'}
                strokeWidth="1.5"
                strokeOpacity="0.7"
              />
            </g>
          )}
          <g opacity="0.35">
            <ellipse cx="200" cy="200" rx="180" ry="140" fill="none" stroke="#22c55e" strokeWidth="1" strokeDasharray="4 4" />
            <ellipse cx="200" cy="200" rx="120" ry="90" fill="none" stroke="#eab308" strokeWidth="1" strokeDasharray="4 4" />
            <ellipse cx="200" cy="200" rx="60" ry="45" fill="none" stroke="#ef4444" strokeWidth="1.5" strokeDasharray="3 3" />
            <text x="205" y="65" fill="#22c55e" fontSize="8" fontFamily="monospace">FAR ZONE (&gt;40m)</text>
            <text x="205" y="115" fill="#eab308" fontSize="8" fontFamily="monospace">MEDIUM ZONE (15-40m)</text>
            <text x="205" y="160" fill="#ef4444" fontSize="8" fontFamily="monospace">CRITICAL CLOSE (&lt;15m)</text>
          </g>
        </svg>

        {/* Vehicle Origin / Direction */}
        <div className="absolute bottom-2 flex flex-col items-center z-20">
          <div className="w-0 h-0 border-l-[8px] border-l-transparent border-r-[8px] border-r-transparent border-b-[14px] border-b-cyan-400" />
          <span className="text-[9px] font-mono text-cyan-400 font-bold tracking-wider mt-0.5 bg-slate-950/80 px-1.5 py-0.5 rounded border border-cyan-500/30">
            HAUL VEHICLE HEAD
          </span>
        </div>

        {/* Top-Left Telemetry Overlay Badge */}
        <div className={`absolute top-2 left-2 z-20 bg-[#0b0f14]/85 backdrop-blur-sm px-2.5 py-1 rounded text-[10px] font-mono-tabular border flex items-center space-x-1.5 
          ${activeCv.pipeline_status === 'LIVE' ? 'border-emerald-600/50 text-emerald-300' : 
            activeCv.pipeline_status === 'OFFLINE' ? 'border-red-600/50 text-red-300' : 'border-[#24303e] text-slate-300'}`}>
          <Scan className={`w-3 h-3 ${activeCv.pipeline_status === 'LIVE' ? 'text-emerald-400' : activeCv.pipeline_status === 'OFFLINE' ? 'text-red-400' : 'text-cyan-400'}`} aria-hidden="true" />
          <span>{activeCv.pipeline_status} · {activeCv.device_id} · YOLOv8n</span>
        </div>

        {/* Top-Right FOV & State Badge */}
        <div className="absolute top-2 right-2 z-20 bg-slate-950/80 backdrop-blur-sm px-2.5 py-1 rounded text-[10px] font-mono border border-slate-800 flex items-center space-x-1.5">
          <span className="text-slate-400">STATUS:</span>
          <span className={`font-bold uppercase ${
            riskState === 'SAFE'
              ? 'text-emerald-400'
              : riskState === 'CAUTION'
              ? 'text-amber-400'
              : 'text-rose-400'
          }`}>
            {riskState}
          </span>
        </div>

        {/* Atmospheric Warning Banner Overlay (If Visibility < 60%) */}
        {(visScore < 0.6 || hasLowVisReason) && (
          <div className="absolute top-10 z-20 px-3 py-1 rounded-full bg-amber-950/90 border border-amber-600/80 text-amber-200 font-mono text-[10px] sm:text-[11px] flex items-center space-x-1.5 shadow-lg backdrop-blur-md animate-fade-in">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span>Atmospheric Hazard: {visState} ({(visScore * 100).toFixed(0)}% Visibility)</span>
          </div>
        )}

        {/* Detected Obstacles / Bounding Box Rendering */}
        {objects.length > 0 ? (
          objects.map((obj, i) => {
            const isClose = obj.proximity === 'CLOSE';
            const isMed = obj.proximity === 'MEDIUM';
            const boxColor = isClose
              ? 'border-red-500 bg-red-500/20 text-red-300 ring-2 ring-red-500/50 animate-pulse'
              : isMed
              ? 'border-amber-500 bg-amber-500/20 text-amber-300 ring-1 ring-amber-500/40'
              : 'border-emerald-500 bg-emerald-500/20 text-emerald-300';

            // Map bbox [x1, y1, x2, y2] to percentage relative coordinates (calibrated for 500x500 space)
            const b = obj.bbox || [100, 100, 200, 200];
            const left = Math.min(80, Math.max(5, (b[0] / 500) * 100));
            const top = Math.min(60, Math.max(10, (b[1] / 500) * 100));
            const width = Math.min(60, Math.max(22, ((b[2] - b[0]) / 500) * 100));
            const height = Math.min(50, Math.max(25, ((b[3] - b[1]) / 500) * 100));

            return (
              <div
                key={i}
                className={`absolute border-2 rounded flex flex-col justify-between p-1.5 shadow-xl backdrop-blur-xs z-10 ${boxColor}`}
                style={{
                  left: `${left}%`,
                  top: `${top}%`,
                  width: `${width}%`,
                  height: `${height}%`,
                }}
              >
                <div className="flex items-center justify-between text-[10px] font-mono font-bold bg-slate-950/90 px-1.5 py-0.5 rounded border border-slate-700">
                  <span className="uppercase text-white tracking-wide">{obj.class}</span>
                  <span className="text-cyan-300">{(obj.confidence * 100).toFixed(0)}% Conf</span>
                </div>
                <div className="text-[9px] font-mono font-black tracking-wider uppercase text-right bg-slate-950/80 px-1 rounded mt-auto">
                  {obj.proximity} ZONE
                </div>
              </div>
            );
          })
        ) : (
          /* SAFE Baseline / No Hazards Detected View (Convincing all-clear HUD) */
          <div className="z-10 flex flex-col items-center justify-center p-3.5 rounded-xl bg-slate-950/80 border border-emerald-500/40 backdrop-blur-md shadow-2xl space-y-1.5 animate-fade-in text-center max-w-xs mx-4">
            <div className="flex items-center space-x-2 text-emerald-400 font-mono text-xs font-bold uppercase tracking-wider">
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>Haul Route Clear • Zero Hazards</span>
            </div>
            <p className="text-[10px] font-mono text-slate-400 leading-relaxed">
              Continuous 360° edge perception active. Optical contrast optimal ({(visScore * 100).toFixed(0)}% visibility).
            </p>
            <span className="text-[9px] font-mono text-emerald-400/80 bg-emerald-950/70 border border-emerald-800/80 px-2 py-0.5 rounded">
              PERCEPTION ENVELOPE SAFE
            </span>
          </div>
        )}

        {/* Range & Field of View Watermark */}
        <div className="absolute bottom-2 right-2 z-20 text-[9px] font-mono text-slate-500 bg-slate-950/80 px-2 py-0.5 rounded border border-slate-850">
          RANGE: 50m • FOV: 110°
        </div>
      </div>

      {/* Atmospheric Visibility & Hazard Details Bar */}
      <div className="p-4 space-y-4 bg-[#111821]">
        {/* Visibility Score Bar */}
        <div>
          <div className="flex justify-between items-center text-xs mb-1.5">
            <span className="text-slate-400 font-semibold flex items-center space-x-1.5">
              <Compass className="w-3.5 h-3.5 text-cyan-400" />
              <span>Atmospheric Visibility Index (Optical Contrast)</span>
            </span>
            <span className="font-mono font-bold text-slate-200">
              {(visScore * 100).toFixed(0)}% ({visState})
            </span>
          </div>
          <div className="w-full bg-[#1f2937] h-2.5 rounded-full overflow-hidden flex">
            <div
              className={`h-full mg-value-transition rounded-full ${
                visScore >= 0.6
                  ? 'bg-emerald-500'
                  : visScore >= 0.3
                  ? 'bg-amber-500'
                  : 'bg-red-500'
              }`}
              style={{ width: `${Math.min(100, Math.max(0, visScore * 100))}%` }}
            />
          </div>
          <div className="flex justify-between text-[10px] font-mono text-slate-500 mt-1">
            <span>0% (Blinding Dust / Fog)</span>
            <span>30% Caution</span>
            <span>60% Clear Threshold</span>
            <span>100% (Optimal)</span>
          </div>
        </div>

        {/* Operational Safety Advisory Banner */}
        <div className={`p-3 rounded-lg border flex items-start space-x-3 transition-colors duration-300 ${advisoryBg}`}>
          {advisoryIcon}
          <div className="text-xs">
            <div className="font-bold tracking-wide uppercase">Operational Tactical Advisory</div>
            <div className="mt-0.5 leading-relaxed font-medium">{advisoryText}</div>
          </div>
        </div>

        {/* Reason Codes Badges */}
        {activeCv.reason_codes && activeCv.reason_codes.length > 0 && (
          <div>
            <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-1.5">
              Triggered Perception Reason Codes:
            </div>
            <div className="flex flex-wrap gap-1.5">
              {activeCv.reason_codes.map((code, idx) => (
                <span
                  key={idx}
                  className="inline-flex items-center gap-1 px-2 py-0.5 bg-[#161f2b] border border-amber-500/40 text-amber-300 font-mono-tabular text-[11px] rounded"
                >
                  <AlertTriangle className="w-3 h-3 shrink-0" aria-hidden="true" />
                  <span>{code}</span>
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
