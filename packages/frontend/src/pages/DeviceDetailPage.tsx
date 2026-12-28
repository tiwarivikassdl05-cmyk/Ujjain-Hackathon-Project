import React, { useEffect, useState, useCallback, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Activity,
  Eye,
  ShieldCheck,
  ShieldAlert,
  Camera,
  AlertTriangle,
  WifiOff,
  RefreshCw,
  MapPin,
  Cpu,
  Clock,
} from 'lucide-react';
import api from '../api/axios_client';
import { ContourBackdrop } from '../components/ContourBackdrop';
import { MineGuardMark } from '../components/MineGuardMark';

interface CVObject {
  class: string;
  confidence: number;
  bbox: number[];
  proximity?: string;
}

interface CVTelemetry {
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

interface Device {
  device_id: string;
  name: string;
  location?: string;
  state?: string;
  online: boolean;
  last_seen_at?: number;
}

interface Alert {
  alert_id: string;
  device_id: string;
  severity: string;
  type: string;
  message: string;
  status: string;
  created_at_ms?: number;
}

type RiskKind = 'SAFE' | 'CAUTION' | 'DANGER' | 'NO DATA';

const RISK_STYLE: Record<RiskKind, { bg: string; badge: string; label: string; Icon: React.FC<{ className?: string }> }> = {
  SAFE: {
    bg: 'bg-emerald-600 border-emerald-400/60',
    badge: 'bg-emerald-950/80 text-emerald-200 border-emerald-600/60',
    label: 'Path clear on latest camera frame',
    Icon: ShieldCheck,
  },
  CAUTION: {
    bg: 'bg-amber-600 border-amber-300/60',
    badge: 'bg-amber-950/80 text-amber-200 border-amber-600/60',
    label: 'Reduced visibility or medium-distance object',
    Icon: AlertTriangle,
  },
  DANGER: {
    bg: 'bg-red-600 border-red-300/70 mg-danger-pulse',
    badge: 'bg-red-950/80 text-red-200 border-red-600/70',
    label: 'Immediate hazard reported on camera frame',
    Icon: ShieldAlert,
  },
  'NO DATA': {
    bg: 'bg-gray-600 border-gray-400/50',
    badge: 'bg-gray-800 text-gray-200 border-gray-600',
    label: 'No recent camera telemetry received',
    Icon: WifiOff,
  },
};

export const DeviceDetailPage: React.FC = () => {
  const { deviceId } = useParams<{ deviceId: string }>();
  const navigate = useNavigate();
  const [device, setDevice] = useState<Device | null>(null);
  const [latestCv, setLatestCv] = useState<CVTelemetry | null>(null);
  const [cvMissing, setCvMissing] = useState<boolean>(false);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [lastRefreshed, setLastRefreshed] = useState<Date | null>(null);
  const [nowMonoMs, setNowMonoMs] = useState<number>(() => performance.now());
  const lastFrameKeyRef = useRef<string | null>(null);
  const lastFrameReceivedMonoRef = useRef<number | null>(null);

  // Matches backend STALE_S = 3.0 in packages/backend/app/services/safety.py
  const CV_STALE_S = 3.0;

  const fetchData = useCallback(async () => {
    if (!deviceId) {
      setError('No device ID provided.');
      setLoading(false);
      return;
    }
    try {
      const devRes = await api.get(`/devices/${deviceId}`);
      setDevice(devRes.data);

      try {
        const cvRes = await api.get(`/devices/${deviceId}/cv/latest`);
        const frame: CVTelemetry = cvRes.data;
        const frameKey = `${frame.sequence_no}:${frame.timestamp_ms}`;
        if (frameKey !== lastFrameKeyRef.current) {
          lastFrameKeyRef.current = frameKey;
          lastFrameReceivedMonoRef.current = performance.now();
          setNowMonoMs(lastFrameReceivedMonoRef.current);
        }
        setLatestCv(frame);
        setCvMissing(false);
      } catch {
        setLatestCv(null);
        setCvMissing(true);
        lastFrameKeyRef.current = null;
        lastFrameReceivedMonoRef.current = null;
      }

      try {
        const alertRes = await api.get('/alerts');
        const activeAlerts = (alertRes.data.alerts || []).filter(
          (a: Alert) => a.device_id === deviceId && (a.status === 'ACTIVE' || a.status === 'ACKNOWLEDGED')
        );
        setAlerts(activeAlerts);
      } catch {
        setAlerts([]);
      }

      setError(null);
      setLastRefreshed(new Date());
    } catch (err) {
      console.error('Failed to load device details:', err);
      setError('Device not found or backend unavailable.');
      setDevice(null);
      setLatestCv(null);
      lastFrameKeyRef.current = null;
      lastFrameReceivedMonoRef.current = null;
    } finally {
      setLoading(false);
    }
  }, [deviceId]);

  useEffect(() => {
    setLoading(true);
    fetchData();
    const interval = setInterval(fetchData, 2000);
    return () => clearInterval(interval);
  }, [fetchData]);

  // Independent staleness timer: updates even if network polling stops or hangs
  useEffect(() => {
    const tick = window.setInterval(() => {
      setNowMonoMs(performance.now());
    }, 500);
    return () => window.clearInterval(tick);
  }, []);

  if (loading) {
    return (
      <div className="relative min-h-screen bg-[#0b0f14] text-[#eef2f6] px-4 md:px-6 py-8">
        <ContourBackdrop />
        <div className="relative z-10 max-w-6xl mx-auto space-y-4">
          <div className="mg-panel rounded-xl p-6 flex items-center gap-4">
            <div className="w-10 h-10 rounded-lg bg-[#161f2b] border border-[#2F6BFF]/40 flex items-center justify-center shrink-0">
              <RefreshCw className="w-5 h-5 text-[#22D3EE] motion-safe:animate-spin" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-white">Loading device telemetry</h1>
              <p className="text-xs font-mono-tabular text-[#8fa0b3]">
                Requesting /api/v1/devices/{deviceId || '--'} ...
              </p>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="mg-panel rounded-xl p-5 h-24 motion-safe:animate-pulse" />
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (error || !device) {
    return (
      <div className="relative min-h-screen bg-[#0b0f14] text-[#eef2f6] px-4 md:px-6 py-8">
        <ContourBackdrop />
        <div className="relative z-10 max-w-3xl mx-auto space-y-4 mg-page-enter">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="inline-flex items-center gap-2 text-xs font-mono-tabular text-[#22D3EE] hover:text-white px-3 py-1.5 rounded-lg bg-[#111821] border border-[#24303e] hover:border-[#2F6BFF]/60 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Back to Dashboard</span>
          </button>

          <div
            role="alert"
            className="bg-red-950/70 border border-red-600/70 rounded-2xl p-6 text-red-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          >
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 rounded-xl bg-red-900/60 border border-red-500/60 flex items-center justify-center shrink-0">
                <WifiOff className="w-6 h-6 text-red-200" aria-hidden="true" />
              </div>
              <div>
                <h1 className="text-xl font-bold text-white">NO DATA — Device Unavailable</h1>
                <p className="text-sm text-red-200 mt-1">{error || 'Device record could not be loaded.'}</p>
                <p className="text-xs font-mono-tabular text-red-300/80 mt-2">
                  Target ID: {deviceId || 'unknown'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={fetchData}
              className="px-4 py-2 rounded-lg bg-[#2F6BFF] hover:bg-[#2558d6] text-white text-xs font-bold uppercase tracking-wider inline-flex items-center gap-2 shrink-0 transition-colors"
            >
              <RefreshCw className="w-4 h-4" aria-hidden="true" />
              <span>Retry</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Clock-skew-safe staleness:
  // 1) Monotonic elapsed time since this unique frame first arrived (immune to TZ/wall-clock jumps and stalled polling)
  // 2) Wall-clock UTC epoch age catches frames already old before the page opened
  // If remote timestamp is significantly in the future (< -CV_STALE_S), flag clock skew and rely on monotonic elapsed time.
  const rawClockAgeSec = latestCv ? (Date.now() - latestCv.timestamp_ms) / 1000 : null;
  const clockSkewed = rawClockAgeSec !== null && rawClockAgeSec < -CV_STALE_S;
  const monoAgeSec =
    latestCv && lastFrameReceivedMonoRef.current !== null
      ? Math.max(0, (nowMonoMs - lastFrameReceivedMonoRef.current) / 1000)
      : null;
  const effectiveAgeSec =
    monoAgeSec === null
      ? null
      : !clockSkewed && rawClockAgeSec !== null
      ? Math.max(monoAgeSec, rawClockAgeSec)
      : monoAgeSec;
  const isStale = !latestCv || cvMissing || effectiveAgeSec === null || effectiveAgeSec > CV_STALE_S;
  const ageSec = effectiveAgeSec;
  const pipelineStatus = !device.online
    ? 'OFFLINE'
    : isStale
    ? 'NO DATA'
    : latestCv.pipeline_status || 'NO DATA';

  const normalizedRisk: RiskKind =
    isStale || !device.online || !latestCv?.risk_state
      ? 'NO DATA'
      : latestCv.risk_state === 'DANGER'
      ? 'DANGER'
      : latestCv.risk_state === 'CAUTION'
      ? 'CAUTION'
      : latestCv.risk_state === 'SAFE'
      ? 'SAFE'
      : 'NO DATA';

  const riskMeta = RISK_STYLE[normalizedRisk];
  const RiskIcon = riskMeta.Icon;

  const visScore = !isStale && device.online && typeof latestCv?.visibility_score === 'number'
    ? latestCv.visibility_score
    : null;
  const visState = !isStale && device.online && latestCv?.visibility_state
    ? latestCv.visibility_state
    : 'NO DATA';

  return (
    <div className="relative min-h-screen bg-[#0b0f14] text-[#eef2f6]">
      <ContourBackdrop />

      <div className="relative z-10 max-w-6xl mx-auto px-4 md:px-6 py-5 space-y-5 mg-page-enter">
        {/* TOP NAV & DEVICE HEADER */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="inline-flex items-center gap-2 text-xs font-mono-tabular font-semibold text-[#cbd5e1] hover:text-white px-3.5 py-2 rounded-lg bg-[#111821] border border-[#24303e] hover:border-[#2F6BFF]/70 transition-colors"
          >
            <ArrowLeft className="w-4 h-4 text-[#22D3EE]" aria-hidden="true" />
            <span>Back to Dashboard</span>
          </button>

          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 text-[11px] font-mono-tabular font-bold px-2.5 py-1 rounded-full border ${
                device.online
                  ? 'bg-emerald-950/80 text-emerald-300 border-emerald-600/60'
                  : 'bg-gray-800 text-gray-300 border-gray-600'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${device.online ? 'bg-emerald-400' : 'bg-gray-400'}`}
                aria-hidden="true"
              />
              <span>{device.online ? 'ONLINE' : 'OFFLINE'}</span>
            </span>
            <button
              type="button"
              onClick={fetchData}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#111821] hover:bg-[#161f2b] border border-[#24303e] hover:border-[#2F6BFF]/60 text-xs font-mono-tabular text-[#cbd5e1] transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5 text-[#22D3EE]" aria-hidden="true" />
              <span>{lastRefreshed ? lastRefreshed.toLocaleTimeString() : 'Sync'}</span>
            </button>
          </div>
        </div>

        <div className="mg-panel rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <div className="w-12 h-12 rounded-xl bg-[#161f2b] border border-[#2F6BFF]/50 flex items-center justify-center shrink-0">
              <MineGuardMark className="w-8 h-8" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl font-bold text-white tracking-tight truncate">{device.name}</h1>
                <span className="text-[10px] font-mono-tabular font-bold px-2 py-0.5 rounded bg-[#2F6BFF]/20 text-[#22D3EE] border border-[#2F6BFF]/50">
                  {device.device_id}
                </span>
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-4 text-xs font-mono-tabular text-[#8fa0b3]">
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[#22D3EE]" aria-hidden="true" />
                  <span>{device.location || 'Location not set'}</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Cpu className="w-3.5 h-3.5 text-[#22D3EE]" aria-hidden="true" />
                  <span>State: {device.state || 'NO DATA'}</span>
                </span>
              </div>
            </div>
          </div>

          <div
            role="status"
            aria-label={`Device risk state ${normalizedRisk}`}
            className={`px-5 py-3 rounded-xl border text-white flex items-center gap-3 shrink-0 ${riskMeta.bg}`}
          >
            <RiskIcon className="w-7 h-7 shrink-0" aria-hidden="true" />
            <div>
              <div className="text-2xl font-black font-mono-tabular leading-none">{normalizedRisk}</div>
              <div className="text-[10px] text-white/90 mt-1">{riskMeta.label}</div>
            </div>
          </div>
        </div>

        {/* OFFLINE NOTICE */}
        {!device.online && (
          <div
            role="alert"
            className="bg-gray-800/90 border border-gray-600 rounded-xl px-4 py-3 text-gray-200 flex items-center gap-3 text-xs font-mono-tabular"
          >
            <WifiOff className="w-4 h-4 text-gray-300 shrink-0" aria-hidden="true" />
            <span>
              Device is currently OFFLINE. Last camera frame is treated as NO DATA until fresh telemetry arrives.
            </span>
          </div>
        )}

        {/* METRIC CARDS */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mg-enter mg-enter-d1">
          <MetricCard
            title="Visibility State"
            value={visState}
            unit={visScore !== null ? `Optical score: ${(visScore * 100).toFixed(0)}%` : 'No recent reading'}
            icon={<Eye className="w-4 h-4 text-[#22D3EE]" aria-hidden="true" />}
          >
            <div className="mt-2.5 w-full h-2 rounded-full bg-[#1f2937] overflow-hidden">
              <div
                className={`h-full mg-value-transition ${
                  visScore === null
                    ? 'bg-gray-600'
                    : visScore >= 0.6
                    ? 'bg-emerald-500'
                    : visScore >= 0.3
                    ? 'bg-amber-500'
                    : 'bg-red-500'
                }`}
                style={{ width: visScore !== null ? `${Math.min(100, Math.max(0, visScore * 100))}%` : '0%' }}
              />
            </div>
          </MetricCard>

          <MetricCard
            title="Camera Risk"
            value={normalizedRisk}
            unit={
              !isStale && device.online && latestCv?.reason_codes && latestCv.reason_codes.length > 0
                ? latestCv.reason_codes.join(' · ')
                : normalizedRisk === 'NO DATA'
                ? 'Awaiting fresh telemetry'
                : 'No active reason codes'
            }
            icon={<ShieldCheck className="w-4 h-4 text-[#22D3EE]" aria-hidden="true" />}
          />

          <MetricCard
            title="Camera Pipeline"
            value={pipelineStatus}
            unit={device.online ? 'Device online' : 'Device offline'}
            icon={<Camera className="w-4 h-4 text-[#22D3EE]" aria-hidden="true" />}
          />

          <MetricCard
            title="Telemetry Sequence"
            value={latestCv ? `#${latestCv.sequence_no}` : '--'}
            unit={
              ageSec !== null
                ? `${ageSec.toFixed(1)} s ago${clockSkewed ? ' (clock skew)' : ''}`
                : 'No CV messages yet'
            }
            icon={<Activity className="w-4 h-4 text-[#22D3EE]" aria-hidden="true" />}
          />
        </div>

        {/* TWO-COLUMN DETAIL PANEL */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* DETECTED OBJECTS */}
          <section className="mg-panel rounded-xl p-5 space-y-3 mg-enter mg-enter-d2">
            <div className="flex items-center justify-between border-b border-[#24303e] pb-2.5">
              <h2 className="text-xs font-mono-tabular font-bold uppercase tracking-wider text-[#8fa0b3]">
                Detected Objects (Latest Frame)
              </h2>
              <span className="text-[10px] font-mono-tabular text-[#22D3EE]">YOLOv8n</span>
            </div>

            {!device.online || isStale ? (
              <div className="mg-subpanel rounded-lg p-6 text-center text-gray-300">
                <WifiOff className="w-6 h-6 text-gray-400 mx-auto mb-2" aria-hidden="true" />
                <div className="text-sm font-bold font-mono-tabular">NO DATA</div>
                <p className="text-xs text-[#8fa0b3] mt-1">
                  {!device.online ? 'Device is offline.' : `No fresh camera telemetry within ${CV_STALE_S.toFixed(1)} s.`}
                </p>
              </div>
            ) : latestCv?.objects && latestCv.objects.length > 0 ? (
              <div className="space-y-2">
                {latestCv.objects.map((obj, idx) => (
                  <div
                    key={idx}
                    className="mg-subpanel rounded-lg p-3 flex items-center justify-between gap-3"
                  >
                    <div>
                      <span className="text-sm font-bold uppercase text-white">{obj.class}</span>
                      <span className="text-xs font-mono-tabular text-[#22D3EE] ml-2">
                        {(obj.confidence * 100).toFixed(0)}% conf
                      </span>
                    </div>
                    <span
                      className={`text-[10px] font-mono-tabular font-bold px-2.5 py-1 rounded border uppercase ${
                        obj.proximity === 'CLOSE'
                          ? 'bg-red-950/80 text-red-200 border-red-600/70'
                          : obj.proximity === 'MEDIUM'
                          ? 'bg-amber-950/80 text-amber-200 border-amber-600/70'
                          : 'bg-emerald-950/80 text-emerald-200 border-emerald-600/60'
                      }`}
                    >
                      {obj.proximity || 'UNKNOWN'}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="mg-subpanel rounded-lg p-6 text-center text-xs text-[#8fa0b3]">
                No people or vehicles detected in the latest camera frame.
              </div>
            )}
          </section>

          {/* ACTIVE ALERTS */}
          <section className="mg-panel rounded-xl p-5 space-y-3 mg-enter mg-enter-d3">
            <div className="flex items-center justify-between border-b border-[#24303e] pb-2.5">
              <h2 className="text-xs font-mono-tabular font-bold uppercase tracking-wider text-[#8fa0b3] flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-400" aria-hidden="true" />
                <span>Active Safety Alerts ({alerts.length})</span>
              </h2>
              <span className="text-[10px] font-mono-tabular text-[#8fa0b3]">/api/v1/alerts</span>
            </div>

            {alerts.length > 0 ? (
              <div className="space-y-2">
                {alerts.map((a) => {
                  const isCrit = a.severity === 'CRITICAL' || a.severity === 'DANGER' || a.severity === 'HIGH';
                  return (
                    <div
                      key={a.alert_id}
                      className={`mg-subpanel rounded-lg p-3 border-l-4 space-y-1 ${
                        isCrit ? 'border-l-red-500' : 'border-l-amber-500'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-[10px] font-mono-tabular">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`font-bold px-1.5 py-0.5 rounded border ${
                              isCrit
                                ? 'bg-red-950 text-red-200 border-red-700'
                                : 'bg-amber-950 text-amber-200 border-amber-700'
                            }`}
                          >
                            {a.severity}
                          </span>
                          <span className="text-white font-semibold">{a.type}</span>
                        </div>
                        <span className="text-[#8fa0b3]">{a.status}</span>
                      </div>
                      <p className="text-xs text-[#cbd5e1] break-words">{a.message}</p>
                      <div className="text-[10px] font-mono-tabular text-[#8fa0b3]">{a.alert_id}</div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="mg-subpanel rounded-lg p-6 text-center text-xs text-[#8fa0b3]">
                No active alerts for {device.device_id}.
              </div>
            )}
          </section>
        </div>

        {/* TIMESTAMP FOOTER */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono-tabular text-[#8fa0b3] px-1">
          <span>Vehicle telemetry fetched from /api/v1/devices/{device.device_id}</span>
          <span className="inline-flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-[#22D3EE]" aria-hidden="true" />
            <span>
              {latestCv?.timestamp_ms
                ? `Latest CV frame: ${new Date(latestCv.timestamp_ms).toLocaleString()}`
                : 'Latest CV frame: NO DATA'}
            </span>
          </span>
        </div>
      </div>
    </div>
  );
};

interface MetricCardProps {
  title: string;
  value: string;
  unit?: string;
  icon?: React.ReactNode;
  children?: React.ReactNode;
}

const MetricCard: React.FC<MetricCardProps> = ({ title, value, unit, icon, children }) => (
  <div className="mg-panel rounded-xl p-4 flex flex-col justify-between min-w-0">
    <div className="flex items-center justify-between gap-2 mb-2">
      <span className="text-[10px] font-mono-tabular font-bold uppercase tracking-wider text-[#8fa0b3]">
        {title}
      </span>
      {icon}
    </div>
    <div>
      <div className="text-2xl font-bold font-mono-tabular text-white mg-value-transition truncate">
        {value}
      </div>
      {unit && <div className="text-[11px] text-[#8fa0b3] mt-1 font-mono-tabular truncate">{unit}</div>}
      {children}
    </div>
  </div>
);
