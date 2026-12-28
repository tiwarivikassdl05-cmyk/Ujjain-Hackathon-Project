import React, { useEffect, useState, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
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
  LayoutDashboard,
  Compass,
  LogOut,
  ShieldCheck,
} from 'lucide-react';
import { api } from '../api/client';
import { useAuthStore } from '../store/auth_store';
import { MineGuardMark } from '../components/MineGuardMark';
import { OceanBackdrop } from '../components/OceanBackdrop';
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

type TopTab = 'overview' | 'telemetry' | 'alerts';

export const DashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const clearToken = useAuthStore((s) => s.clearToken);

  const [activeTab, setActiveTab] = useState<TopTab>('overview');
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

  const handleTabSelect = (tab: TopTab) => {
    setActiveTab(tab);
    const idMap: Record<TopTab, string> = {
      overview: 'mg-sec-overview',
      telemetry: 'mg-sec-telemetry',
      alerts: 'mg-sec-alerts',
    };
    const el = document.getElementById(idMap[tab]);
    if (el && tab !== 'overview') {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleLogout = () => {
    clearToken();
    navigate('/login');
  };

  const currentDevice = devices.find((d) => d.device_id === selectedDeviceId);
  const currentCv = selectedDeviceId ? cvData[selectedDeviceId] || null : null;
  const currentTelemetry = selectedDeviceId ? telemetryHistory[selectedDeviceId] || [] : [];
  const currentAlerts = alerts.filter((a) => !selectedDeviceId || a.device_id === selectedDeviceId);
  const isCvStale = currentDevice ? !currentDevice.online || currentCv?.pipeline_status === 'OFFLINE' : true;

  const isServerConnected = safetyState.risk_state !== 'NO DATA';
  const isNoData = !isServerConnected;
  const hasReason = (code: string) => safetyState.reasons.includes(code);

  // Per-input live flags: stale/offline sensor link stays grey & stopped even during DANGER
  const camFlowActive =
    isServerConnected &&
    !hasReason('CAMERA_NO_DATA') &&
    !hasReason('CAMERA_FAULT') &&
    !isCvStale;
  const rangeFlowActive = isServerConnected && !hasReason('RANGE_SENSOR_NO_DATA');

  const camLinkStroke = !camFlowActive
    ? '#6b7280'
    : currentCv?.risk_state === 'DANGER'
    ? '#DC2626'
    : currentCv?.risk_state === 'CAUTION'
    ? '#F59E0B'
    : '#15803D';

  const rangeLinkStroke = !rangeFlowActive
    ? '#6b7280'
    : hasReason('OBSTACLE_VERY_CLOSE')
    ? '#DC2626'
    : hasReason('OBSTACLE_AHEAD')
    ? '#F59E0B'
    : '#15803D';

  const cameraLinkLabel = !isServerConnected || hasReason('CAMERA_NO_DATA') || isCvStale
    ? 'NO DATA'
    : hasReason('CAMERA_FAULT')
    ? 'FAULT'
    : currentCv?.pipeline_status || 'REPORTING';

  const cameraRiskValue = !isServerConnected || isCvStale || !currentCv?.risk_state
    ? 'NO DATA'
    : currentCv.risk_state;

  const visibilityValue =
    !isServerConnected || isCvStale || typeof currentCv?.visibility_score !== 'number'
      ? '--'
      : `${(currentCv.visibility_score * 100).toFixed(0)}%`;

  const visibilitySub =
    !isServerConnected || isCvStale || !currentCv?.visibility_state
      ? 'NO DATA'
      : currentCv.visibility_state;

  const activeRangeZone: 'DANGER' | 'CAUTION' | 'CLEAR' | 'NO DATA' =
    !isServerConnected || hasReason('RANGE_SENSOR_NO_DATA')
      ? 'NO DATA'
      : hasReason('OBSTACLE_VERY_CLOSE')
      ? 'DANGER'
      : hasReason('OBSTACLE_AHEAD')
      ? 'CAUTION'
      : 'CLEAR';

  const rangeZoneLabel =
    activeRangeZone === 'NO DATA'
      ? 'NO DATA'
      : activeRangeZone === 'DANGER'
      ? '≤ 30 cm'
      : activeRangeZone === 'CAUTION'
      ? '31–80 cm'
      : '> 80 cm';

  const tabIndex = activeTab === 'overview' ? 0 : activeTab === 'telemetry' ? 1 : 2;
  const activeDeviceId = selectedDeviceId || 'device001';

  return (
    <div
      className="relative min-h-screen text-[#14202A] font-urbanist"
      data-no-data={isNoData ? 'true' : 'false'}
    >
      <OceanBackdrop pauseMotion={isNoData} />

      {/* FLOATING DARK PILL DOCK — LEFT (#14202A) */}
      <aside
        aria-label="Primary navigation dock"
        className="hidden lg:flex fixed left-4 top-4 bottom-4 w-[68px] rounded-[34px] bg-[#14202A] text-white flex-col items-center justify-between py-5 z-40 shadow-[0_22px_48px_-16px_rgba(20,32,42,0.55)]"
      >
        <div className="flex flex-col items-center gap-6">
          <Link
            to="/"
            className="w-11 h-11 rounded-2xl bg-white/10 border border-white/15 flex items-center justify-center hover:bg-white/15 transition-colors"
            title="MineGuard AI Dashboard"
          >
            <MineGuardMark className="w-7 h-7" />
          </Link>

          <nav className="flex flex-col items-center gap-3">
            <Link
              to="/"
              title="Dashboard"
              aria-label="Dashboard"
              className="w-12 h-12 rounded-2xl bg-[#2A6F9A] text-white flex flex-col items-center justify-center gap-0.5 shadow-md transition-colors"
            >
              <LayoutDashboard className="w-5 h-5" aria-hidden="true" />
              <span className="text-[9px] font-semibold">Dash</span>
            </Link>

            <Link
              to={`/devices/${activeDeviceId}`}
              title="Device Detail"
              aria-label="Device"
              className="w-12 h-12 rounded-2xl text-white/70 hover:text-white hover:bg-white/10 flex flex-col items-center justify-center gap-0.5 transition-colors"
            >
              <Cpu className="w-5 h-5" aria-hidden="true" />
              <span className="text-[9px] font-semibold">Device</span>
            </Link>

            <Link
              to="/overview"
              title="Overview"
              aria-label="Overview"
              className="w-12 h-12 rounded-2xl text-white/70 hover:text-white hover:bg-white/10 flex flex-col items-center justify-center gap-0.5 transition-colors"
            >
              <Compass className="w-5 h-5" aria-hidden="true" />
              <span className="text-[9px] font-semibold">Info</span>
            </Link>
          </nav>
        </div>

        <button
          type="button"
          onClick={handleLogout}
          title="Logout"
          aria-label="Logout"
          className="w-11 h-11 rounded-2xl text-white/65 hover:text-white hover:bg-white/10 flex items-center justify-center transition-colors"
        >
          <LogOut className="w-4 h-4" aria-hidden="true" />
        </button>
      </aside>

      {/* MAIN CONTENT SHELL */}
      <div className="relative z-10 lg:pl-[98px] pr-4 pl-4 sm:pr-6 sm:pl-6 lg:pr-6 pt-3 pb-6 max-w-[1520px] mx-auto space-y-3.5">
        {/* TOP BAR — Logo, sliding pill tabs, oversized Emergency Stop & Resume */}
        <header className="oc-pill-bar rounded-[24px] px-4 py-2.5 flex flex-wrap xl:flex-nowrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#14202A] flex items-center justify-center shrink-0">
              <MineGuardMark className="w-6 h-6" />
            </div>
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-lg font-extrabold tracking-tight text-[#14202A] truncate">
                MineGuard AI
              </span>
              <span className="text-[10px] font-mono-tabular font-bold px-2 py-0.5 rounded-full bg-[#173F5F] text-white shrink-0">
                SIH26007
              </span>
            </div>
          </div>

          {/* Sliding pill tabs */}
          <div
            role="tablist"
            aria-label="Dashboard sections"
            className="relative hidden md:grid grid-cols-3 p-1 rounded-full bg-[#14202A]/8 border border-white/80 min-w-[280px]"
          >
            <span
              aria-hidden="true"
              className="absolute top-1 bottom-1 left-1 w-[calc(33.333%-2.67px)] rounded-full bg-[#14202A] shadow-sm transition-transform duration-200 ease-out"
              style={{ transform: `translateX(${tabIndex * 100}%)` }}
            />
            {(['overview', 'telemetry', 'alerts'] as TopTab[]).map((tab) => (
              <button
                key={tab}
                type="button"
                role="tab"
                aria-selected={activeTab === tab}
                onClick={() => handleTabSelect(tab)}
                className={`relative z-10 px-4 py-1.5 rounded-full text-xs font-bold capitalize transition-colors ${
                  activeTab === tab ? 'text-white' : 'text-[#4A6072] hover:text-[#14202A]'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>

          {/* Oversized Emergency Stop & Resume (always visible at 1366x768) */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleEmergencyStop}
              disabled={commandBusy !== null}
              className="min-h-[44px] px-5 sm:px-6 rounded-full bg-[#DC2626] hover:bg-[#b91c1c] active:bg-[#991b1b] disabled:opacity-60 text-white border border-white/40 shadow-[0_10px_24px_-8px_rgba(220,38,38,0.55)] text-xs sm:text-sm font-extrabold uppercase tracking-wider inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <OctagonAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{commandBusy === 'estop' ? 'Sending...' : 'Emergency Stop'}</span>
            </button>
            <button
              type="button"
              onClick={handleResume}
              disabled={commandBusy !== null}
              className="min-h-[44px] px-5 sm:px-6 rounded-full bg-[#15803D] hover:bg-[#166534] active:bg-[#14532d] disabled:opacity-60 text-white border border-white/40 shadow-[0_10px_24px_-8px_rgba(21,128,61,0.45)] text-xs sm:text-sm font-extrabold uppercase tracking-wider inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Play className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{commandBusy === 'resume' ? 'Sending...' : 'Resume'}</span>
            </button>
            <button
              type="button"
              onClick={fetchData}
              className="min-h-[44px] px-3 rounded-full bg-white/75 hover:bg-white text-[#173F5F] border border-white/90 text-xs font-mono-tabular inline-flex items-center gap-1.5 transition-colors"
              title="Refresh telemetry"
            >
              <RefreshCw className="w-4 h-4" aria-hidden="true" />
              <span className="hidden 2xl:inline">
                {lastRefreshed ? lastRefreshed.toLocaleTimeString() : 'Sync'}
              </span>
            </button>
          </div>
        </header>

        {/* Mobile navigation strip */}
        <div className="flex lg:hidden items-center gap-2 overflow-x-auto pb-1">
          <Link to="/" className="px-3.5 py-1.5 rounded-full bg-[#14202A] text-white text-xs font-bold shrink-0">
            Dashboard
          </Link>
          <Link to={`/devices/${activeDeviceId}`} className="px-3.5 py-1.5 rounded-full bg-white/75 text-[#14202A] text-xs font-bold border border-white shrink-0">
            Device
          </Link>
          <Link to="/overview" className="px-3.5 py-1.5 rounded-full bg-white/75 text-[#14202A] text-xs font-bold border border-white shrink-0">
            Overview
          </Link>
        </div>

        {/* Feedback / Error Banners */}
        {(error || commandFeedback) && (
          <div className="flex flex-wrap gap-2">
            {commandFeedback && (
              <div
                role="alert"
                className={`px-4 py-2 rounded-full border text-xs font-bold shadow-sm ${
                  commandFeedback.tone === 'ok'
                    ? 'bg-[#15803D] border-white/40 text-white'
                    : 'bg-[#DC2626] border-white/40 text-white'
                }`}
              >
                {commandFeedback.text}
              </div>
            )}
            {error && (
              <div className="px-4 py-2 rounded-full bg-[#DC2626]/12 border border-[#DC2626]/40 text-[#991b1b] text-xs font-bold">
                {error}
              </div>
            )}
          </div>
        )}

        {/* PAGE TITLE & DEVICE SELECTOR */}
        <div id="mg-sec-overview" className="flex flex-col md:flex-row md:items-end justify-between gap-2.5 pt-1">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#14202A] leading-tight">
              Safety Command
            </h1>
            <p className="text-xs sm:text-sm text-[#4A6072]">
              Driver-assistance warning console for low visibility · warns driver only, does not brake a vehicle
            </p>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
            {devices.length > 0 ? (
              devices.map((d) => (
                <button
                  key={d.device_id}
                  type="button"
                  onClick={() => setSelectedDeviceId(d.device_id)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-colors shrink-0 inline-flex items-center gap-2 border ${
                    selectedDeviceId === d.device_id
                      ? 'bg-[#173F5F] text-white border-[#173F5F] shadow-sm'
                      : 'bg-white/75 text-[#14202A] border-white hover:bg-white'
                  }`}
                >
                  <span
                    className={`w-2 h-2 rounded-full ${d.online ? 'bg-[#15803D]' : 'bg-[#6B7280]'}`}
                    aria-hidden="true"
                  />
                  <span>{d.name || d.device_id}</span>
                  <span className="font-mono-tabular text-[10px] opacity-80">({d.device_id})</span>
                </button>
              ))
            ) : (
              <span className="px-3.5 py-1.5 rounded-full bg-white/70 border border-white text-xs font-mono-tabular text-[#4A6072]">
                Vehicle: {activeDeviceId}
              </span>
            )}
          </div>
        </div>

        {/* FULL-WIDTH SAFETY STATUS BANNER (MOST PROMINENT ELEMENT) */}
        <SafetyBanner onStateChange={handleSafetyStateChange} />

        {/* FOUR SOLID OCEAN METRIC TILES (NO COUNT-UP ANIMATIONS) */}
        <section aria-label="Primary sensor metrics" className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          {/* Tile 1: #9FCBEF — Distance Zone */}
          <div className={`rounded-[22px] p-4 shadow-[0_14px_30px_-20px_rgba(20,32,42,0.35)] border border-white/50 flex flex-col justify-between ${isNoData ? '' : 'mg-enter mg-enter-d1'}`} style={{ backgroundColor: '#9FCBEF' }}>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#173F5F]">
                Distance Zone
              </span>
              <Radio className="w-4 h-4 text-[#173F5F]" aria-hidden="true" />
            </div>
            <div className="mt-2 flex items-baseline justify-between gap-2">
              <span className="text-2xl sm:text-3xl font-extrabold font-mono-tabular text-[#14202A] leading-none">
                {rangeZoneLabel}
              </span>
              {activeRangeZone !== 'NO DATA' && (
                <span className="text-[11px] font-bold text-[#173F5F]">{activeRangeZone}</span>
              )}
            </div>
            <div
              className="grid grid-cols-3 gap-1 mt-2.5"
              role="group"
              aria-label="Discrete range threshold zones"
            >
              <div
                data-testid="zone-danger"
                data-active={activeRangeZone === 'DANGER' ? 'true' : 'false'}
                className={`rounded-full h-2 ${activeRangeZone === 'DANGER' ? 'bg-[#DC2626]' : 'bg-[#14202A]/15'}`}
                title="DANGER ≤ 30 cm"
              />
              <div
                data-testid="zone-caution"
                data-active={activeRangeZone === 'CAUTION' ? 'true' : 'false'}
                className={`rounded-full h-2 ${activeRangeZone === 'CAUTION' ? 'bg-[#F59E0B]' : 'bg-[#14202A]/15'}`}
                title="CAUTION 31–80 cm"
              />
              <div
                data-testid="zone-clear"
                data-active={activeRangeZone === 'CLEAR' ? 'true' : 'false'}
                className={`rounded-full h-2 ${activeRangeZone === 'CLEAR' ? 'bg-[#15803D]' : 'bg-[#14202A]/15'}`}
                title="CLEAR > 80 cm"
              />
            </div>
          </div>

          {/* Tile 2: #9FDCE0 — Visibility */}
          <div className={`rounded-[22px] p-4 shadow-[0_14px_30px_-20px_rgba(20,32,42,0.35)] border border-white/50 flex flex-col justify-between ${isNoData ? '' : 'mg-enter mg-enter-d2'}`} style={{ backgroundColor: '#9FDCE0' }}>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#173F5F]">
                Visibility
              </span>
              <Eye className="w-4 h-4 text-[#173F5F]" aria-hidden="true" />
            </div>
            <div className="mt-2 flex items-baseline justify-between gap-2">
              <span className="text-2xl sm:text-3xl font-extrabold font-mono-tabular text-[#14202A] leading-none">
                {visibilityValue}
              </span>
              <span className="text-[11px] font-bold font-mono-tabular text-[#173F5F]">
                {visibilitySub}
              </span>
            </div>
            <div className="mt-2 text-[11px] font-medium text-[#173F5F]">
              Optical contrast index
            </div>
          </div>

          {/* Tile 3: #CFE3F5 — Camera Risk */}
          <div className={`rounded-[22px] p-4 shadow-[0_14px_30px_-20px_rgba(20,32,42,0.35)] border border-white/50 flex flex-col justify-between ${isNoData ? '' : 'mg-enter mg-enter-d3'}`} style={{ backgroundColor: '#CFE3F5' }}>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#173F5F]">
                Camera Risk
              </span>
              <ShieldCheck className="w-4 h-4 text-[#173F5F]" aria-hidden="true" />
            </div>
            <div className="mt-2 flex items-baseline justify-between gap-2">
              <span className="text-2xl sm:text-3xl font-extrabold font-mono-tabular text-[#14202A] leading-none">
                {cameraRiskValue}
              </span>
              <span className="text-[11px] font-bold font-mono-tabular text-[#173F5F]">
                {cameraLinkLabel}
              </span>
            </div>
            <div className="mt-2 text-[11px] font-medium text-[#173F5F]">
              YOLOv8n node status
            </div>
          </div>

          {/* Tile 4: #8FC6D6 — Device Status */}
          <div className={`rounded-[22px] p-4 shadow-[0_14px_30px_-20px_rgba(20,32,42,0.35)] border border-white/50 flex flex-col justify-between ${isNoData ? '' : 'mg-enter mg-enter-d4'}`} style={{ backgroundColor: '#8FC6D6' }}>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#173F5F]">
                Device Status
              </span>
              <Cpu className="w-4 h-4 text-[#173F5F]" aria-hidden="true" />
            </div>
            <div className="mt-2 flex items-baseline justify-between gap-2">
              <span className="text-2xl sm:text-3xl font-extrabold font-mono-tabular text-[#14202A] leading-none">
                {currentDevice ? (currentDevice.online ? 'ONLINE' : 'OFFLINE') : 'NO DATA'}
              </span>
              <span className="text-[11px] font-bold font-mono-tabular text-[#173F5F]">
                {activeDeviceId}
              </span>
            </div>
            <div className="mt-2 text-[11px] font-medium text-[#173F5F]">
              {alerts.length} active {alerts.length === 1 ? 'alert' : 'alerts'} fleet-wide
            </div>
          </div>
        </section>

        {/* PRIMARY PANELS GRID */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* LEFT: Hazard Radar (5 cols) */}
          <div className="lg:col-span-5 min-w-0">
            <HazardRadar cvData={currentCv} isStale={isCvStale} pauseMotion={isNoData} />
          </div>

          {/* CENTER: Worst-of Signal Flow + Active Alerts (4 cols) */}
          <div className="lg:col-span-4 space-y-4 min-w-0">
            {/* Worst-of Signal Flow Panel */}
            <div className={`oc-panel p-4 space-y-2.5 ${isNoData ? '' : 'mg-enter mg-enter-d2'}`}>
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-[#14202A]">Worst-of Rule Flow</h3>
                <span className="text-[10px] font-mono-tabular text-[#4A6072] font-semibold">
                  MAX RULE · 1 s
                </span>
              </div>
              <svg
                viewBox="0 0 460 72"
                className="w-full h-auto"
                role="img"
                aria-label="Camera and HC-SR04 inputs evaluated every second by the worst-of safety rule"
              >
                <rect x="4" y="14" width="114" height="44" rx="10" fill="rgba(255,255,255,0.85)" stroke={camLinkStroke} strokeWidth="2" />
                <text x="61" y="33" textAnchor="middle" fill="#14202A" fontSize="11" fontWeight="700" fontFamily="JetBrains Mono, monospace">CAMERA</text>
                <text x="61" y="48" textAnchor="middle" fill={camFlowActive ? '#173F5F' : '#6b7280'} fontSize="9" fontFamily="JetBrains Mono, monospace">{cameraLinkLabel}</text>

                <line
                  x1="118"
                  y1="36"
                  x2="173"
                  y2="36"
                  stroke={camLinkStroke}
                  strokeWidth="2.2"
                  className={camFlowActive && !isNoData ? 'mg-flow-dash' : ''}
                  data-testid="cam-flow-line"
                  data-active={camFlowActive ? 'true' : 'false'}
                />
                <polygon points="173,32 181,36 173,40" fill={camLinkStroke} />

                <rect
                  x="181"
                  y="8"
                  width="98"
                  height="56"
                  rx="12"
                  fill="#14202A"
                  stroke={
                    !isServerConnected
                      ? '#6B7280'
                      : safetyState.risk_state === 'DANGER'
                      ? '#DC2626'
                      : safetyState.risk_state === 'CAUTION'
                      ? '#F59E0B'
                      : '#15803D'
                  }
                  strokeWidth="2.5"
                />
                <text x="230" y="29" textAnchor="middle" fill="#CFE3F5" fontSize="8.5" fontFamily="JetBrains Mono, monospace">MAX RULE · 1s</text>
                <text x="230" y="47" textAnchor="middle" fill="#FFFFFF" fontSize="11.5" fontWeight="800" fontFamily="JetBrains Mono, monospace">{safetyState.risk_state}</text>

                <line
                  x1="342"
                  y1="36"
                  x2="287"
                  y2="36"
                  stroke={rangeLinkStroke}
                  strokeWidth="2.2"
                  className={rangeFlowActive && !isNoData ? 'mg-flow-dash' : ''}
                  data-testid="range-flow-line"
                  data-active={rangeFlowActive ? 'true' : 'false'}
                />
                <polygon points="287,32 279,36 287,40" fill={rangeLinkStroke} />

                <rect x="342" y="14" width="114" height="44" rx="10" fill="rgba(255,255,255,0.85)" stroke={rangeLinkStroke} strokeWidth="2" />
                <text x="399" y="33" textAnchor="middle" fill="#14202A" fontSize="11" fontWeight="700" fontFamily="JetBrains Mono, monospace">HC-SR04</text>
                <text x="399" y="48" textAnchor="middle" fill={rangeFlowActive ? '#173F5F' : '#6b7280'} fontSize="9" fontFamily="JetBrains Mono, monospace">{rangeZoneLabel}</text>
              </svg>
              <p className="text-[11px] text-[#4A6072]">
                Escalates immediately; waits 3.0 s of all-clear before stepping down. Fog alone raises CAUTION.
              </p>
            </div>

            {/* Active Alerts Panel */}
            <div id="mg-sec-alerts" className={`oc-panel p-4 flex flex-col min-h-[240px] max-h-[360px] ${isNoData ? '' : 'mg-enter mg-enter-d3'}`}>
              <div className="flex items-center justify-between pb-2.5 border-b border-[#14202A]/10">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-[#173F5F]" aria-hidden="true" />
                  <h3 className="text-sm font-bold text-[#14202A]">
                    Active Alerts ({currentAlerts.length})
                  </h3>
                </div>
                <Link to="/alerts" className="text-[11px] font-bold text-[#2A6F9A] hover:underline">
                  View all
                </Link>
              </div>

              <div className="flex-1 overflow-y-auto space-y-2.5 pt-3 pr-1">
                {currentAlerts.map((alert) => {
                  const isCrit =
                    alert.severity === 'CRITICAL' || alert.severity === 'DANGER' || alert.severity === 'HIGH';
                  return (
                    <div
                      key={alert.alert_id}
                      onClick={() => {
                        setSelectedAlertForInspection(alert);
                        setIsDrawerOpen(true);
                      }}
                      className={`oc-subpanel cursor-pointer p-3 border-l-4 hover:bg-white/90 transition-colors ${
                        isCrit ? 'border-l-[#DC2626]' : 'border-l-[#F59E0B]'
                      } ${isNoData ? '' : 'oc-alert-slide'}`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span
                          className={`text-[10px] font-mono-tabular font-bold uppercase px-2 py-0.5 rounded-full ${
                            isCrit ? 'bg-[#DC2626] text-white' : 'bg-[#F59E0B] text-[#14202A]'
                          }`}
                        >
                          {alert.severity}
                        </span>
                        <span className="text-[10px] font-mono-tabular text-[#4A6072]">
                          {new Date(alert.created_at_ms).toLocaleTimeString()}
                        </span>
                      </div>
                      <h4 className="text-xs font-bold text-[#14202A]">{alert.type}</h4>
                      <p className="text-[11px] text-[#4A6072] mt-0.5 break-words">{alert.message}</p>
                      <div className="mt-2 flex items-center justify-end gap-2">
                        {alert.status === 'ACTIVE' ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleAcknowledge(alert.alert_id);
                            }}
                            className="px-2.5 py-0.5 rounded-full bg-[#2A6F9A] hover:bg-[#173F5F] text-white text-[10px] font-bold"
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
                            className="px-2.5 py-0.5 rounded-full bg-[#15803D] hover:bg-[#166534] text-white text-[10px] font-bold"
                          >
                            Resolve
                          </button>
                        )}
                        <span className="text-[10px] font-bold text-[#2A6F9A] inline-flex items-center gap-0.5">
                          <span>Evidence</span>
                          <ExternalLink className="w-3 h-3" aria-hidden="true" />
                        </span>
                      </div>
                    </div>
                  );
                })}

                {currentAlerts.length === 0 && (
                  <div className="h-full flex flex-col items-center justify-center text-center py-8 px-4 text-[#4A6072]">
                    <CheckCircle2 className="w-8 h-8 text-[#15803D]/60 mb-2" aria-hidden="true" />
                    <p className="text-xs font-bold text-[#14202A]">No active alerts for this unit.</p>
                    <p className="text-[11px] mt-0.5">
                      {isServerConnected ? 'All monitored rules clear.' : 'Waiting for backend connection.'}
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* RIGHT: Event Timeline + Risk Factors (3 cols) */}
          <div className="lg:col-span-3 space-y-4 min-w-0">
            <div className={`oc-panel p-4 flex flex-col h-[220px] ${isNoData ? '' : 'mg-enter mg-enter-d3'}`}>
              <div className="flex items-center justify-between pb-2.5 border-b border-[#14202A]/10">
                <div className="flex items-center gap-2">
                  <History className="w-4 h-4 text-[#2A6F9A]" aria-hidden="true" />
                  <h3 className="text-sm font-bold text-[#14202A]">Event Timeline</h3>
                </div>
                <span className="text-[10px] font-mono-tabular text-[#4A6072]">Session</span>
              </div>

              <div className="flex-1 overflow-y-auto space-y-2 pt-3 pr-1">
                {timeline.map((ev) => (
                  <div key={ev.id} className="oc-subpanel p-2.5 space-y-0.5">
                    <div className="flex justify-between items-center text-[10px]">
                      <span className="font-bold text-[#173F5F]">{ev.title}</span>
                      <span className="text-[#4A6072] font-mono-tabular">
                        {new Date(ev.timestamp).toLocaleTimeString()}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#4A6072]">{ev.detail}</p>
                  </div>
                ))}

                {timeline.length === 0 && (
                  <div className="h-full flex items-center justify-center text-xs text-[#4A6072] py-6 text-center">
                    No operator events recorded this session.
                  </div>
                )}
              </div>
            </div>

            <div className={`oc-panel p-4 space-y-3 ${isNoData ? '' : 'mg-enter mg-enter-d4'}`}>
              <div className="flex items-center justify-between pb-2 border-b border-[#14202A]/10">
                <div className="flex items-center gap-2">
                  <Cpu className="w-4 h-4 text-[#2A6F9A]" aria-hidden="true" />
                  <h3 className="text-sm font-bold text-[#14202A]">Risk Factors</h3>
                </div>
                <span className="text-[10px] font-mono-tabular text-[#4A6072]">API evidence</span>
              </div>

              {currentAlerts.length > 0 && currentAlerts[0].evidence?.primary_risk_factors ? (
                <div className="space-y-2.5">
                  {currentAlerts[0].evidence.primary_risk_factors.map((rf, idx) => (
                    <div key={idx} className="space-y-1">
                      <div className="flex justify-between text-xs font-mono-tabular">
                        <span className="text-[#14202A] font-semibold capitalize">
                          {rf.factor.replace('_', ' ')}
                        </span>
                        <span className="text-[#2A6F9A] font-bold">
                          {rf.contribution_pct?.toFixed(1) || (rf.raw_risk * 100).toFixed(1)}%
                        </span>
                      </div>
                      <div className="w-full bg-[#14202A]/10 rounded-full h-2 overflow-hidden">
                        <div
                          className="h-full rounded-full mg-value-transition bg-[#2A6F9A]"
                          style={{ width: `${Math.min(100, rf.contribution_pct || rf.raw_risk * 100)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-xs text-[#4A6072] py-4 text-center">
                  No risk factor decomposition reported by the API.
                </div>
              )}
            </div>
          </div>
        </div>

        {/* TELEMETRY TREND (full-width rounded glass panel) */}
        <section id="mg-sec-telemetry">
          <TelemetryTrendChart
            data={currentTelemetry}
            deviceId={activeDeviceId}
            pauseMotion={isNoData}
          />
        </section>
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
