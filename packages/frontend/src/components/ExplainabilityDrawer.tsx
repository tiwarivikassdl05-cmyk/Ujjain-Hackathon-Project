import React from 'react';
import { X, CheckCircle, ShieldAlert, Cpu, AlertTriangle, Layers, Percent, ArrowRight } from 'lucide-react';

export interface AlertEvidence {
  confidence?: number;
  reasons?: string[];
  advisory?: string;
  primary_risk_factors?: { factor: string; raw_risk: number; contribution_pct: number }[];
  anomaly_diagnosis?: {
    anomaly_score: number;
    is_anomaly: boolean;
    confidence: number;
    deviating_features: {
      feature: string;
      observed_value: number;
      baseline_mean: number;
      z_score: number;
      direction: string;
      severity: string;
    }[];
  };
  features?: Record<string, number>;
  risk_result?: {
    health_score: number;
    total_risk: number;
    risk_level: string;
  };
  visibility_state?: string;
  visibility_score?: number;
}

interface ExplainabilityDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  alert: {
    alert_id: string;
    device_id: string;
    severity: string;
    type: string;
    message: string;
    status?: string;
    created_at_ms: number;
    evidence?: AlertEvidence;
  } | null;
  onAcknowledge?: (alertId: string) => void;
  onResolve?: (alertId: string) => void;
}

export const ExplainabilityDrawer: React.FC<ExplainabilityDrawerProps> = ({
  isOpen,
  onClose,
  alert,
  onAcknowledge,
  onResolve,
}) => {
  if (!isOpen || !alert) return null;

  const ev = alert.evidence;
  const confidence = typeof ev?.confidence === 'number' ? (ev.confidence * 100).toFixed(1) : null;
  const factors = ev?.primary_risk_factors || [];
  const deviating = ev?.anomaly_diagnosis?.deviating_features || [];
  const reasons = ev?.reasons || [];
  const advisory = ev?.advisory;
  const isCrit = alert.severity === 'CRITICAL' || alert.severity === 'DANGER' || alert.severity === 'HIGH';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#14202A]/45 backdrop-blur-sm p-4 overflow-y-auto font-urbanist">
      <div className="bg-[#F4F8FB]/95 border border-white w-full max-w-2xl rounded-[22px] shadow-[0_24px_64px_-16px_rgba(20,32,42,0.45)] overflow-hidden flex flex-col my-8 max-h-[90vh] text-[#14202A]">
        {/* Header */}
        <div className="bg-white/80 px-6 py-4 border-b border-[#14202A]/10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#CFE3F5] flex items-center justify-center text-[#173F5F] shrink-0">
              <Cpu className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-extrabold text-[#14202A] flex flex-wrap items-center gap-2">
                <span>Alert Evidence Breakdown</span>
                <span
                  className={`text-[10px] px-2.5 py-0.5 rounded-full font-mono-tabular font-bold uppercase ${
                    isCrit ? 'bg-[#DC2626] text-white' : 'bg-[#F59E0B] text-[#14202A]'
                  }`}
                >
                  {alert.severity}
                </span>
              </h2>
              <div className="text-[11px] font-mono-tabular text-[#4A6072] mt-0.5 truncate">
                {alert.alert_id} · {alert.device_id}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close evidence drawer"
            className="p-2 text-[#4A6072] hover:text-[#14202A] rounded-full hover:bg-[#14202A]/8 transition-colors"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5 overflow-y-auto flex-1">
          {/* Summary */}
          <div className="bg-white/80 p-4 rounded-[16px] border border-white shadow-sm">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#4A6072] mb-1">
              Operator Alert Summary
            </div>
            <div className="text-sm font-semibold text-[#14202A] leading-relaxed break-words">
              {alert.message}
            </div>
            {advisory && (
              <div className="mt-3 pt-3 border-t border-[#14202A]/10 flex items-start gap-2 text-xs text-[#173F5F] font-mono-tabular">
                <ShieldAlert className="w-4 h-4 text-[#2A6F9A] shrink-0 mt-0.5" aria-hidden="true" />
                <span>{advisory}</span>
              </div>
            )}
          </div>

          {/* Confidence (only when reported by backend) */}
          {confidence !== null && (
            <div className="p-4 rounded-[16px] border border-white/60 flex items-center justify-between gap-4" style={{ backgroundColor: '#CFE3F5' }}>
              <div>
                <div className="text-xs font-extrabold text-[#173F5F] uppercase tracking-wider flex items-center gap-1.5">
                  <Percent className="w-4 h-4" aria-hidden="true" />
                  <span>Reported Model Confidence</span>
                </div>
                <p className="text-xs text-[#4A6072] mt-1">
                  Confidence value returned directly in the alert evidence payload.
                </p>
              </div>
              <div className="text-right shrink-0">
                <span className="text-3xl font-extrabold font-mono-tabular text-[#14202A]">{confidence}%</span>
              </div>
            </div>
          )}

          {/* Reasons */}
          {reasons.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-bold text-[#173F5F] uppercase tracking-wider flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Identified Risk Drivers</span>
              </h3>
              <div className="space-y-1.5">
                {reasons.map((r, i) => (
                  <div
                    key={i}
                    className="p-3 bg-white/80 rounded-[12px] border border-white text-xs font-mono-tabular font-semibold text-[#14202A] flex items-start gap-2"
                  >
                    <ArrowRight className="w-3.5 h-3.5 text-[#2A6F9A] shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{r}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Factors */}
          {factors.length > 0 && (
            <div className="space-y-2.5">
              <h3 className="text-xs font-bold text-[#173F5F] uppercase tracking-wider flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Risk Factor Decomposition</span>
              </h3>
              <div className="space-y-2.5 bg-white/80 p-4 rounded-[16px] border border-white">
                {factors.map((f, i) => (
                  <div key={i}>
                    <div className="flex justify-between text-xs font-mono-tabular mb-1">
                      <span className="capitalize font-semibold text-[#14202A]">{f.factor}</span>
                      <span className="text-[#2A6F9A] font-bold">{f.contribution_pct}%</span>
                    </div>
                    <div className="w-full bg-[#14202A]/10 h-2 rounded-full overflow-hidden">
                      <div
                        className="bg-[#2A6F9A] h-full rounded-full transition-all duration-300"
                        style={{ width: `${Math.min(100, f.contribution_pct)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Anomaly Deviations */}
          {deviating.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-bold text-[#173F5F] uppercase tracking-wider">
                IsolationForest Baseline Deviations (|z| &gt; 1.8σ)
              </h3>
              <div className="border border-[#14202A]/10 rounded-[14px] overflow-x-auto bg-white/80">
                <table className="w-full text-left text-xs font-mono-tabular">
                  <thead className="bg-[#E4EBF0] text-[#173F5F] border-b border-[#14202A]/10">
                    <tr>
                      <th className="p-2.5">Feature</th>
                      <th className="p-2.5">Observed</th>
                      <th className="p-2.5">Baseline</th>
                      <th className="p-2.5">Z-Score</th>
                      <th className="p-2.5">Direction</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#14202A]/10 text-[#14202A]">
                    {deviating.map((dev, i) => (
                      <tr key={i}>
                        <td className="p-2.5 font-bold">{dev.feature}</td>
                        <td className="p-2.5">{dev.observed_value}</td>
                        <td className="p-2.5 text-[#4A6072]">{dev.baseline_mean}</td>
                        <td className={`p-2.5 font-bold ${Math.abs(dev.z_score) >= 3 ? 'text-[#DC2626]' : 'text-[#173F5F]'}`}>
                          {dev.z_score > 0 ? `+${dev.z_score}` : dev.z_score}σ
                        </td>
                        <td className="p-2.5">
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#CFE3F5] text-[#173F5F]">
                            {dev.direction}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="bg-white/80 px-6 py-4 border-t border-[#14202A]/10 flex flex-wrap items-center justify-between gap-3">
          <span className="text-[11px] font-mono-tabular text-[#4A6072]">
            Timestamp: {new Date(alert.created_at_ms).toLocaleTimeString()}
          </span>
          <div className="flex items-center gap-2.5">
            {alert.status === 'ACKNOWLEDGED' ? (
              <span className="px-3.5 py-2 bg-[#2A6F9A]/15 border border-[#2A6F9A]/40 text-[#173F5F] rounded-full text-xs font-bold inline-flex items-center gap-1.5">
                <CheckCircle className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Acknowledged</span>
              </span>
            ) : (
              onAcknowledge && (
                <button
                  type="button"
                  onClick={() => {
                    onAcknowledge(alert.alert_id);
                    onClose();
                  }}
                  className="px-4 py-2 bg-[#2A6F9A] hover:bg-[#173F5F] rounded-full text-xs font-bold text-white transition-colors inline-flex items-center gap-1.5"
                >
                  <CheckCircle className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Acknowledge Alert</span>
                </button>
              )
            )}
            {onResolve && (
              <button
                type="button"
                onClick={() => {
                  onResolve(alert.alert_id);
                  onClose();
                }}
                className="px-4 py-2 bg-[#14202A] hover:bg-[#1E3140] rounded-full text-xs font-bold text-white transition-colors"
              >
                Resolve &amp; Clear
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
