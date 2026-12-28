import React from 'react';
import {
  AlertTriangle,
  ShieldAlert,
  ShieldCheck,
  Video,
  Compass,
  Scan,
  WifiOff,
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
  pauseMotion?: boolean;
}

export const HazardRadar: React.FC<HazardRadarProps> = ({ cvData, isStale = false, pauseMotion = false }) => {
  if (!cvData || isStale) {
    return (
      <div className="oc-panel overflow-hidden flex flex-col">
        <div className="px-5 py-3.5 border-b border-[#14202A]/10 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[#CFE3F5] flex items-center justify-center text-[#173F5F]">
              <Video className="w-4 h-4" aria-hidden="true" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#14202A] leading-tight">
                Hazard Radar
              </h3>
              <p className="text-[11px] text-[#4A6072] font-mono-tabular">Camera perception HUD</p>
            </div>
          </div>
          <span className="text-[10px] font-mono-tabular font-bold px-2.5 py-1 rounded-full bg-[#6B7280] text-white">
            OFFLINE
          </span>
        </div>

        <div className="p-4 flex-1 flex items-center justify-center">
          <div className="w-full rounded-[16px] bg-[#E8EEF3] border border-[#14202A]/10 py-14 px-6 text-center">
            <div className="w-11 h-11 rounded-2xl bg-[#6B7280]/15 text-[#4A6072] flex items-center justify-center mx-auto mb-3">
              <WifiOff className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="text-2xl font-extrabold font-urbanist tracking-wide uppercase text-[#14202A]">
              NO DATA
            </div>
            <p className="mt-1.5 text-xs font-mono-tabular text-[#4A6072]">
              {isStale ? 'Camera feed is stale or offline.' : 'No camera telemetry received yet.'}
            </p>
          </div>
        </div>
      </div>
    );
  }

  const activeCv: CVTelemetry = cvData;
  const isActuallyOffline = activeCv.pipeline_status === 'OFFLINE';
  const shouldSweep = !isActuallyOffline && !pauseMotion;

  const visScore = activeCv.visibility_score ?? 0;
  const visState = isActuallyOffline ? 'OFFLINE' : (activeCv.visibility_state || 'NO DATA');
  const riskState = isActuallyOffline ? 'OFFLINE' : (activeCv.risk_state || 'NO DATA');
  const objects = (!isActuallyOffline && activeCv.objects) ? activeCv.objects : [];
  const hasLowVisReason = activeCv.reason_codes?.some(
    (c) => c.includes('VISIBILITY') || c.includes('FOG') || c.includes('DUST')
  );

  let advisoryText = 'PROCEED: Haul route clear under nominal visual conditions.';
  let advisoryBg = 'bg-[#15803D]/12 border-[#15803D]/35 text-[#14202A]';
  let advisoryIcon = <ShieldCheck className="w-5 h-5 text-[#15803D] shrink-0" aria-hidden="true" />;

  if (riskState === 'DANGER' || riskState === 'CRITICAL') {
    advisoryText = 'EMERGENCY_STOP: Immediate collision hazard or zero visibility. Clear lane immediately.';
    advisoryBg = 'bg-[#DC2626]/12 border-[#DC2626]/40 text-[#14202A]';
    advisoryIcon = <ShieldAlert className="w-5 h-5 text-[#DC2626] shrink-0" aria-hidden="true" />;
  } else if (riskState === 'CAUTION') {
    advisoryText = 'REDUCE_SPEED: Low visibility or object ahead. Slow down and stay alert.';
    advisoryBg = 'bg-[#F59E0B]/20 border-[#F59E0B]/60 text-[#14202A]';
    advisoryIcon = <AlertTriangle className="w-5 h-5 text-[#14202A] shrink-0" aria-hidden="true" />;
  }

  const fogOpacity = Math.max(0, Math.min(0.88, (1.0 - visScore) * 0.92));

  return (
    <div className={`oc-panel overflow-hidden flex flex-col ${pauseMotion ? '' : 'mg-enter'}`}>
      {/* Header */}
      <div className="px-5 py-3.5 border-b border-[#14202A]/10 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-[#CFE3F5] flex items-center justify-center text-[#173F5F]">
            <Video className="w-4 h-4" aria-hidden="true" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-[#14202A] leading-tight">Hazard Radar</h3>
            <p className="text-[11px] text-[#4A6072] font-mono-tabular">
              {activeCv.device_id} · YOLOv8n · Seq #{activeCv.sequence_no}
            </p>
          </div>
        </div>

        <span
          className={`text-[10px] font-mono-tabular font-bold px-2.5 py-1 rounded-full ${
            activeCv.pipeline_status === 'LIVE'
              ? 'bg-[#15803D] text-white'
              : activeCv.pipeline_status === 'SIMULATED'
              ? 'bg-[#2A6F9A] text-white'
              : 'bg-[#6B7280] text-white'
          }`}
        >
          {activeCv.pipeline_status}
        </span>
      </div>

      {/* Camera Viewport */}
      <div className="p-3.5">
        <div className="relative h-60 sm:h-64 rounded-[16px] bg-[#101C26] overflow-hidden flex items-center justify-center border border-[#14202A]/15 select-none">
          {activeCv.pipeline_status !== 'OFFLINE' && activeCv.pipeline_status !== 'DEGRADED' && (
            <img
              src={
                typeof window !== 'undefined' && window.location.hostname
                  ? `http://${window.location.hostname}:8001/video_feed`
                  : 'http://localhost:8001/video_feed'
              }
              alt="Live Camera Feed"
              className="absolute inset-0 w-full h-full object-contain pointer-events-none z-0"
              onError={(e) => {
                e.currentTarget.style.display = 'none';
              }}
            />
          )}

          {/* Subtle Ocean horizon dot grid */}
          <div className="absolute inset-0 opacity-20 pointer-events-none z-0 bg-[radial-gradient(#9FCBEF_1px,transparent_1px)] [background-size:16px_16px]" />

          {/* Atmospheric Fog Layer */}
          <div
            className="absolute inset-0 bg-gradient-to-t from-[#101C26] via-[#3A5368] to-[#CFE3F5]/40 pointer-events-none transition-opacity duration-300"
            style={{ opacity: fogOpacity }}
          />

          {/* Proximity Arcs + Radar Sweep Cone */}
          <svg className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 400 200" aria-hidden="true">
            <defs>
              <linearGradient id="ocSweepGrad" x1="0" y1="0" x2="1" y2="1">
                <stop
                  offset="0%"
                  stopColor={riskState === 'DANGER' ? '#DC2626' : riskState === 'CAUTION' ? '#F59E0B' : '#9FDCE0'}
                  stopOpacity="0.42"
                />
                <stop
                  offset="100%"
                  stopColor={riskState === 'DANGER' ? '#DC2626' : riskState === 'CAUTION' ? '#F59E0B' : '#9FDCE0'}
                  stopOpacity="0.02"
                />
              </linearGradient>
            </defs>
            {shouldSweep && (
              <g className="mg-radar-sweep">
                <path d="M 200 200 L 145 14 A 194 194 0 0 1 200 6 Z" fill="url(#ocSweepGrad)" />
                <line
                  x1="200"
                  y1="200"
                  x2="200"
                  y2="6"
                  stroke={riskState === 'DANGER' ? '#f87171' : riskState === 'CAUTION' ? '#F59E0B' : '#9FDCE0'}
                  strokeWidth="1.5"
                  strokeOpacity="0.8"
                />
              </g>
            )}
            <g opacity="0.42">
              <ellipse cx="200" cy="200" rx="180" ry="140" fill="none" stroke="#9FCBEF" strokeWidth="1" strokeDasharray="4 4" />
              <ellipse cx="200" cy="200" rx="120" ry="90" fill="none" stroke="#F59E0B" strokeWidth="1" strokeDasharray="4 4" />
              <ellipse cx="200" cy="200" rx="60" ry="45" fill="none" stroke="#DC2626" strokeWidth="1.5" strokeDasharray="3 3" />
              <text x="206" y="65" fill="#CFE3F5" fontSize="8" fontFamily="monospace">FAR ZONE</text>
              <text x="206" y="115" fill="#F59E0B" fontSize="8" fontFamily="monospace">MEDIUM</text>
              <text x="206" y="160" fill="#f87171" fontSize="8" fontFamily="monospace">CLOSE</text>
            </g>
          </svg>

          {/* Vehicle origin */}
          <div className="absolute bottom-2 flex flex-col items-center z-20">
            <div className="w-0 h-0 border-l-[7px] border-l-transparent border-r-[7px] border-r-transparent border-b-[12px] border-b-[#9FDCE0]" />
            <span className="text-[9px] font-mono-tabular text-[#CFE3F5] font-bold tracking-wider mt-0.5 bg-[#14202A]/85 px-2 py-0.5 rounded-full">
              VEHICLE HEAD
            </span>
          </div>

          {/* Top-left overlay */}
          <div className="absolute top-2.5 left-2.5 z-20 bg-[#14202A]/85 backdrop-blur-sm px-2.5 py-1 rounded-full text-[10px] font-mono-tabular border border-white/15 text-[#E4EBF0] flex items-center gap-1.5">
            <Scan className="w-3 h-3 text-[#9FDCE0]" aria-hidden="true" />
            <span>{activeCv.pipeline_status} · {activeCv.device_id}</span>
          </div>

          {/* Top-right status */}
          <div
            className={`absolute top-2.5 right-2.5 z-20 px-2.5 py-1 rounded-full text-[10px] font-mono-tabular font-bold uppercase ${
              riskState === 'SAFE'
                ? 'bg-[#15803D] text-white'
                : riskState === 'CAUTION'
                ? 'bg-[#F59E0B] text-[#14202A]'
                : riskState === 'DANGER'
                ? 'bg-[#DC2626] text-white'
                : 'bg-[#6B7280] text-white'
            }`}
          >
            {riskState}
          </div>

          {/* Low visibility warning chip */}
          {(visScore < 0.6 || hasLowVisReason) && (
            <div className="absolute top-10 z-20 px-3 py-1 rounded-full bg-[#F59E0B] text-[#14202A] font-mono-tabular text-[10px] font-bold flex items-center gap-1.5 shadow-lg">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Visibility: {visState} ({(visScore * 100).toFixed(0)}%)</span>
            </div>
          )}

          {/* Detected objects */}
          {objects.length > 0 ? (
            objects.map((obj, i) => {
              const isClose = obj.proximity === 'CLOSE';
              const isMed = obj.proximity === 'MEDIUM';
              const boxColor = isClose
                ? 'border-[#DC2626] bg-[#DC2626]/20 text-white'
                : isMed
                ? 'border-[#F59E0B] bg-[#F59E0B]/20 text-[#14202A]'
                : 'border-[#15803D] bg-[#15803D]/20 text-white';

              const b = obj.bbox || [100, 100, 200, 200];
              const left = Math.min(80, Math.max(5, (b[0] / 500) * 100));
              const top = Math.min(60, Math.max(10, (b[1] / 500) * 100));
              const width = Math.min(60, Math.max(22, ((b[2] - b[0]) / 500) * 100));
              const height = Math.min(50, Math.max(25, ((b[3] - b[1]) / 500) * 100));

              return (
                <div
                  key={i}
                  className={`absolute border-2 rounded-lg flex flex-col justify-between p-1.5 shadow-xl z-10 ${boxColor}`}
                  style={{ left: `${left}%`, top: `${top}%`, width: `${width}%`, height: `${height}%` }}
                >
                  <div className="flex items-center justify-between text-[10px] font-mono-tabular font-bold bg-[#14202A]/90 text-white px-1.5 py-0.5 rounded">
                    <span className="uppercase">{obj.class}</span>
                    <span className="text-[#9FDCE0]">{(obj.confidence * 100).toFixed(0)}%</span>
                  </div>
                  <div className="text-[9px] font-mono-tabular font-bold uppercase text-right bg-[#14202A]/85 text-white px-1 rounded mt-auto">
                    {obj.proximity}
                  </div>
                </div>
              );
            })
          ) : (
            <div className="z-10 flex flex-col items-center justify-center p-3.5 rounded-2xl bg-[#14202A]/80 border border-white/15 backdrop-blur-md text-center max-w-xs mx-4">
              <div className="flex items-center gap-2 text-white font-mono-tabular text-xs font-bold uppercase">
                <ShieldCheck className="w-4 h-4 text-[#9FDCE0] shrink-0" aria-hidden="true" />
                <span>No objects detected</span>
              </div>
              <p className="text-[11px] text-[#CFE3F5] mt-1">
                Optical contrast reading: {(visScore * 100).toFixed(0)}% ({visState})
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Visibility Bar + Advisory */}
      <div className="px-4 pb-4 space-y-3">
        <div>
          <div className="flex justify-between items-center text-xs mb-1.5">
            <span className="text-[#4A6072] font-semibold flex items-center gap-1.5">
              <Compass className="w-3.5 h-3.5 text-[#2A6F9A]" aria-hidden="true" />
              <span>Optical Visibility Index</span>
            </span>
            <span className="font-mono-tabular font-bold text-[#14202A]">
              {(visScore * 100).toFixed(0)}% ({visState})
            </span>
          </div>
          <div className="w-full bg-[#14202A]/10 h-2.5 rounded-full overflow-hidden">
            <div
              className={`h-full mg-value-transition rounded-full ${
                visScore >= 0.6 ? 'bg-[#15803D]' : visScore >= 0.3 ? 'bg-[#F59E0B]' : 'bg-[#DC2626]'
              }`}
              style={{ width: `${Math.min(100, Math.max(0, visScore * 100))}%` }}
            />
          </div>
        </div>

        <div className={`p-3 rounded-[14px] border flex items-start gap-2.5 ${advisoryBg}`}>
          {advisoryIcon}
          <div className="text-xs">
            <div className="font-bold uppercase tracking-wide text-[11px]">Camera Advisory</div>
            <div className="mt-0.5 leading-relaxed font-medium">{advisoryText}</div>
          </div>
        </div>

        {activeCv.reason_codes && activeCv.reason_codes.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {activeCv.reason_codes.map((code, idx) => (
              <span
                key={idx}
                className="inline-flex items-center gap-1 px-2.5 py-0.5 bg-[#F59E0B]/20 border border-[#F59E0B]/50 text-[#14202A] font-mono-tabular text-[11px] font-semibold rounded-full"
              >
                <AlertTriangle className="w-3 h-3 shrink-0" aria-hidden="true" />
                <span>{code}</span>
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
