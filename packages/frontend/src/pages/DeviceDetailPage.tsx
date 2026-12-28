import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, Activity, Eye, ShieldCheck, Camera, AlertTriangle } from 'lucide-react';
import api from '../api/axios_client';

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
  created_at?: number;
}

export const DeviceDetailPage: React.FC = () => {
  const { deviceId } = useParams<{ deviceId: string }>();
  const navigate = useNavigate();
  const [device, setDevice] = useState<Device | null>(null);
  const [latestCv, setLatestCv] = useState<CVTelemetry | null>(null);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [error, setError] = useState<string | null>(null);

  const fetchData = async () => {
    try {
      const devRes = await api.get(`/devices/${deviceId}`);
      setDevice(devRes.data);
      
      try {
        const cvTargetId = deviceId === 'device001' ? 'CAM_MINE_01' : deviceId;
        const cvRes = await api.get(`/devices/${cvTargetId}/cv/latest`);
        setLatestCv(cvRes.data);
      } catch {
        setLatestCv(null);
      }

      try {
        const alertRes = await api.get('/alerts');
        const activeAlerts = (alertRes.data.alerts || []).filter(
          (a: Alert) => a.device_id === deviceId && a.status === 'ACTIVE'
        );
        setAlerts(activeAlerts);
      } catch {
        setAlerts([]);
      }

      setError(null);
    } catch (err) {
      console.error(err);
      setError('Device not found or backend unavailable.');
      setDevice(null);
      setLatestCv(null);
    }
  };

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 2000);
    return () => clearInterval(interval);
  }, [deviceId]);

  if (error) return <div className="p-8 max-w-7xl mx-auto text-red-400 font-bold bg-red-900/30 rounded border border-red-800">{error}</div>;
  if (!device) return <div className="p-8 max-w-7xl mx-auto text-gray-400 font-mono">Loading MineGuard device details...</div>;

  const isStale = latestCv ? (Date.now() - latestCv.timestamp_ms > 10000) : true;
  const pipelineStatus = isStale ? 'OFFLINE (STALE)' : (latestCv?.pipeline_status || 'UNKNOWN');
  const displayRisk = isStale ? 'UNKNOWN' : (latestCv?.risk_state || 'UNKNOWN');

  const getRiskBadgeClass = (risk: string, pipeline: string, stale: boolean) => {
    if (stale || pipeline === 'OFFLINE' || pipeline === 'OFFLINE (STALE)') {
      return 'bg-gray-700 text-gray-300 border-gray-600';
    }
    if (pipeline === 'DEGRADED') {
      return 'bg-yellow-900/60 text-yellow-300 border-yellow-700';
    }
    switch (risk) {
      case 'SAFE':
        return 'bg-green-900/60 text-green-300 border-green-700';
      case 'CAUTION':
        return 'bg-yellow-900/60 text-yellow-300 border-yellow-700';
      case 'DANGER':
        return 'bg-red-900/60 text-red-300 border-red-700 animate-pulse';
      default:
        return 'bg-gray-700 text-gray-300 border-gray-600';
    }
  };

  return (
    <div className="p-8 max-w-7xl mx-auto space-y-6">
      <button onClick={() => navigate(-1)} className="text-gray-400 hover:text-white flex items-center text-sm font-medium mb-4">
        <ArrowLeft className="w-4 h-4 mr-2" /> Back to Dashboard
      </button>

      {/* HEADER */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between bg-gray-800 p-6 rounded-xl border border-gray-700 gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-wide">{device.name}</h1>
          <p className="text-sm text-gray-400 font-mono mt-1">{device.device_id}</p>
        </div>
        <div className="flex items-center space-x-3">
          <div className={`px-4 py-1.5 rounded-full border text-xs font-bold uppercase tracking-wider ${getRiskBadgeClass(displayRisk, pipelineStatus, isStale)}`}>
            {displayRisk}
          </div>
        </div>
      </div>

      {/* KEY METRIC CARDS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        <MetricCard
          title="Visibility State"
          value={isStale ? '--' : (latestCv?.visibility_state || '--')}
          unit={latestCv?.visibility_score != null && !isStale ? `Score: ${latestCv.visibility_score.toFixed(2)}` : ''}
          icon={<Eye />}
        />
        <MetricCard
          title="Risk Assessment"
          value={displayRisk}
          unit={latestCv?.reason_codes && latestCv.reason_codes.length > 0 && !isStale ? latestCv.reason_codes.join(', ') : 'No active reasons'}
          icon={<ShieldCheck />}
        />
        <MetricCard
          title="Camera Pipeline"
          value={pipelineStatus}
          unit={device.online ? 'Device Online' : 'Device Offline'}
          icon={<Camera />}
        />
        <MetricCard
          title="Telemetry Sequence"
          value={latestCv ? `#${latestCv.sequence_no}` : '--'}
          unit={latestCv ? `${((Date.now() - latestCv.timestamp_ms) / 1000).toFixed(1)}s ago` : ''}
          icon={<Activity />}
        />
      </div>

      {/* DETECTED HAZARDS (OBJECTS) */}
      <div className="bg-gray-800 p-6 rounded-xl border border-gray-700 space-y-4">
        <h2 className="text-sm font-bold uppercase text-gray-400 tracking-wider">Detected Hazards (Objects)</h2>
        {!isStale && latestCv?.objects && latestCv.objects.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {latestCv.objects.map((obj, idx) => (
              <div key={idx} className="flex justify-between items-center bg-gray-900 p-3.5 rounded-lg border border-gray-700">
                <div>
                  <span className="text-white font-bold uppercase text-sm">{obj.class}</span>
                  <span className="text-xs text-gray-400 font-mono ml-2">({(obj.confidence * 100).toFixed(0)}% conf)</span>
                </div>
                <span className={`text-xs font-bold px-2.5 py-1 rounded border ${
                  obj.proximity === 'CLOSE'
                    ? 'bg-red-900/50 text-red-300 border-red-800'
                    : obj.proximity === 'MEDIUM'
                    ? 'bg-yellow-900/50 text-yellow-300 border-yellow-800'
                    : 'bg-green-900/50 text-green-300 border-green-800'
                }`}>
                  {obj.proximity || 'UNKNOWN'}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <div className="text-gray-500 italic text-sm">
            {isStale ? 'No recent telemetry data available.' : 'No hazards or obstacles detected in current field of view.'}
          </div>
        )}
      </div>

      {/* ACTIVE ALERTS FOR THIS DEVICE */}
      <div className="bg-gray-800 p-6 rounded-xl border border-gray-700 space-y-4">
        <h2 className="text-sm font-bold uppercase text-gray-400 tracking-wider flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-yellow-500" /> Active Safety Alerts
        </h2>
        {alerts.length > 0 ? (
          <div className="space-y-2">
            {alerts.map(a => (
              <div
                key={a.alert_id}
                className={`p-3 rounded-lg border flex items-center justify-between text-xs ${
                  a.severity === 'CRITICAL'
                    ? 'bg-red-900/30 border-red-800 text-red-300'
                    : 'bg-yellow-900/30 border-yellow-800 text-yellow-300'
                }`}
              >
                <div>
                  <span className="font-bold mr-2">[{a.severity}] {a.type}</span>
                  <span>{a.message}</span>
                </div>
                <span className="font-mono text-gray-400 text-[11px]">{a.alert_id}</span>
              </div>
            ))}
          </div>
        ) : (
          <div className="text-gray-500 italic text-sm">No active alerts for this device.</div>
        )}
      </div>
      
      {latestCv && latestCv.timestamp_ms && (
        <p className="text-xs text-gray-500 text-right font-mono">
          Latest Telemetry: {new Date(latestCv.timestamp_ms).toLocaleString()}
        </p>
      )}
    </div>
  );
};

const MetricCard = ({ title, value, unit, icon }: { title: string; value: string; unit?: string; icon?: React.ReactNode }) => (
  <div className="bg-gray-800 p-6 rounded-xl border border-gray-700">
    <div className="flex items-center justify-between text-gray-400 mb-3">
      <span className="text-xs font-semibold uppercase tracking-wider">{title}</span>
      {icon && <div className="text-gray-400">{icon}</div>}
    </div>
    <div className="flex flex-col">
      <span className="text-2xl font-bold text-white tracking-tight">{value}</span>
      {unit && <span className="text-xs text-gray-400 mt-1 font-mono">{unit}</span>}
    </div>
  </div>
);
