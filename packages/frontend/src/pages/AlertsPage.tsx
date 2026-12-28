import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle, XCircle, Cpu, Filter, ArrowLeft, AlertTriangle } from 'lucide-react';
import { api } from '../api/client';
import { OceanBackdrop } from '../components/OceanBackdrop';
import { OceanDock } from '../components/OceanDock';
import { MineGuardMark } from '../components/MineGuardMark';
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

type FilterStatus = 'ACTIVE' | 'RESOLVED' | 'ALL';

export const AlertsPage: React.FC = () => {
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [filterStatus, setFilterStatus] = useState<FilterStatus>('ACTIVE');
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

  const activeCount = alerts.filter((a) => a.status === 'ACTIVE').length;
  const resolvedCount = alerts.filter((a) => a.status === 'RESOLVED').length;
  const filterIdx = filterStatus === 'ACTIVE' ? 0 : filterStatus === 'RESOLVED' ? 1 : 2;

  return (
    <div className="relative min-h-screen text-[#14202A] font-urbanist">
      <OceanBackdrop />
      <OceanDock active="dashboard" deviceId="device001" />

      <div className="relative z-10 lg:pl-[98px] px-4 sm:px-6 pt-3 pb-8 max-w-[1440px] mx-auto space-y-4">
        {/* Top Pill Bar */}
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

          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#173F5F] px-4 py-2 rounded-full bg-white/80 hover:bg-white border border-white transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Back to Dashboard</span>
          </Link>
        </header>

        {/* Page Title & Sliding Filter Tabs */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-3 pt-1">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#14202A]">
                Mine Safety Alerts Feed
              </h1>
              <span className="text-[10px] font-mono-tabular font-bold px-2.5 py-0.5 rounded-full bg-[#CFE3F5] text-[#173F5F]">
                /api/v1/alerts
              </span>
            </div>
            <p className="text-xs sm:text-sm text-[#4A6072] mt-0.5">
              Real-time feed of safety alerts with operator acknowledgement and resolution actions
            </p>
          </div>

          {/* Sliding Filter Pill */}
          <div className="oc-pill-bar rounded-full p-1 inline-flex items-center gap-1 self-start md:self-auto">
            <Filter className="w-3.5 h-3.5 text-[#4A6072] ml-2 mr-1 shrink-0" aria-hidden="true" />
            <div className="relative grid grid-cols-3 min-w-[270px]">
              <span
                aria-hidden="true"
                className="absolute top-0 bottom-0 left-0 w-1/3 rounded-full bg-[#14202A] shadow-sm transition-transform duration-200 ease-out"
                style={{ transform: `translateX(${filterIdx * 100}%)` }}
              />
              {(
                [
                  { id: 'ACTIVE', label: `Active (${activeCount})` },
                  { id: 'RESOLVED', label: `Resolved (${resolvedCount})` },
                  { id: 'ALL', label: `All (${alerts.length})` },
                ] as { id: FilterStatus; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterStatus(tab.id)}
                  className={`relative z-10 px-3 py-1.5 rounded-full text-xs font-bold transition-colors whitespace-nowrap ${
                    filterStatus === tab.id ? 'text-white' : 'text-[#4A6072] hover:text-[#14202A]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Error Banner */}
        {error && (
          <div
            role="alert"
            className="bg-[#DC2626] text-white border border-white/35 px-4 py-2.5 rounded-full text-xs font-bold shadow-sm inline-flex items-center gap-2"
          >
            <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {/* Alerts List Panel */}
        <section className="oc-panel overflow-hidden mg-enter">
          <div className="divide-y divide-[#14202A]/10">
            {filteredAlerts.map((alert) => {
              const ev = alert.evidence;
              const confidence = typeof ev?.confidence === 'number' ? (ev.confidence * 100).toFixed(1) : null;
              const reasons = ev?.reasons || [];
              const advisory = ev?.advisory;
              const isCrit =
                alert.severity === 'CRITICAL' || alert.severity === 'DANGER' || alert.severity === 'HIGH';

              return (
                <div
                  key={alert.alert_id}
                  className="p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-white/40 transition-colors oc-alert-slide"
                >
                  <div className="space-y-2 flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-mono-tabular font-bold uppercase tracking-wider ${
                          isCrit ? 'bg-[#DC2626] text-white' : 'bg-[#F59E0B] text-[#14202A]'
                        }`}
                      >
                        {alert.severity}
                      </span>

                      {confidence !== null && (
                        <span className="text-[#173F5F] font-mono-tabular text-xs font-bold px-2.5 py-0.5 rounded-full bg-[#9FDCE0]">
                          Conf: {confidence}%
                        </span>
                      )}

                      <span className="text-[#173F5F] font-mono-tabular text-xs font-bold px-2.5 py-0.5 rounded-full bg-[#CFE3F5]">
                        {alert.device_id}
                      </span>

                      <span className="text-[#4A6072] text-xs font-mono-tabular">
                        {new Date(alert.created_at_ms).toLocaleString()}
                      </span>

                      {alert.status === 'RESOLVED' && (
                        <span className="text-white text-[11px] font-mono-tabular font-bold bg-[#15803D] px-2.5 py-0.5 rounded-full">
                          RESOLVED
                        </span>
                      )}
                      {alert.status === 'ACKNOWLEDGED' && (
                        <span className="text-white text-[11px] font-mono-tabular font-bold bg-[#2A6F9A] px-2.5 py-0.5 rounded-full">
                          ACKNOWLEDGED
                        </span>
                      )}
                    </div>

                    <h3 className="text-[#14202A] font-extrabold text-base md:text-lg">{alert.type}</h3>
                    <p className="text-[#4A6072] text-sm font-medium leading-relaxed break-words">
                      {alert.message}
                    </p>

                    {reasons.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {reasons.map((r, idx) => (
                          <span
                            key={idx}
                            className="text-[11px] font-mono-tabular font-semibold px-2.5 py-0.5 rounded-full bg-white/80 text-[#14202A] border border-[#14202A]/12"
                          >
                            • {r}
                          </span>
                        ))}
                      </div>
                    )}

                    {advisory && (
                      <div className="text-xs text-[#14202A] font-mono-tabular bg-[#F59E0B]/20 border border-[#F59E0B]/50 p-2.5 rounded-[12px]">
                        <span className="font-bold">Advisory: </span>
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
                      className="inline-flex items-center justify-center text-xs px-4 py-2 bg-white/85 hover:bg-white text-[#173F5F] border border-[#14202A]/12 rounded-full transition-colors font-bold"
                    >
                      <Cpu className="w-3.5 h-3.5 mr-1.5" aria-hidden="true" />
                      <span>Inspect Evidence</span>
                    </button>

                    {alert.status === 'ACTIVE' && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleAck(alert.alert_id)}
                          className="inline-flex items-center justify-center text-xs px-4 py-2 bg-[#2A6F9A] hover:bg-[#173F5F] rounded-full text-white transition-colors font-bold shadow-sm"
                        >
                          <CheckCircle className="w-3.5 h-3.5 mr-1.5" aria-hidden="true" />
                          <span>Acknowledge</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleResolve(alert.alert_id)}
                          className="inline-flex items-center justify-center text-xs px-4 py-2 bg-[#14202A] hover:bg-[#1E3140] rounded-full text-white transition-colors font-bold shadow-sm"
                        >
                          <XCircle className="w-3.5 h-3.5 mr-1.5" aria-hidden="true" />
                          <span>Resolve</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}

            {filteredAlerts.length === 0 && (
              <div className="p-12 text-center space-y-2">
                <CheckCircle className="w-10 h-10 mx-auto text-[#15803D]/50" aria-hidden="true" />
                <p className="text-sm font-bold text-[#14202A]">
                  {error ? 'Unable to load alerts.' : `No ${filterStatus.toLowerCase()} alerts found.`}
                </p>
                <p className="text-xs text-[#4A6072]">
                  {error ? 'Check backend connection and retry.' : 'No matching records returned by /api/v1/alerts.'}
                </p>
              </div>
            )}
          </div>
        </section>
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
