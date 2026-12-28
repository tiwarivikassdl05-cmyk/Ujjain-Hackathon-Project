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

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 overflow-y-auto">
      <div className="bg-gray-900 border border-gray-700 w-full max-w-2xl rounded-2xl shadow-2xl overflow-hidden flex flex-col my-8 max-h-[90vh]">
        {/* Header */}
        <div className="bg-gray-950 px-6 py-4 border-b border-gray-800 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <Cpu className="w-5 h-5 text-cyan-400" />
            <div>
              <h2 className="text-base font-bold text-white tracking-wide flex items-center space-x-2">
                <span>AI Explainability &amp; Risk Breakdown</span>
                <span
                  className={`text-[11px] px-2 py-0.5 rounded font-mono font-bold ${
                    alert.severity === 'CRITICAL'
                      ? 'bg-red-900/60 text-red-300 border border-red-700'
                      : 'bg-amber-900/60 text-amber-300 border border-amber-700'
                  }`}
                >
                  {alert.severity}
                </span>
              </h2>
              <div className="text-xs font-mono text-gray-400 mt-0.5">
                Alert ID: {alert.alert_id} • Device: {alert.device_id}
              </div>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 text-gray-400 hover:text-white rounded-lg hover:bg-gray-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 space-y-6 overflow-y-auto flex-1">
          {/* Diagnostic Message */}
          <div className="bg-gray-950/80 p-4 rounded-xl border border-gray-800">
            <div className="text-xs font-bold uppercase tracking-wider text-gray-400 mb-1">
              Operator Alert Summary
            </div>
            <div className="text-sm font-medium text-gray-200 leading-relaxed">
              {alert.message}
            </div>
            {advisory && (
              <div className="mt-3 pt-3 border-t border-gray-800/80 flex items-start space-x-2 text-xs text-cyan-300 font-mono">
                <ShieldAlert className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
                <span>{advisory}</span>
              </div>
            )}
          </div>

          {/* Assessment Confidence Score (only when reported by backend) */}
          {confidence !== null && (
            <div className="bg-gradient-to-r from-blue-950/40 via-gray-950 to-gray-950 p-4 rounded-xl border border-blue-900/40 flex items-center justify-between">
              <div>
                <div className="text-xs font-bold text-blue-300 uppercase tracking-wider flex items-center space-x-1.5">
                  <Percent className="w-4 h-4 text-blue-400" />
                  <span>Empirical AI Confidence</span>
                </div>
                <p className="text-xs text-gray-400 mt-1">
                  Derived mathematically from sample window variance and statistical distance from threshold boundary.
                </p>
              </div>
              <div className="text-right pl-4">
                <span className="text-3xl font-black font-mono text-blue-400">{confidence}%</span>
                <div className="text-[10px] font-mono text-gray-500">STATISTICAL CERTAINTY</div>
              </div>
            </div>
          )}

          {/* Contributing Reasons */}
          {reasons.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-bold text-gray-300 uppercase tracking-wider flex items-center space-x-1.5">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
                <span>Identified Physical Risk Drivers</span>
              </h3>
              <div className="space-y-1.5">
                {reasons.map((r, i) => (
                  <div
                    key={i}
                    className="p-2.5 bg-gray-950/60 rounded-lg border border-gray-800 text-xs text-gray-200 flex items-start space-x-2"
                  >
                    <ArrowRight className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                    <span>{r}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Factor Breakdown (if sensor equipment alert) */}
          {factors.length > 0 && (
            <div className="space-y-3">
              <h3 className="text-xs font-bold text-gray-300 uppercase tracking-wider flex items-center space-x-1.5">
                <Layers className="w-3.5 h-3.5 text-purple-400" />
                <span>Risk Factor Contribution Decomposition</span>
              </h3>
              <div className="space-y-2 bg-gray-950/40 p-3 rounded-xl border border-gray-800">
                {factors.map((f, i) => (
                  <div key={i}>
                    <div className="flex justify-between text-xs font-mono mb-1">
                      <span className="capitalize text-gray-300">{f.factor}</span>
                      <span className="text-purple-300 font-bold">{f.contribution_pct}% of total risk</span>
                    </div>
                    <div className="w-full bg-gray-800 h-2 rounded-full overflow-hidden">
                      <div
                        className="bg-purple-500 h-full rounded-full transition-all duration-500"
                        style={{ width: `${Math.min(100, f.contribution_pct)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Anomaly Deviations Table (if IsolationForest detected anomalies) */}
          {deviating.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-bold text-gray-300 uppercase tracking-wider">
                IsolationForest Baseline Deviations (|z| &gt; 1.8σ)
              </h3>
              <div className="border border-gray-800 rounded-lg overflow-hidden">
                <table className="w-full text-left text-xs font-mono">
                  <thead className="bg-gray-950 text-gray-400 border-b border-gray-800">
                    <tr>
                      <th className="p-2.5">Feature</th>
                      <th className="p-2.5">Observed</th>
                      <th className="p-2.5">Baseline Mean</th>
                      <th className="p-2.5">Z-Score</th>
                      <th className="p-2.5">Direction</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-800 text-gray-300">
                    {deviating.map((dev, i) => (
                      <tr key={i} className="hover:bg-gray-800/40">
                        <td className="p-2.5 font-bold">{dev.feature}</td>
                        <td className="p-2.5 text-white">{dev.observed_value}</td>
                        <td className="p-2.5 text-gray-500">{dev.baseline_mean}</td>
                        <td className={`p-2.5 font-bold ${Math.abs(dev.z_score) >= 3 ? 'text-red-400' : 'text-amber-400'}`}>
                          {dev.z_score > 0 ? `+${dev.z_score}` : dev.z_score}σ
                        </td>
                        <td className="p-2.5">
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                              dev.direction === 'HIGH' || dev.direction === 'RISING'
                                ? 'bg-red-950 text-red-300'
                                : 'bg-blue-950 text-blue-300'
                            }`}
                          >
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

        {/* Footer Actions */}
        <div className="bg-gray-950 px-6 py-4 border-t border-gray-800 flex items-center justify-between">
          <span className="text-[11px] font-mono text-gray-500">
            Timestamp: {new Date(alert.created_at_ms).toLocaleTimeString()}
          </span>
          <div className="flex items-center space-x-3">
            {alert.status === 'ACKNOWLEDGED' ? (
              <span className="px-3 py-1.5 bg-blue-950/80 border border-blue-700 text-blue-300 rounded-lg text-xs font-mono font-medium flex items-center space-x-1.5">
                <CheckCircle className="w-3.5 h-3.5 text-blue-400" />
                <span>Acknowledged by Operator</span>
              </span>
            ) : (
              onAcknowledge && (
                <button
                  type="button"
                  onClick={() => {
                    onAcknowledge(alert.alert_id);
                    onClose();
                  }}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 rounded-lg text-xs font-bold text-white transition-colors flex items-center space-x-1.5"
                >
                  <CheckCircle className="w-3.5 h-3.5" />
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
                className="px-4 py-2 bg-emerald-700 hover:bg-emerald-600 rounded-lg text-xs font-bold text-white transition-colors"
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
