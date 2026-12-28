import React, { useEffect, useState } from 'react';
import { api } from '../api/client';
import { CheckCircle, XCircle, AlertTriangle, ShieldAlert, Cpu, ExternalLink, Filter } from 'lucide-react';
import { ExplainabilityDrawer, AlertEvidence } from '../components/ExplainabilityDrawer';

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

export const AlertsPage: React.FC = () => {
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [filterStatus, setFilterStatus] = useState<'ALL' | 'ACTIVE' | 'RESOLVED'>('ACTIVE');
  const [selectedAlert, setSelectedAlert] = useState<AlertItem | null>(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState<boolean>(false);

  const fetchAlerts = async () => {
    try {
      const res = await api.get('/alerts');
      setAlerts(res.data.alerts || []);
      setError(null);
    } catch (err) {
      console.error(err);
      setError('Failed to fetch alerts from backend.');
    }
  };

  useEffect(() => {
    fetchAlerts();
    const int = setInterval(fetchAlerts, 2000);
    return () => clearInterval(int);
  }, []);

  const handleAck = async (id: string) => {
    try {
      await api.post(`/alerts/${id}/acknowledge`, { note: 'Operator acknowledged' });
      fetchAlerts();
      if (selectedAlert?.alert_id === id) {
        setIsDrawerOpen(false);
      }
    } catch (err) {
      console.error(err);
      setError('Failed to acknowledge alert.');
    }
  };

  const handleResolve = async (id: string) => {
    try {
      await api.post(`/alerts/${id}/resolve`, { resolution_note: 'Resolved and cleared' });
      fetchAlerts();
      if (selectedAlert?.alert_id === id) {
        setIsDrawerOpen(false);
      }
    } catch (err) {
      console.error(err);
      setError('Failed to resolve alert.');
    }
  };

  const filteredAlerts = alerts.filter((a) => {
    if (filterStatus === 'ACTIVE') return a.status === 'ACTIVE';
    if (filterStatus === 'RESOLVED') return a.status === 'RESOLVED';
    return true;
  });

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2">
            <h1 className="text-2xl font-black tracking-wide text-white">Mine Safety Alerts Feed</h1>
            <span className="text-xs bg-amber-500/20 text-amber-300 border border-amber-500/40 px-2 py-0.5 rounded font-mono">
              Explainable AI
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            Real-time feed of multi-tier vision and sensor safety alerts with empirical evidence
          </p>
        </div>

        {/* Filter controls */}
        <div className="flex items-center space-x-2 bg-slate-900 border border-slate-800 p-1 rounded-lg">
          <Filter className="w-4 h-4 text-slate-400 ml-2" />
          <button
            onClick={() => setFilterStatus('ACTIVE')}
            className={`px-3 py-1 rounded text-xs font-mono font-medium transition-colors ${
              filterStatus === 'ACTIVE'
                ? 'bg-amber-500 text-slate-950 font-bold'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            Active ({alerts.filter((a) => a.status === 'ACTIVE').length})
          </button>
          <button
            onClick={() => setFilterStatus('RESOLVED')}
            className={`px-3 py-1 rounded text-xs font-mono font-medium transition-colors ${
              filterStatus === 'RESOLVED'
                ? 'bg-amber-500 text-slate-950 font-bold'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            Resolved ({alerts.filter((a) => a.status === 'RESOLVED').length})
          </button>
          <button
            onClick={() => setFilterStatus('ALL')}
            className={`px-3 py-1 rounded text-xs font-mono font-medium transition-colors ${
              filterStatus === 'ALL'
                ? 'bg-amber-500 text-slate-950 font-bold'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            All ({alerts.length})
          </button>
        </div>
      </div>

      {error && (
        <div className="text-red-400 font-bold bg-red-950/60 border border-red-800 px-4 py-2 rounded-lg text-sm">
          {error}
        </div>
      )}

      {/* Alerts list */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-xl overflow-hidden shadow-xl">
        <div className="divide-y divide-slate-800">
          {filteredAlerts.map((alert) => {
            const ev = alert.evidence;
            const confidence = typeof ev?.confidence === 'number' ? (ev.confidence * 100).toFixed(1) : null;
            const reasons = ev?.reasons || [];
            const advisory = ev?.advisory;

            return (
              <div
                key={alert.alert_id}
                className="p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-slate-850/50 transition-colors"
              >
                <div className="space-y-2 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`px-2.5 py-0.5 rounded text-[11px] font-bold uppercase tracking-wider ${
                        alert.severity === 'CRITICAL'
                          ? 'bg-rose-950 text-rose-300 border border-rose-800'
                          : alert.severity === 'DANGER' || alert.severity === 'HIGH'
                          ? 'bg-red-950 text-red-300 border border-red-800'
                          : 'bg-amber-950 text-amber-300 border border-amber-800'
                      }`}
                    >
                      {alert.severity}
                    </span>

                    {confidence !== null && (
                      <span className="text-cyan-400 font-mono text-xs px-2 py-0.5 rounded bg-cyan-950/60 border border-cyan-800">
                        Conf: {confidence}%
                      </span>
                    )}

                    <span className="text-slate-300 font-mono text-xs px-2 py-0.5 rounded bg-slate-800 border border-slate-700">
                      {alert.device_id}
                    </span>

                    <span className="text-slate-500 text-xs font-mono">
                      {new Date(alert.created_at_ms).toLocaleString()}
                    </span>

                    {alert.status === 'RESOLVED' && (
                      <span className="text-emerald-400 text-xs font-mono font-bold bg-emerald-950/80 border border-emerald-800 px-2 py-0.5 rounded">
                        RESOLVED
                      </span>
                    )}
                  </div>

                  <h3 className="text-white font-bold text-base md:text-lg">{alert.type}</h3>
                  <p className="text-slate-300 text-sm leading-relaxed">{alert.message}</p>

                  {/* Explainable Reasons and Advisory Chips */}
                  {reasons.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {reasons.map((r, idx) => (
                        <span
                          key={idx}
                          className="text-[11px] font-mono px-2 py-0.5 rounded bg-slate-800 text-amber-300 border border-slate-700"
                        >
                          • {r}
                        </span>
                      ))}
                    </div>
                  )}

                  {advisory && (
                    <div className="text-xs text-amber-300/90 font-mono bg-amber-950/40 border border-amber-850 p-2 rounded">
                      <span className="font-bold text-amber-400">Tactical Advisory: </span>
                      {advisory}
                    </div>
                  )}
                </div>

                {/* Actions */}
                <div className="flex flex-row md:flex-col gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedAlert(alert);
                      setIsDrawerOpen(true);
                    }}
                    className="flex items-center justify-center text-xs px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-cyan-800/50 rounded-lg transition-colors font-medium"
                  >
                    <Cpu className="w-3.5 h-3.5 mr-1.5" /> Inspect Evidence
                  </button>

                  {alert.status === 'ACTIVE' && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleAck(alert.alert_id)}
                        className="flex items-center justify-center text-xs px-3.5 py-2 bg-blue-600 hover:bg-blue-500 rounded-lg text-white transition-colors font-medium shadow-sm"
                      >
                        <CheckCircle className="w-3.5 h-3.5 mr-1.5" /> Acknowledge
                      </button>
                      <button
                        type="button"
                        onClick={() => handleResolve(alert.alert_id)}
                        className="flex items-center justify-center text-xs px-3.5 py-2 bg-emerald-700 hover:bg-emerald-600 rounded-lg text-white transition-colors font-medium shadow-sm"
                      >
                        <XCircle className="w-3.5 h-3.5 mr-1.5" /> Resolve
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}

          {filteredAlerts.length === 0 && (
            <div className="p-12 text-center text-slate-500 space-y-2">
              <CheckCircle className="w-10 h-10 mx-auto text-emerald-500/40" />
              <p className="text-sm font-medium text-slate-400">
                {error ? 'Unable to load alerts.' : `No ${filterStatus.toLowerCase()} alerts found.`}
              </p>
              <p className="text-xs text-slate-600">
                {error ? 'Check backend connection and retry.' : 'No matching records returned by /api/v1/alerts.'}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Evidence Drawer Modal */}
      <ExplainabilityDrawer
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        alert={selectedAlert}
        onAcknowledge={handleAck}
        onResolve={handleResolve}
      />
    </div>
  );
};
