import React, { useEffect, useState, useCallback, useRef } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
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
import { OceanBackdrop } from '../components/OceanBackdrop';
import { OceanDock } from '../components/OceanDock';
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

const RISK_STYLE: Record<
  RiskKind,
  { bg: string; text: string; sub: string; iconBox: string; label: string; Icon: React.FC<{ className?: string }> }
> = {
  SAFE: {
    bg: 'bg-[#15803D] border-white/30',
    text: 'text-white',
    sub: 'text-white/90',
    iconBox: 'bg-white/15 border-white/30 text-white',
    label: 'Path clear on latest camera frame',
    Icon: ShieldCheck,
  },
  CAUTION: {
    bg: 'bg-[#F59E0B] border-[#14202A]/15',
    text: 'text-[#14202A]',
    sub: 'text-[#14202A]/85',
    iconBox: 'bg-[#14202A]/10 border-[#14202A]/20 text-[#14202A]',
    label: 'Reduced visibility or medium-distance object',
    Icon: AlertTriangle,
  },
  DANGER: {
    bg: 'bg-[#DC2626] border-white/35 mg-danger-pulse',
    text: 'text-white',
    sub: 'text-white/95',
    iconBox: 'bg-white/15 border-white/30 text-white',
    label: 'Immediate hazard reported on camera frame',
    Icon: ShieldAlert,
  },
  'NO DATA': {
    bg: 'bg-[#6B7280] border-white/25',
    text: 'text-white',
    sub: 'text-white/90',
    iconBox: 'bg-white/15 border-white/25 text-white',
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
      <div className="relative min-h-screen text-[#14202A] font-urbanist">
        <OceanBackdrop pauseMotion={true} />
        <OceanDock active="device" deviceId={deviceId || 'device001'} />
        <div className="relative z-10 lg:pl-[98px] px-4 sm:px-6 py-8 max-w-[1440px] mx-auto space-y-4">
          <div className="oc-panel p-6 flex items-center gap-4">
            <div className="w-11 h-11 rounded-2xl bg-[#CFE3F5] flex items-center justify-center shrink-0">
              <RefreshCw className="w-5 h-5 text-[#173F5F] motion-safe:animate-spin" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-[#14202A]">Loading device telemetry</h1>
              <p className="text-xs font-mono-tabular text-[#4A6072]">
                Requesting /api/v1/devices/{deviceId || '--'} ...
              </p>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="oc-panel p-5 h-24 motion-safe:animate-pulse" />
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (error || !device) {
    return (
      <div className="relative min-h-screen text-[#14202A] font-urbanist" data-no-data="true">
        <OceanBackdrop pauseMotion={true} />
        <OceanDock active="device" deviceId={deviceId || 'device001'} />
        <div className="relative z-10 lg:pl-[98px] px-4 sm:px-6 py-8 max-w-[1000px] mx-auto space-y-4">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="inline-flex items-center gap-2 text-xs font-bold text-[#173F5F] px-4 py-2 rounded-full bg-white/80 border border-white hover:bg-white shadow-sm transition-colors"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Back to Dashboard</span>
          </button>

          <div
            role="alert"
            className="bg-[#6B7280] border border-white/30 rounded-[22px] p-6 text-white shadow-lg flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          >
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
                <WifiOff className="w-6 h-6 text-white" aria-hidden="true" />
              </div>
              <div>
                <h1 className="text-xl font-extrabold">NO DATA — Device Unavailable</h1>
                <p className="text-sm text-white/90 mt-1">{error || 'Device record could not be loaded.'}</p>
                <p className="text-xs font-mono-tabular text-white/80 mt-2">
                  Target ID: {deviceId || 'unknown'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={fetchData}
              className="px-5 py-2.5 rounded-full bg-[#14202A] hover:bg-[#1E3140] text-white text-xs font-bold uppercase tracking-wider inline-flex items-center gap-2 shrink-0 transition-colors"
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

  const isNoData = normalizedRisk === 'NO DATA';
  const riskMeta = RISK_STYLE[normalizedRisk];
  const RiskIcon = riskMeta.Icon;

  const visScore =
    !isStale && device.online && typeof latestCv?.visibility_score === 'number'
      ? latestCv.visibility_score
      : null;
  const visState =
    !isStale && device.online && latestCv?.visibility_state
      ? latestCv.visibility_state
      : 'NO DATA';

  return (
    <div
      className="relative min-h-screen text-[#14202A] font-urbanist"
      data-no-data={isNoData ? 'true' : 'false'}
    >
      <OceanBackdrop pauseMotion={isNoData} />
      <OceanDock active="device" deviceId={device.device_id} />

      <div className="relative z-10 lg:pl-[98px] px-4 sm:px-6 pt-3 pb-8 max-w-[1440px] mx-auto space-y-4">
        {/* TOP PILL BAR */}
        <header className="oc-pill-bar rounded-[24px] px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link to="/" className="w-9 h-9 rounded-xl bg-[#14202A] flex items-center justify-center shrink-0">
              <MineGuardMark className="w-6 h-6" />
            </Link>
            <span className="text-lg font-extrabold tracking-tight text-[#14202A]">MineGuard AI</span>
            <span className="text-[10px] font-mono-tabular font-bold px-2 py-0.5 rounded-full bg-[#173F5F] text-white">
              SIH26007
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#173F5F] px-3.5 py-2 rounded-full bg-white/80 hover:bg-white border border-white transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Back to Dashboard</span>
            </button>
            <span
              className={`inline-flex items-center gap-1.5 text-[11px] font-mono-tabular font-bold px-3 py-1.5 rounded-full ${
                device.online ? 'bg-[#15803D] text-white' : 'bg-[#6B7280] text-white'
              }`}
            >
              <span className="w-2 h-2 rounded-full bg-white" aria-hidden="true" />
              <span>{device.online ? 'ONLINE' : 'OFFLINE'}</span>
            </span>
            <button
              type="button"
              onClick={fetchData}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#14202A] hover:bg-[#1E3140] text-white text-xs font-mono-tabular transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{lastRefreshed ? lastRefreshed.toLocaleTimeString() : 'Sync'}</span>
            </button>
          </div>
        </header>

        {/* DEVICE HEADER + STATUS BANNER */}
        <section className={`oc-panel p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 ${isNoData ? '' : 'mg-enter'}`}>
          <div className="flex items-center gap-4 min-w-0">
            <div className="w-14 h-14 rounded-2xl bg-[#14202A] flex items-center justify-center shrink-0">
              <MineGuardMark className="w-9 h-9" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-2xl sm:text-3xl font-extrabold text-[#14202A] tracking-tight truncate">
                  {device.name}
                </h1>
                <span className="text-xs font-mono-tabular font-bold px-2.5 py-0.5 rounded-full bg-[#173F5F] text-white">
                  {device.device_id}
                </span>
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-4 text-xs font-mono-tabular text-[#4A6072]">
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[#2A6F9A]" aria-hidden="true" />
                  <span>{device.location || 'Location not set'}</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Cpu className="w-3.5 h-3.5 text-[#2A6F9A]" aria-hidden="true" />
                  <span>State: {device.state || 'NO DATA'}</span>
                </span>
              </div>
            </div>
          </div>

          <div
            role="status"
            aria-label={`Device risk state ${normalizedRisk}`}
            className={`px-6 py-4 rounded-[18px] border flex items-center gap-3.5 shrink-0 shadow-md ${riskMeta.bg} ${riskMeta.text}`}
          >
            <div className={`w-11 h-11 rounded-xl border flex items-center justify-center shrink-0 ${riskMeta.iconBox}`}>
              <RiskIcon className="w-6 h-6" aria-hidden="true" />
            </div>
            <div>
              <div className="text-3xl font-extrabold leading-none">{normalizedRisk}</div>
              <div className={`text-[11px] font-semibold mt-1 ${riskMeta.sub}`}>{riskMeta.label}</div>
            </div>
          </div>
        </section>

        {/* OFFLINE NOTICE */}
        {!device.online && (
          <div
            role="alert"
            className="bg-[#6B7280] border border-white/25 rounded-full px-5 py-2.5 text-white flex items-center gap-2.5 text-xs font-semibold shadow-sm"
          >
            <WifiOff className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>
              Device is currently OFFLINE. Last camera frame is treated as NO DATA until fresh telemetry arrives.
            </span>
          </div>
        )}

        {/* FOUR SOLID OCEAN METRIC TILES */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className={`rounded-[22px] p-4 shadow-[0_14px_30px_-20px_rgba(20,32,42,0.35)] border border-white/50 ${isNoData ? '' : 'mg-enter mg-enter-d1'}`} style={{ backgroundColor: '#9FCBEF' }}>
            <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[#173F5F]">
              <span>Visibility State</span>
              <Eye className="w-4 h-4" aria-hidden="true" />
            </div>
            <div className="mt-2 text-2xl sm:text-3xl font-extrabold font-mono-tabular text-[#14202A]">{visState}</div>
            <div className="mt-1 text-[11px] font-mono-tabular text-[#173F5F]">
              {visScore !== null ? `Optical score: ${(visScore * 100).toFixed(0)}%` : 'No recent reading'}
            </div>
            <div className="mt-2.5 w-full h-2 rounded-full bg-[#14202A]/15 overflow-hidden">
              <div
                className={`h-full mg-value-transition ${
                  visScore === null ? 'bg-[#6B7280]' : visScore >= 0.6 ? 'bg-[#15803D]' : visScore >= 0.3 ? 'bg-[#F59E0B]' : 'bg-[#DC2626]'
                }`}
                style={{ width: visScore !== null ? `${Math.min(100, Math.max(0, visScore * 100))}%` : '0%' }}
              />
            </div>
          </div>

          <div className={`rounded-[22px] p-4 shadow-[0_14px_30px_-20px_rgba(20,32,42,0.35)] border border-white/50 ${isNoData ? '' : 'mg-enter mg-enter-d2'}`} style={{ backgroundColor: '#9FDCE0' }}>
            <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[#173F5F]">
              <span>Camera Risk</span>
              <ShieldCheck className="w-4 h-4" aria-hidden="true" />
            </div>
            <div className="mt-2 text-2xl sm:text-3xl font-extrabold font-mono-tabular text-[#14202A]">{normalizedRisk}</div>
            <div className="mt-1 text-[11px] font-mono-tabular text-[#173F5F] truncate">
              {!isStale && device.online && latestCv?.reason_codes && latestCv.reason_codes.length > 0
                ? latestCv.reason_codes.join(' · ')
                : normalizedRisk === 'NO DATA'
                ? 'Awaiting fresh telemetry'
                : 'No active reason codes'}
            </div>
          </div>

          <div className={`rounded-[22px] p-4 shadow-[0_14px_30px_-20px_rgba(20,32,42,0.35)] border border-white/50 ${isNoData ? '' : 'mg-enter mg-enter-d3'}`} style={{ backgroundColor: '#CFE3F5' }}>
            <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[#173F5F]">
              <span>Camera Pipeline</span>
              <Camera className="w-4 h-4" aria-hidden="true" />
            </div>
            <div className="mt-2 text-2xl sm:text-3xl font-extrabold font-mono-tabular text-[#14202A]">{pipelineStatus}</div>
            <div className="mt-1 text-[11px] font-mono-tabular text-[#173F5F]">
              {device.online ? 'Device online' : 'Device offline'}
            </div>
          </div>

          <div className={`rounded-[22px] p-4 shadow-[0_14px_30px_-20px_rgba(20,32,42,0.35)] border border-white/50 ${isNoData ? '' : 'mg-enter mg-enter-d4'}`} style={{ backgroundColor: '#8FC6D6' }}>
            <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[#173F5F]">
              <span>Telemetry Sequence</span>
              <Activity className="w-4 h-4" aria-hidden="true" />
            </div>
            <div className="mt-2 text-2xl sm:text-3xl font-extrabold font-mono-tabular text-[#14202A]">
              {latestCv ? `#${latestCv.sequence_no}` : '--'}
            </div>
            <div className="mt-1 text-[11px] font-mono-tabular text-[#173F5F] truncate">
              {ageSec !== null
                ? `${ageSec.toFixed(1)} s ago${clockSkewed ? ' (clock skew)' : ''}`
                : 'No CV messages yet'}
            </div>
          </div>
        </section>

        {/* DETAIL PANELS */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <section className={`oc-panel p-5 space-y-3 ${isNoData ? '' : 'mg-enter mg-enter-d2'}`}>
            <div className="flex items-center justify-between border-b border-[#14202A]/10 pb-2.5">
              <h2 className="text-sm font-bold text-[#14202A]">Detected Objects (Latest Frame)</h2>
              <span className="text-[10px] font-mono-tabular font-bold px-2.5 py-0.5 rounded-full bg-[#CFE3F5] text-[#173F5F]">
                YOLOv8n
              </span>
            </div>

            {!device.online || isStale ? (
              <div className="rounded-[16px] bg-[#E8EEF3] border border-[#14202A]/10 p-8 text-center">
                <WifiOff className="w-6 h-6 text-[#4A6072] mx-auto mb-2" aria-hidden="true" />
                <div className="text-base font-extrabold text-[#14202A]">NO DATA</div>
                <p className="text-xs text-[#4A6072] mt-1">
                  {!device.online ? 'Device is offline.' : `No fresh camera telemetry within ${CV_STALE_S.toFixed(1)} s.`}
                </p>
              </div>
            ) : latestCv?.objects && latestCv.objects.length > 0 ? (
              <div className="space-y-2.5">
                {latestCv.objects.map((obj, idx) => (
                  <div
                    key={idx}
                    className="oc-subpanel p-3.5 flex items-center justify-between gap-3"
                  >
                    <div>
                      <span className="text-sm font-extrabold uppercase text-[#14202A]">{obj.class}</span>
                      <span className="text-xs font-mono-tabular font-semibold text-[#2A6F9A] ml-2">
                        {(obj.confidence * 100).toFixed(0)}% conf
                      </span>
                    </div>
                    <span
                      className={`text-[10px] font-mono-tabular font-bold px-2.5 py-1 rounded-full uppercase ${
                        obj.proximity === 'CLOSE'
                          ? 'bg-[#DC2626] text-white'
                          : obj.proximity === 'MEDIUM'
                          ? 'bg-[#F59E0B] text-[#14202A]'
                          : 'bg-[#15803D] text-white'
                      }`}
                    >
                      {obj.proximity || 'UNKNOWN'}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded-[16px] bg-[#E8EEF3]/70 border border-[#14202A]/10 p-8 text-center text-xs text-[#4A6072]">
                No people or vehicles detected in the latest camera frame.
              </div>
            )}
          </section>

          <section className={`oc-panel p-5 space-y-3 ${isNoData ? '' : 'mg-enter mg-enter-d3'}`}>
            <div className="flex items-center justify-between border-b border-[#14202A]/10 pb-2.5">
              <h2 className="text-sm font-bold text-[#14202A] flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-[#173F5F]" aria-hidden="true" />
                <span>Active Safety Alerts ({alerts.length})</span>
              </h2>
              <span className="text-[10px] font-mono-tabular text-[#4A6072]">/api/v1/alerts</span>
            </div>

            {alerts.length > 0 ? (
              <div className="space-y-2.5">
                {alerts.map((a) => {
                  const isCrit = a.severity === 'CRITICAL' || a.severity === 'DANGER' || a.severity === 'HIGH';
                  return (
                    <div
                      key={a.alert_id}
                      className={`oc-subpanel p-3.5 border-l-4 space-y-1 ${
                        isCrit ? 'border-l-[#DC2626]' : 'border-l-[#F59E0B]'
                      } ${isNoData ? '' : 'oc-alert-slide'}`}
                    >
                      <div className="flex items-center justify-between gap-2 text-[10px] font-mono-tabular">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`font-bold px-2 py-0.5 rounded-full ${
                              isCrit ? 'bg-[#DC2626] text-white' : 'bg-[#F59E0B] text-[#14202A]'
                            }`}
                          >
                            {a.severity}
                          </span>
                          <span className="text-[#14202A] font-bold">{a.type}</span>
                        </div>
                        <span className="text-[#4A6072]">{a.status}</span>
                      </div>
                      <p className="text-xs text-[#14202A] break-words">{a.message}</p>
                      <div className="text-[10px] font-mono-tabular text-[#4A6072]">{a.alert_id}</div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-[16px] bg-[#E8EEF3]/70 border border-[#14202A]/10 p-8 text-center text-xs text-[#4A6072]">
                No active alerts for {device.device_id}.
              </div>
            )}
          </section>
        </div>

        {/* TIMESTAMP FOOTER */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono-tabular text-[#4A6072] px-1">
          <span>Vehicle telemetry fetched from /api/v1/devices/{device.device_id}</span>
          <span className="inline-flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-[#2A6F9A]" aria-hidden="true" />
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
