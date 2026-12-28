import React, { useEffect, useState, useMemo, useCallback } from 'react';
import {
  AlertTriangle,
  Eye,
  Cpu,
  RefreshCw,
  History,
  CheckCircle2,
  ExternalLink,
  OctagonAlert,
  Play,
  Radio,
} from 'lucide-react';
import { api } from '../api/client';
import { MineGuardMark } from '../components/MineGuardMark';
import { ContourBackdrop } from '../components/ContourBackdrop';
import { HazardRadar, CVTelemetry } from '../components/HazardRadar';
import { TelemetryTrendChart, TelemetryPoint } from '../components/TelemetryTrendChart';
import { ExplainabilityDrawer, AlertEvidence } from '../components/ExplainabilityDrawer';
import { SafetyBanner, SafetyStatePayload } from '../components/SafetyBanner';

interface DeviceItem {
  device_id: string;
  name: string;
  online: boolean;
  state?: string;
  health_score?: number;
}

interface AlertItem {
  alert_id: string;
  device_id: string;
  severity: string;
  type: string;
  message: string;
  status: string;
  created_at_ms: number;
  evidence?: AlertEvidence;
}

interface TimelineEvent {
  id: string;
  timestamp: number;
  type: 'ALERT' | 'ACK' | 'RESOLVE' | 'SCENARIO' | 'STATUS';
  severity: 'SAFE' | 'CAUTION' | 'DANGER' | 'CRITICAL' | 'INFO';
  title: string;
  detail: string;
}

export const DashboardPage: React.FC = () => {
  const [devices, setDevices] = useState<DeviceItem[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('');
  const [cvData, setCvData] = useState<Record<string, CVTelemetry>>({});
  const [telemetryHistory, setTelemetryHistory] = useState<Record<string, TelemetryPoint[]>>({});
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [timeline, setTimeline] = useState<TimelineEvent[]>([]);
  const [selectedAlertForInspection, setSelectedAlertForInspection] = useState<AlertItem | null>(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [commandFeedback, setCommandFeedback] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);
  const [commandBusy, setCommandBusy] = useState<'estop' | 'resume' | null>(null);
  const [lastRefreshed, setLastRefreshed] = useState<Date | null>(null);
  const [safetyState, setSafetyState] = useState<SafetyStatePayload>({
    risk_state: 'NO DATA',
    reasons: ['No connection to server'],
  });

  const handleSafetyStateChange = useCallback((next: SafetyStatePayload) => {
    setSafetyState(next);
  }, []);

  // Fetch all primary operational telemetry
  const fetchData = async () => {
    try {
      const devRes = await api.get('/devices');
      const devList: DeviceItem[] = devRes.data.devices || [];
      setDevices(devList);

      if (devList.length > 0 && (!selectedDeviceId || !devList.some((d) => d.device_id === selectedDeviceId))) {
        const preferred = devList.find((d) => d.device_id === 'device001') || devList[0];
        setSelectedDeviceId(preferred.device_id);
      }

      const alertRes = await api.get('/alerts');
      const alertList: AlertItem[] = alertRes.data.alerts || [];
      setAlerts(alertList.filter((a) => a.status === 'ACTIVE' || a.status === 'ACKNOWLEDGED'));

      const newCvData: Record<string, CVTelemetry> = {};
      const newTelemData: Record<string, TelemetryPoint[]> = {};

      for (const dev of devList) {
        try {
          const cvRes = await api.get(`/devices/${dev.device_id}/cv/latest`);
          if (cvRes.data) {
            newCvData[dev.device_id] = cvRes.data;
          }
        } catch {
          // Device has no CV telemetry yet
        }

        try {
          const telemRes = await api.get(`/devices/${dev.device_id}/telemetry?limit=50`);
          if (telemRes.data && Array.isArray(telemRes.data.data)) {
            const pts: TelemetryPoint[] = [...telemRes.data.data].reverse();
            newTelemData[dev.device_id] = pts;
          }
        } catch {
          // Device has no sensor telemetry yet
        }
      }

      setCvData(newCvData);
      setTelemetryHistory(newTelemData);
      setError(null);
      setLastRefreshed(new Date());
    } catch (err: any) {
      console.error('Failed to refresh Command Center:', err);
      setError('Communication degraded with MineGuard backend API');
    }
  };

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 2000);
    return () => clearInterval(interval);
  }, [selectedDeviceId]);

  // Lowest visibility across monitored devices (null when no CV data received)
  const lowestVisibility = useMemo(() => {
    const cvList = Object.values(cvData).filter((cv) => typeof cv.visibility_score === 'number');
    if (cvList.length === 0) return { score: null as number | null, state: 'NO DATA' };
    let minScore = cvList[0].visibility_score as number;
    let minState = cvList[0].visibility_state || 'NO DATA';
    for (const cv of cvList) {
      if ((cv.visibility_score as number) < minScore) {
        minScore = cv.visibility_score as number;
        minState = cv.visibility_state || 'LOW';
      }
    }
    return { score: minScore, state: minState };
  }, [cvData]);

  const addTimelineEvent = (
    type: TimelineEvent['type'],
    severity: TimelineEvent['severity'],
    title: string,
    detail: string
  ) => {
    const newEv: TimelineEvent = {
      id: `${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      timestamp: Date.now(),
      type,
      severity,
      title,
      detail,
    };
    setTimeline((prev) => [newEv, ...prev.slice(0, 19)]);
  };

  const handleAcknowledge = async (alertId: string) => {
    try {
      await api.post(`/alerts/${alertId}/acknowledge`, { note: 'Operator acknowledged from Command Center' });
      addTimelineEvent('ACK', 'INFO', 'Alert Acknowledged', `Operator acknowledged alert #${alertId.substring(0, 8)}`);
      await fetchData();
      if (selectedAlertForInspection?.alert_id === alertId) {
        setSelectedAlertForInspection((prev) => (prev ? { ...prev, status: 'ACKNOWLEDGED' } : null));
      }
    } catch (err) {
      console.error('Failed to acknowledge alert:', err);
    }
  };

  const handleResolve = async (alertId: string) => {
    try {
      await api.post(`/alerts/${alertId}/resolve`, { resolution_note: 'Resolved and cleared from Command Center' });
      addTimelineEvent('RESOLVE', 'SAFE', 'Alert Resolved', `Operator cleared alert #${alertId.substring(0, 8)}`);
      await fetchData();
      if (selectedAlertForInspection?.alert_id === alertId) {
        setIsDrawerOpen(false);
        setSelectedAlertForInspection(null);
      }
    } catch (err) {
      console.error('Failed to resolve alert:', err);
    }
  };

  const handleEmergencyStop = async () => {
    setCommandBusy('estop');
    setCommandFeedback(null);
    try {
      await api.post('/devices/device001/commands/emergency_stop', {});
      setCommandFeedback({ tone: 'ok', text: 'Emergency Stop sent to device001' });
      addTimelineEvent('ALERT', 'DANGER', 'Emergency Stop Sent', 'Sent cmd/stop active=true to device001');
      await fetchData();
    } catch (err: any) {
      console.error('Emergency stop failed:', err);
      if (err?.response?.status === 503) {
        setCommandFeedback({ tone: 'err', text: 'Emergency Stop failed (503): MQTT broker unreachable' });
        setError('Emergency Stop could not be delivered to device001 (HTTP 503)');
      } else {
        setCommandFeedback({ tone: 'err', text: 'Emergency Stop delivery failed' });
        setError('Failed to send emergency stop to device001');
      }
    } finally {
      setCommandBusy(null);
    }
  };

  const handleResume = async () => {
    setCommandBusy('resume');
    setCommandFeedback(null);
    try {
      await api.post('/devices/device001/commands/resume');
      setCommandFeedback({ tone: 'ok', text: 'Resume sent to device001' });
      addTimelineEvent('RESOLVE', 'SAFE', 'Resume Sent', 'Sent cmd/stop active=false to device001');
      await fetchData();
    } catch (err: any) {
      console.error('Resume failed:', err);
      if (err?.response?.status === 503) {
        setCommandFeedback({ tone: 'err', text: 'Resume failed (503): MQTT broker unreachable' });
        setError('Resume could not be delivered to device001 (HTTP 503)');
      } else {
        setCommandFeedback({ tone: 'err', text: 'Resume failed (admin & broker required)' });
        setError('Failed to send resume to device001 (admin required)');
      }
    } finally {
      setCommandBusy(null);
    }
  };

  const currentDevice = devices.find((d) => d.device_id === selectedDeviceId);
  const currentCv = selectedDeviceId ? cvData[selectedDeviceId] || null : null;
  const currentTelemetry = selectedDeviceId ? telemetryHistory[selectedDeviceId] || [] : [];
  const currentAlerts = alerts.filter((a) => !selectedDeviceId || a.device_id === selectedDeviceId);
  const isCvStale = currentDevice ? !currentDevice.online || currentCv?.pipeline_status === 'OFFLINE' : true;

  // Derive real sensor link states exclusively from /api/v1/safety/state and CV/device API responses
  const isServerConnected = safetyState.risk_state !== 'NO DATA';
  const hasReason = (code: string) => safetyState.reasons.includes(code);

  // Per-input live flags: a stale/faulty/offline sensor link is ALWAYS grey and stopped,
  // even when overall state is SAFE, CAUTION, or DANGER from another source (e.g. E-Stop).
  const camFlowActive =
    isServerConnected &&
    !hasReason('CAMERA_NO_DATA') &&
    !hasReason('CAMERA_FAULT') &&
    !isCvStale;
  const rangeFlowActive =
    isServerConnected &&
    !hasReason('RANGE_SENSOR_NO_DATA');
  const camLinkStroke = !camFlowActive
    ? '#6b7280'
    : currentCv?.risk_state === 'DANGER'
    ? '#ef4444'
    : currentCv?.risk_state === 'CAUTION'
    ? '#f59e0b'
    : '#10b981';
  const rangeLinkStroke = !rangeFlowActive
    ? '#6b7280'
    : hasReason('OBSTACLE_VERY_CLOSE')
    ? '#ef4444'
    : hasReason('OBSTACLE_AHEAD')
    ? '#f59e0b'
    : '#10b981';

  const cameraLinkStatus = !isServerConnected
    ? { label: 'NO DATA', dot: 'bg-gray-500', text: 'text-gray-300' }
    : hasReason('CAMERA_NO_DATA') || isCvStale
    ? { label: 'NO DATA', dot: 'bg-gray-500', text: 'text-gray-300' }
    : hasReason('CAMERA_FAULT')
    ? { label: 'FAULT', dot: 'bg-amber-400', text: 'text-amber-300' }
    : currentCv?.pipeline_status
    ? { label: currentCv.pipeline_status, dot: 'bg-emerald-400', text: 'text-emerald-300' }
    : { label: 'REPORTING', dot: 'bg-emerald-400', text: 'text-emerald-300' };

  const rangeLinkStatus = !isServerConnected
    ? { label: 'NO DATA', dot: 'bg-gray-500', text: 'text-gray-300' }
    : hasReason('OBSTACLE_VERY_CLOSE')
    ? { label: 'DANGER (≤30cm)', dot: 'bg-red-500', text: 'text-red-300' }
    : hasReason('OBSTACLE_AHEAD')
    ? { label: 'CAUTION (≤80cm)', dot: 'bg-amber-400', text: 'text-amber-300' }
    : hasReason('RANGE_SENSOR_NO_DATA')
    ? { label: 'NO DATA', dot: 'bg-amber-400', text: 'text-amber-300' }
    : { label: 'CLEAR (>80cm)', dot: 'bg-emerald-400', text: 'text-emerald-300' };

  const backendLinkStatus = isServerConnected
    ? { label: '1 s LOOP', dot: 'bg-emerald-400', text: 'text-emerald-300' }
    : { label: 'DOWN', dot: 'bg-red-500', text: 'text-red-300' };

  const activeRangeZone: 'DANGER' | 'CAUTION' | 'CLEAR' | 'NO DATA' =
    !isServerConnected || hasReason('RANGE_SENSOR_NO_DATA')
      ? 'NO DATA'
      : hasReason('OBSTACLE_VERY_CLOSE')
      ? 'DANGER'
      : hasReason('OBSTACLE_AHEAD')
      ? 'CAUTION'
      : 'CLEAR';

  const rangeZoneText =
    activeRangeZone === 'NO DATA'
      ? 'NO DATA'
      : activeRangeZone === 'DANGER'
      ? 'DANGER (≤ 30 cm)'
      : activeRangeZone === 'CAUTION'
      ? 'CAUTION (≤ 80 cm)'
      : 'CLEAR (> 80 cm)';

  const rangeZoneColor =
    activeRangeZone === 'NO DATA'
      ? 'text-gray-300'
      : activeRangeZone === 'DANGER'
      ? 'text-red-400'
      : activeRangeZone === 'CAUTION'
      ? 'text-amber-400'
      : 'text-emerald-400';

  return (
    <div className="relative min-h-screen bg-[#0b0f14] text-[#eef2f6]">
      <ContourBackdrop />
      {/* STICKY COMMAND BAR — Emergency Stop & Resume always oversized & visible without scrolling (from Direction B) */}
      <div className="sticky top-0 z-30 bg-[#0b0f14]/92 backdrop-blur-md border-b border-[#24303e] px-4 md:px-6 py-3 shadow-lg">
        <div className="max-w-[1600px] mx-auto flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-lg bg-[#111821] border border-[#24303e] flex items-center justify-center shrink-0">
              <MineGuardMark className="w-7 h-7" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg sm:text-xl font-bold tracking-wide text-white">
                  MineGuard AI
                </h1>
                <span className="text-[10px] bg-[#2F6BFF]/20 text-[#22D3EE] border border-[#2F6BFF]/50 px-2 py-0.5 rounded font-mono-tabular font-bold uppercase tracking-wider">
                  SIH26007
                </span>
                <span className="text-xs font-mono-tabular text-[#8fa0b3] bg-[#111821] border border-[#24303e] px-2 py-0.5 rounded">
                  Vehicle: <strong className="text-[#eef2f6]">{selectedDeviceId || 'device001'}</strong>
                </span>
              </div>
              <p className="text-xs text-[#8fa0b3] truncate">
                Driver-assistance warning console for low visibility (warns driver only; does not brake a vehicle)
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleEmergencyStop}
              disabled={commandBusy !== null}
              className="min-h-[48px] px-6 sm:px-7 rounded-xl bg-red-600 hover:bg-red-500 active:bg-red-700 disabled:opacity-60 text-white border-2 border-red-300/80 shadow-lg shadow-red-950/50 text-sm sm:text-base font-extrabold uppercase tracking-wider inline-flex items-center justify-center gap-2.5 transition-colors cursor-pointer"
            >
              <OctagonAlert className="w-5 h-5 shrink-0" aria-hidden="true" />
              <span>{commandBusy === 'estop' ? 'Sending...' : 'Emergency Stop'}</span>
            </button>
            <button
              type="button"
              onClick={handleResume}
              disabled={commandBusy !== null}
              className="min-h-[48px] px-6 sm:px-7 rounded-xl bg-emerald-700 hover:bg-emerald-600 active:bg-emerald-800 disabled:opacity-60 text-white border-2 border-emerald-400/70 shadow-lg shadow-emerald-950/40 text-sm sm:text-base font-extrabold uppercase tracking-wider inline-flex items-center justify-center gap-2.5 transition-colors cursor-pointer"
            >
              <Play className="w-5 h-5 shrink-0" aria-hidden="true" />
              <span>{commandBusy === 'resume' ? 'Sending...' : 'Resume'}</span>
            </button>
            <button
              type="button"
              onClick={fetchData}
              className="min-h-[48px] px-3.5 rounded-xl bg-[#111821] hover:bg-[#161f2b] text-[#cbd5e1] border border-[#24303e] text-xs font-mono-tabular inline-flex items-center gap-1.5 transition-colors"
              title="Refresh telemetry"
            >
              <RefreshCw className="w-4 h-4" aria-hidden="true" />
              <span className="hidden sm:inline">
                {lastRefreshed ? lastRefreshed.toLocaleTimeString() : 'Sync'}
              </span>
            </button>
          </div>
        </div>

        {(error || commandFeedback) && (
          <div className="max-w-[1600px] mx-auto mt-2 flex flex-wrap gap-2">
            {commandFeedback && (
              <div
                role="alert"
                className={`px-3 py-1.5 rounded-md border text-xs font-mono-tabular ${
                  commandFeedback.tone === 'ok'
                    ? 'bg-emerald-950/80 border-emerald-600/60 text-emerald-200'
                    : 'bg-red-950/80 border-red-600/70 text-red-200'
                }`}
              >
                {commandFeedback.text}
              </div>
            )}
            {error && (
              <div className="bg-red-950/80 text-red-200 px-3 py-1.5 rounded-md border border-red-700/80 text-xs font-mono-tabular">
                {error}
              </div>
            )}
          </div>
        )}
      </div>

      {/* MAIN COCKPIT CONTENT */}
      <div className="relative z-10 max-w-[1600px] mx-auto px-4 md:px-6 py-4 space-y-4 mg-page-enter">
        {/* 1. LARGEST ELEMENT ON SCREEN: Fused Safety Banner */}
        <SafetyBanner onStateChange={handleSafetyStateChange} />

        {/* 2. COMPACT KPI STRIP */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mg-enter mg-enter-d1">
          <div className="mg-panel rounded-xl px-4 py-3.5 flex items-center justify-between gap-3">
            <div>
              <div className="text-[11px] font-mono-tabular uppercase tracking-wider text-[#8fa0b3]">
                Fleet Units Monitored
              </div>
              <div className="mt-1 flex items-baseline gap-2.5">
                <span className="text-3xl font-bold font-mono-tabular text-white mg-value-transition">
                  {devices.length}
                </span>
                <span className="text-xs font-mono-tabular text-emerald-400">
                  {devices.filter((d) => d.online).length} online
                </span>
              </div>
            </div>
            <Cpu className="w-6 h-6 text-[#22D3EE] shrink-0" aria-hidden="true" />
          </div>

          <div className="mg-panel rounded-xl px-4 py-3.5 flex items-center justify-between gap-3">
            <div>
              <div className="text-[11px] font-mono-tabular uppercase tracking-wider text-[#8fa0b3]">
                Atmospheric Visibility
              </div>
              <div className="mt-1 flex items-baseline gap-2.5">
                <span className="text-3xl font-bold font-mono-tabular text-white mg-value-transition">
                  {lowestVisibility.score !== null ? `${(lowestVisibility.score * 100).toFixed(0)}%` : '--'}
                </span>
                <span
                  className={`text-[10px] px-2 py-0.5 rounded font-mono-tabular font-bold uppercase border ${
                    lowestVisibility.state === 'CLEAR'
                      ? 'bg-emerald-950/90 text-emerald-300 border-emerald-700'
                      : lowestVisibility.state === 'REDUCED'
                      ? 'bg-amber-950/90 text-amber-300 border-amber-700'
                      : lowestVisibility.state === 'LOW'
                      ? 'bg-red-950/90 text-red-300 border-red-700'
                      : 'bg-gray-800 text-gray-300 border-gray-600'
                  }`}
                >
                  {lowestVisibility.state}
                </span>
              </div>
            </div>
            <Eye className="w-6 h-6 text-[#22D3EE] shrink-0" aria-hidden="true" />
          </div>

          <div className="mg-panel rounded-xl px-4 py-3.5 flex items-center justify-between gap-3">
            <div>
              <div className="text-[11px] font-mono-tabular uppercase tracking-wider text-[#8fa0b3]">
                Active Safety Alerts
              </div>
              <div className="mt-1 flex items-baseline gap-2.5">
                <span className="text-3xl font-bold font-mono-tabular text-white mg-value-transition">
                  {alerts.length}
                </span>
                <span className="text-xs font-mono-tabular text-red-400">
                  {alerts.filter((a) => a.severity === 'CRITICAL' || a.severity === 'HIGH' || a.severity === 'DANGER').length} critical
                </span>
              </div>
            </div>
            <AlertTriangle className="w-6 h-6 text-amber-400 shrink-0" aria-hidden="true" />
          </div>
        </div>

        {/* 3. DEVICE SELECTOR BAR */}
        {devices.length > 0 && (
          <div className="mg-panel rounded-lg px-3 py-2 flex items-center gap-2 overflow-x-auto">
            <span className="text-[11px] font-mono-tabular uppercase tracking-wider text-[#8fa0b3] px-1.5 shrink-0">
              Selected Device:
            </span>
            {devices.map((d) => (
              <button
                key={d.device_id}
                type="button"
                onClick={() => setSelectedDeviceId(d.device_id)}
                className={`px-3 py-1.5 rounded-md text-xs font-mono-tabular font-semibold transition-colors shrink-0 inline-flex items-center gap-2 ${
                  selectedDeviceId === d.device_id
                    ? 'bg-[#2F6BFF] text-white border border-[#22D3EE]/60 font-bold shadow-sm shadow-[#2F6BFF]/40'
                    : 'bg-[#161f2b] text-[#cbd5e1] border border-[#24303e] hover:border-[#2F6BFF]/60 hover:text-white'
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${d.online ? 'bg-emerald-400' : 'bg-gray-500'}`}
                  aria-hidden="true"
                />
                <span>{d.name || d.device_id}</span>
                <span className="text-[10px] opacity-75">({d.device_id})</span>
              </button>
            ))}
          </div>
        )}

        {/* 4. DIRECTION A — THREE-COLUMN OPERATIONAL COCKPIT */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* COLUMN 1: CAMERA PERCEPTION & HAZARD RADAR */}
          <div className="lg:col-span-4 space-y-4 min-w-0">
            <HazardRadar cvData={currentCv} isStale={isCvStale} />

            {/* Perception Hazard Diagnoses */}
            <div className="mg-panel rounded-xl p-4 shadow-lg mg-enter mg-enter-d1">
              <div className="flex items-center justify-between border-b border-[#24303e] pb-2 mb-3">
                <h3 className="text-[11px] font-mono-tabular font-bold uppercase tracking-wider text-[#8fa0b3]">
                  Perception Hazard Diagnoses
                </h3>
                <span className="text-[10px] text-cyan-400 font-mono-tabular">YOLOv8n + CLAHE</span>
              </div>

              {currentCv?.reason_codes && currentCv.reason_codes.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {currentCv.reason_codes.map((rc, idx) => (
                    <span
                      key={idx}
                      className="inline-flex items-center gap-1 text-xs font-mono-tabular font-semibold px-2.5 py-1 rounded bg-[#161f2b] border border-amber-500/40 text-amber-300"
                    >
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>{rc}</span>
                    </span>
                  ))}
                </div>
              ) : (
                <div className="text-xs text-[#8fa0b3] py-1">
                  {currentCv ? 'No active vision hazard codes.' : 'NO DATA — waiting for camera telemetry.'}
                </div>
              )}
            </div>
          </div>

          {/* COLUMN 2: RANGE & SAFETY LOGIC + TELEMETRY TRENDS */}
          <div className="lg:col-span-5 space-y-4 min-w-0">
            {/* Real API Range Threshold & Sensor Link Status Card */}
            <div className="mg-panel rounded-xl p-4 shadow-lg space-y-3 mg-enter mg-enter-d2">
              <div className="flex items-center justify-between border-b border-[#24303e] pb-2">
                <h3 className="text-[11px] font-mono-tabular font-bold uppercase tracking-wider text-[#8fa0b3] flex items-center gap-1.5">
                  <Radio className="w-3.5 h-3.5 text-[#22D3EE]" aria-hidden="true" />
                  <span>Range Sensor &amp; Safety Logic</span>
                </h3>
                <span className="text-[10px] font-mono-tabular text-[#8fa0b3]">HC-SR04 · /safety/state</span>
              </div>

              <div className="mg-subpanel rounded-lg p-3">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-xs text-[#8fa0b3]">Reported Range Zone</span>
                  <span className={`text-sm font-bold font-mono-tabular mg-value-transition ${rangeZoneColor}`}>
                    {rangeZoneText}
                  </span>
                </div>
                <div
                  className="grid grid-cols-3 gap-1.5 mt-2.5"
                  role="group"
                  aria-label="Discrete range threshold zones (no exact centimetre value returned by API)"
                >
                  <div
                    data-testid="zone-danger"
                    data-active={activeRangeZone === 'DANGER' ? 'true' : 'false'}
                    className={`rounded-md border px-2 py-2 text-center font-mono-tabular mg-value-transition ${
                      activeRangeZone === 'DANGER'
                        ? 'bg-red-600/90 border-red-300 text-white font-extrabold shadow-md shadow-red-950/60'
                        : 'bg-[#111821] border-[#24303e] text-[#6b7280]'
                    }`}
                  >
                    <div className="text-[11px] font-bold">DANGER</div>
                    <div className="text-[9px] opacity-85">≤ 30 cm</div>
                  </div>
                  <div
                    data-testid="zone-caution"
                    data-active={activeRangeZone === 'CAUTION' ? 'true' : 'false'}
                    className={`rounded-md border px-2 py-2 text-center font-mono-tabular mg-value-transition ${
                      activeRangeZone === 'CAUTION'
                        ? 'bg-amber-600/90 border-amber-300 text-white font-extrabold shadow-md shadow-amber-950/50'
                        : 'bg-[#111821] border-[#24303e] text-[#6b7280]'
                    }`}
                  >
                    <div className="text-[11px] font-bold">CAUTION</div>
                    <div className="text-[9px] opacity-85">31–80 cm</div>
                  </div>
                  <div
                    data-testid="zone-clear"
                    data-active={activeRangeZone === 'CLEAR' ? 'true' : 'false'}
                    className={`rounded-md border px-2 py-2 text-center font-mono-tabular mg-value-transition ${
                      activeRangeZone === 'CLEAR'
                        ? 'bg-emerald-600/90 border-emerald-300 text-white font-extrabold shadow-md shadow-emerald-950/50'
                        : 'bg-[#111821] border-[#24303e] text-[#6b7280]'
                    }`}
                  >
                    <div className="text-[11px] font-bold">CLEAR</div>
                    <div className="text-[9px] opacity-85">&gt; 80 cm</div>
                  </div>
                </div>
                <p className="text-[10px] text-[#8fa0b3] mt-2">
                  Distance zone
                </p>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div className="mg-subpanel rounded-lg p-2.5">
                  <div className="text-[10px] text-[#8fa0b3]">Camera Node</div>
                  <div className={`mt-1 text-xs font-mono-tabular font-bold flex items-center gap-1.5 ${cameraLinkStatus.text}`}>
                    <span className={`w-2 h-2 rounded-full shrink-0 ${cameraLinkStatus.dot}`} aria-hidden="true" />
                    <span className="truncate">{cameraLinkStatus.label}</span>
                  </div>
                </div>
                <div className="mg-subpanel rounded-lg p-2.5">
                  <div className="text-[10px] text-[#8fa0b3]">Range Unit</div>
                  <div className={`mt-1 text-xs font-mono-tabular font-bold flex items-center gap-1.5 ${rangeLinkStatus.text}`}>
                    <span className={`w-2 h-2 rounded-full shrink-0 ${rangeLinkStatus.dot}`} aria-hidden="true" />
                    <span className="truncate">{rangeLinkStatus.label}</span>
                  </div>
                </div>
                <div className="mg-subpanel rounded-lg p-2.5">
                  <div className="text-[10px] text-[#8fa0b3]">Backend Loop</div>
                  <div className={`mt-1 text-xs font-mono-tabular font-bold flex items-center gap-1.5 ${backendLinkStatus.text}`}>
                    <span className={`w-2 h-2 rounded-full shrink-0 ${backendLinkStatus.dot}`} aria-hidden="true" />
                    <span className="truncate">{backendLinkStatus.label}</span>
                  </div>
                </div>
              </div>

              {/* Custom SVG signal-flow diagram (each link reflects its own live/stale state) */}
              <div className="mg-subpanel rounded-lg p-2.5" aria-label="Worst-of safety rule signal flow">
                <p className="text-[10px] text-[#8fa0b3] mb-1.5">
                  Worst-of rule: picks the highest severity among camera, HC-SR04, and E-Stop (not ML sensor fusion).
                </p>
                <svg viewBox="0 0 460 72" className="w-full h-auto" role="img" aria-label="Camera and HC-SR04 inputs evaluated every second by the worst-of safety rule">
                  <rect x="4" y="14" width="114" height="44" rx="7" fill="#111821" stroke={camLinkStroke} strokeWidth="1.5" />
                  <text x="61" y="33" textAnchor="middle" fill="#eef2f6" fontSize="11" fontWeight="700" fontFamily="JetBrains Mono, monospace">CAMERA</text>
                  <text x="61" y="48" textAnchor="middle" fill={camFlowActive ? '#cbd5e1' : '#9ca3af'} fontSize="9" fontFamily="JetBrains Mono, monospace">{cameraLinkStatus.label}</text>

                  <line
                    x1="118"
                    y1="36"
                    x2="173"
                    y2="36"
                    stroke={camLinkStroke}
                    strokeWidth="2"
                    className={camFlowActive ? 'mg-flow-dash' : ''}
                    data-testid="cam-flow-line"
                    data-active={camFlowActive ? 'true' : 'false'}
                  />
                  <polygon points="173,32 181,36 173,40" fill={camLinkStroke} />

                  <rect x="181" y="8" width="98" height="56" rx="8" fill="#111821" stroke={!isServerConnected ? '#4b5563' : safetyState.risk_state === 'DANGER' ? '#ef4444' : safetyState.risk_state === 'CAUTION' ? '#f59e0b' : '#10b981'} strokeWidth="2" />
                  <text x="230" y="29" textAnchor="middle" fill="#8fa0b3" fontSize="8.5" fontFamily="JetBrains Mono, monospace">MAX RULE · 1s</text>
                  <text x="230" y="47" textAnchor="middle" fill="#eef2f6" fontSize="11.5" fontWeight="800" fontFamily="JetBrains Mono, monospace">{safetyState.risk_state}</text>

                  <line
                    x1="342"
                    y1="36"
                    x2="287"
                    y2="36"
                    stroke={rangeLinkStroke}
                    strokeWidth="2"
                    className={rangeFlowActive ? 'mg-flow-dash' : ''}
                    data-testid="range-flow-line"
                    data-active={rangeFlowActive ? 'true' : 'false'}
                  />
                  <polygon points="287,32 279,36 287,40" fill={rangeLinkStroke} />

                  <rect x="342" y="14" width="114" height="44" rx="7" fill="#111821" stroke={rangeLinkStroke} strokeWidth="1.5" />
                  <text x="399" y="33" textAnchor="middle" fill="#eef2f6" fontSize="11" fontWeight="700" fontFamily="JetBrains Mono, monospace">HC-SR04</text>
                  <text x="399" y="48" textAnchor="middle" fill={rangeFlowActive ? '#cbd5e1' : '#9ca3af'} fontSize="9" fontFamily="JetBrains Mono, monospace">{rangeZoneText}</text>
                </svg>
              </div>

              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <div className="mg-subpanel rounded-md px-2.5 py-1.5 flex justify-between gap-2">
                  <span className="text-[#8fa0b3]">Escalation</span>
                  <span className="font-mono-tabular font-bold text-red-300">Immediate</span>
                </div>
                <div className="mg-subpanel rounded-md px-2.5 py-1.5 flex justify-between gap-2">
                  <span className="text-[#8fa0b3]">Step-down hold</span>
                  <span className="font-mono-tabular font-bold text-[#eef2f6]">3.0 s</span>
                </div>
                <div className="mg-subpanel rounded-md px-2.5 py-1.5 flex justify-between gap-2">
                  <span className="text-[#8fa0b3]">Fog alone</span>
                  <span className="font-mono-tabular font-bold text-amber-300">CAUTION</span>
                </div>
                <div className="mg-subpanel rounded-md px-2.5 py-1.5 flex justify-between gap-2">
                  <span className="text-[#8fa0b3]">Server silence</span>
                  <span className="font-mono-tabular font-bold text-gray-300">3.0 s FAULT</span>
                </div>
              </div>
            </div>

            <TelemetryTrendChart data={currentTelemetry} deviceId={selectedDeviceId} />

            {/* Explainable Risk Factor Decomposition */}
            <div className="mg-panel rounded-xl p-4 shadow-lg mg-enter mg-enter-d2">
              <div className="flex items-center justify-between border-b border-[#24303e] pb-2 mb-3">
                <h3 className="text-[11px] font-mono-tabular font-bold uppercase tracking-wider text-[#8fa0b3] flex items-center gap-1.5">
                  <Cpu className="w-3.5 h-3.5 text-cyan-400" aria-hidden="true" />
                  <span>Explainable Risk Factor Decomposition</span>
                </h3>
                <span className="text-[10px] font-mono-tabular text-[#8fa0b3]">Tier 3 Scorer</span>
              </div>

              {currentAlerts.length > 0 && currentAlerts[0].evidence?.primary_risk_factors ? (
                <div className="space-y-2.5">
                  {currentAlerts[0].evidence.primary_risk_factors.map((rf, idx) => (
                    <div key={idx} className="space-y-1">
                      <div className="flex justify-between text-xs font-mono-tabular">
                        <span className="text-[#cbd5e1] capitalize">{rf.factor.replace('_', ' ')}</span>
                        <span className="text-cyan-400 font-bold">
                          {rf.contribution_pct?.toFixed(1) || (rf.raw_risk * 100).toFixed(1)}% weight
                        </span>
                      </div>
                      <div className="w-full bg-[#1f2937] rounded-full h-2 overflow-hidden">
                        <div
                          className={`h-full rounded-full mg-value-transition ${
                            rf.contribution_pct > 30 ? 'bg-amber-500' : 'bg-cyan-500'
                          }`}
                          style={{ width: `${Math.min(100, rf.contribution_pct || rf.raw_risk * 100)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-xs text-[#8fa0b3] py-3 text-center">
                  No active risk factor decomposition reported by the API.
                </div>
              )}
            </div>
          </div>

          {/* COLUMN 3: ACTIVE ALERTS & AUDITABLE TIMELINE */}
          <div className="lg:col-span-3 space-y-4 min-w-0">
            <div className="mg-panel rounded-xl p-4 shadow-lg flex flex-col min-h-[340px] max-h-[540px] mg-enter mg-enter-d3">
              <div className="flex items-center justify-between pb-2.5 border-b border-[#24303e]">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-400" aria-hidden="true" />
                  <h3 className="text-[11px] font-mono-tabular font-bold uppercase tracking-wider text-[#eef2f6]">
                    Active Alerts ({currentAlerts.length})
                  </h3>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto space-y-2.5 py-3 pr-1">
                {currentAlerts.map((alert) => {
                  const conf = alert.evidence?.confidence
                    ? `${(alert.evidence.confidence * 100).toFixed(0)}% Conf`
                    : null;
                  const isCrit = alert.severity === 'CRITICAL';
                  const accentClass = isCrit
                    ? 'border-l-red-500 bg-red-950/20 border-red-700/60'
                    : alert.severity === 'DANGER' || alert.severity === 'HIGH'
                    ? 'border-l-red-500 bg-[#161f2b] border-[#24303e]'
                    : 'border-l-amber-500 bg-[#161f2b] border-[#24303e]';

                  return (
                    <div
                      key={alert.alert_id}
                      onClick={() => {
                        setSelectedAlertForInspection(alert);
                        setIsDrawerOpen(true);
                      }}
                      className={`cursor-pointer group p-3 rounded-lg border border-l-4 transition-colors hover:border-[#334357] ${accentClass}`}
                    >
                      <div className="flex items-center justify-between mb-1.5 gap-1">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`text-[10px] font-mono-tabular font-bold uppercase px-1.5 py-0.5 rounded border ${
                              alert.severity === 'CRITICAL' || alert.severity === 'DANGER' || alert.severity === 'HIGH'
                                ? 'bg-red-950 text-red-200 border-red-700'
                                : 'bg-amber-950 text-amber-200 border-amber-700'
                            }`}
                          >
                            {alert.severity}
                          </span>
                          {alert.status === 'ACKNOWLEDGED' && (
                            <span className="text-[10px] font-mono-tabular px-1.5 py-0.5 rounded bg-blue-950 text-blue-300 border border-blue-800">
                              ACK
                            </span>
                          )}
                        </div>
                        {conf && (
                          <span className="text-[10px] font-mono-tabular text-cyan-400 font-semibold">
                            {conf}
                          </span>
                        )}
                      </div>

                      <h4 className="text-xs font-bold text-[#eef2f6] group-hover:text-amber-300 transition-colors">
                        {alert.type}
                      </h4>
                      <p className="text-[11px] text-[#cbd5e1] mt-1 leading-relaxed break-words">
                        {alert.message}
                      </p>

                      {alert.evidence?.reasons && alert.evidence.reasons.length > 0 && (
                        <div className="mt-2 p-2 rounded bg-[#0d131a] border border-[#24303e] text-[10px] font-mono-tabular space-y-1">
                          <span className="text-amber-400 font-bold block uppercase tracking-wider">
                            Reasons:
                          </span>
                          {alert.evidence.reasons.map((r, idx) => (
                            <div key={idx} className="text-[#cbd5e1] leading-tight">
                              • {r}
                            </div>
                          ))}
                        </div>
                      )}

                      {alert.evidence?.advisory && (
                        <div className="mt-1.5 p-2 rounded bg-red-950/50 border border-red-800/70 text-[10px] font-mono-tabular">
                          <span className="text-red-300 font-bold block uppercase tracking-wider mb-0.5">
                            Operator Action:
                          </span>
                          <span className="text-red-100 leading-tight block">
                            {alert.evidence.advisory}
                          </span>
                        </div>
                      )}

                      <div className="mt-2.5 flex items-center justify-between pt-2 border-t border-[#24303e] text-[10px]">
                        <span className="text-[#8fa0b3] font-mono-tabular">
                          {new Date(alert.created_at_ms).toLocaleTimeString()}
                        </span>
                        <div className="flex items-center gap-2">
                          {alert.status === 'ACTIVE' ? (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleAcknowledge(alert.alert_id);
                              }}
                              className="px-2 py-0.5 rounded bg-blue-600 hover:bg-blue-500 text-white font-semibold"
                            >
                              Ack
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleResolve(alert.alert_id);
                              }}
                              className="px-2 py-0.5 rounded bg-emerald-700 hover:bg-emerald-600 text-white font-semibold"
                            >
                              Resolve
                            </button>
                          )}
                          <span className="text-amber-400 group-hover:underline inline-flex items-center gap-0.5">
                            <span>Evidence</span>
                            <ExternalLink className="w-3 h-3" aria-hidden="true" />
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}

                {currentAlerts.length === 0 && (
                  <div className="h-full flex flex-col items-center justify-center text-center py-8 px-4 text-[#8fa0b3]">
                    <CheckCircle2 className="w-8 h-8 text-emerald-500/50 mb-2" aria-hidden="true" />
                    <p className="text-xs font-medium text-[#cbd5e1]">No active alerts for this unit.</p>
                    <p className="text-[11px] mt-0.5">
                      {isServerConnected ? 'All monitored rules clear.' : 'Waiting for backend connection.'}
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* Auditable Event Timeline */}
            <div className="mg-panel rounded-xl p-4 shadow-lg flex flex-col h-[260px] mg-enter mg-enter-d3">
              <div className="flex items-center justify-between pb-2.5 border-b border-[#24303e]">
                <div className="flex items-center gap-2">
                  <History className="w-4 h-4 text-cyan-400" aria-hidden="true" />
                  <h3 className="text-[11px] font-mono-tabular font-bold uppercase tracking-wider text-[#eef2f6]">
                    Event Timeline
                  </h3>
                </div>
                <span className="text-[10px] font-mono-tabular text-[#8fa0b3]">Session</span>
              </div>

              <div className="flex-1 overflow-y-auto space-y-2 py-3 pr-1">
                {timeline.map((ev) => (
                  <div
                    key={ev.id}
                    className="text-xs p-2.5 rounded-md bg-[#161f2b] border border-[#24303e] space-y-0.5"
                  >
                    <div className="flex justify-between items-center text-[10px]">
                      <span className="font-bold text-amber-400">{ev.title}</span>
                      <span className="text-[#8fa0b3] font-mono-tabular">
                        {new Date(ev.timestamp).toLocaleTimeString()}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#cbd5e1]">{ev.detail}</p>
                  </div>
                ))}

                {timeline.length === 0 && (
                  <div className="h-full flex items-center justify-center text-xs text-[#8fa0b3] py-6">
                    No operator events recorded this session.
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* EXPLAINABILITY INSPECTOR MODAL DRAWER */}
      <ExplainabilityDrawer
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        alert={selectedAlertForInspection}
        onAcknowledge={handleAcknowledge}
        onResolve={handleResolve}
      />
    </div>
  );
};
