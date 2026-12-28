import React, { useState, useRef, useEffect } from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  Sparkles,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  Flame,
  UserCheck,
  ShieldAlert,
  ArrowRight,
  HelpCircle,
  Clock,
  Layers,
} from 'lucide-react';
import { api } from '../api/client';

interface ScenarioControllerProps {
  deviceId: string;
  onScenarioInjected?: (scenarioName: string) => void;
}

interface DemoStage {
  stageNumber: number;
  id: string;
  name: string;
  targetRisk: 'SAFE' | 'DEVELOPING' | 'WARNING' | 'CRITICAL' | 'MITIGATION' | 'RECOVERED';
  badgeColor: string;
  description: string;
  expectedState: string;
  operatorAction: string;
}

const DEMO_STAGES: DemoStage[] = [
  {
    stageNumber: 1,
    id: 'stage_1_safe',
    name: '1. SAFE Baseline',
    targetRisk: 'SAFE',
    badgeColor: 'bg-emerald-950 text-emerald-300 border-emerald-700',
    description: '[SIMULATED SCENARIO] Steady-state mine operations: 100% camera visibility, baseline vibration 0.11g, temperature 35.5°C, current 15.2A.',
    expectedState: 'Threat: SAFE | Radar: All-Clear | Telemetry: Stable Green | Active Alerts: 0',
    operatorAction: 'Normal monitoring. No operator action required.',
  },
  {
    stageNumber: 2,
    id: 'stage_2_developing',
    name: '2. Developing Anomaly',
    targetRisk: 'DEVELOPING',
    badgeColor: 'bg-blue-950 text-blue-300 border-blue-700',
    description: '[SIMULATED SCENARIO] Pre-alarm thermal drift: Temperature creeping to 54.0°C, vibration 1.15g, current 19.8A; Camera visibility drops to 65% with distant haul truck in FAR zone.',
    expectedState: 'Threat: SAFE/ELEVATED | Radar: Vehicle FAR (~30m) | Telemetry: Upward slope | Active Alerts: 0 (No false alarms)',
    operatorAction: 'AI Isolation Forest tracks statistical drift; continues continuous evaluation without false alarm panic.',
  },
  {
    stageNumber: 3,
    id: 'stage_3_warning',
    name: '3. WARNING (Threshold)',
    targetRisk: 'WARNING',
    badgeColor: 'bg-amber-950 text-amber-300 border-amber-700',
    description: '[SIMULATED SCENARIO] Caution threshold crossing: Vibration 1.68g (>1.5g ISO caution), temperature 67.5°C (>65°C caution), current 23.2A; Reduced visibility (35%) with pedestrian in MEDIUM proximity.',
    expectedState: 'Threat: CAUTION (Amber) | Radar: Pedestrian 15m out | Telemetry: Above Caution line | Alerts: WARNING (Conf: ~91%)',
    operatorAction: 'Sound proximity horn; reduce vehicle speed to 15 km/h; inspect bearing lubrication.',
  },
  {
    stageNumber: 4,
    id: 'stage_4_critical',
    name: '4. CRITICAL (Emergency Stop)',
    targetRisk: 'CRITICAL',
    badgeColor: 'bg-rose-950 text-rose-300 border-rose-700',
    description: '[SIMULATED SCENARIO] Severe mechanical degradation & low visibility: Vibration 2.85g (>2.5g trip), temperature 78.5°C (>75°C trip), current 29.2A (>28A jam); 12% optical visibility with vehicle in CLOSE proximity.',
    expectedState: 'Threat: CRITICAL (Red Pulse) | Radar: EMERGENCY_STOP | Alerts: CRITICAL (Conf: ~94%) with Isolation Forest z-scores',
    operatorAction: 'Emergency stop conveyor; engage vehicle braking; open Explainability Drawer to inspect AI evidence.',
  },
  {
    stageNumber: 5,
    id: 'stage_5_mitigation',
    name: '5. Recommended Action & Mitigation',
    targetRisk: 'MITIGATION',
    badgeColor: 'bg-purple-950 text-purple-300 border-purple-700',
    description: '[SIMULATED SCENARIO] Operator engages emergency protocol: Motor de-energized, mist suppression cannons deployed; Temperature cooling to 50°C, vibration dropping to 0.65g, camera clearing to 75%.',
    expectedState: 'Threat: ACKNOWLEDGED | Radar: Clearing | Telemetry: Descending slope | Operator Acknowledges Alert',
    operatorAction: 'Operator clicks "Acknowledge" on alert; maintenance crew safely dispatched to haul route.',
  },
  {
    stageNumber: 6,
    id: 'stage_6_recovery',
    name: '6. Recovery & Resolution',
    targetRisk: 'RECOVERED',
    badgeColor: 'bg-emerald-950 text-emerald-300 border-emerald-700',
    description: '[SIMULATED SCENARIO] Full operational restoration: 100% camera visibility, baseline temperature 35.8°C, vibration 0.12g, current 15.2A, belt speed 2.5 m/s. All alerts resolved.',
    expectedState: 'Threat: SAFE | Health Score: 98-100% | Active Alerts: 0 | Auditable Event Timeline Completed',
    operatorAction: 'Operator clicks "Resolve & Clear"; event logged permanently in verifiable audit timeline.',
  },
];

interface QuickScenario {
  id: string;
  title: string;
  badge: string;
  badgeColor: string;
  type: 'cv' | 'sensor' | 'both';
  description: string;
  expectedOutcome: string;
}

const QUICK_SCENARIOS: QuickScenario[] = [
  {
    id: 'dust_plume',
    title: '[SIMULATED] Heavy Dust Plume (Atmospheric Blindness)',
    badge: 'DANGER',
    badgeColor: 'bg-red-900/60 text-red-300 border border-red-700',
    type: 'cv',
    description: 'Blinds cameras with 15% visibility. Triggers DANGER vision alert with mist suppression advisory.',
    expectedOutcome: 'Radar displays Low Visibility hazard with high-confidence advisory.',
  },
  {
    id: 'personnel_fog',
    title: '[SIMULATED] Personnel Crossing in Pit Fog',
    badge: 'CAUTION',
    badgeColor: 'bg-amber-900/60 text-amber-300 border border-amber-700',
    type: 'cv',
    description: 'Worker detected 15m out in 35% fog. Triggers CAUTION vision alert with proximity horn advisory.',
    expectedOutcome: 'Radar highlights pedestrian target in Medium proximity ring.',
  },
  {
    id: 'thermal_cascade',
    title: '[SIMULATED] Thermal Cascade & Bearing Degradation',
    badge: 'CRITICAL',
    badgeColor: 'bg-rose-900/60 text-rose-300 border border-rose-700',
    type: 'sensor',
    description: 'Motor overheat (78.5°C), vibration (2.85g), and current (29.2A). Triggers CRITICAL risk alert.',
    expectedOutcome: 'Telemetry chart crosses red thresholds; Isolation Forest z-scores populated.',
  },
  {
    id: 'safe_baseline',
    title: '[SIMULATED] Nominal Operations Baseline',
    badge: 'SAFE',
    badgeColor: 'bg-emerald-900/60 text-emerald-300 border border-emerald-700',
    type: 'both',
    description: '100% camera visibility and safe baseline telemetry (35.5°C, 0.12g, 15.2A).',
    expectedOutcome: 'Restores mine threat level to SAFE with zero active alerts.',
  },
];

export const ScenarioController: React.FC<ScenarioControllerProps> = ({
  deviceId,
  onScenarioInjected,
}) => {
  const [activeTab, setActiveTab] = useState<'guided' | 'quick'>('guided');
  const [currentStageIdx, setCurrentStageIdx] = useState<number>(0);
  const [isAutoPlaying, setIsAutoPlaying] = useState<boolean>(false);
  const [loadingAction, setLoadingAction] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<{ text: string; success: boolean } | null>(null);

  const autoPlayTimerRef = useRef<any>(null);

  // Helper to fetch strictly increasing sequence number
  const getNextSequence = async (): Promise<number> => {
    const now = Date.now();
    let seq = (Math.floor(now / 1000) % 1000000) + 100;
    try {
      const cvTargetId = deviceId === 'device001' ? 'CAM_MINE_01' : deviceId;
      const cvRes = await api.get(`/devices/${cvTargetId}/cv/latest`);
      if (cvRes.data && typeof cvRes.data.sequence_no === 'number') {
        seq = Math.max(seq, cvRes.data.sequence_no + 1);
      }
    } catch (e) {
      // use fallback seq
    }
    return seq;
  };

  // Execution of specific guided stage
  const executeStage = async (stageIndex: number) => {
    if (!deviceId) {
      setStatusMessage({ text: 'Please select an active device first', success: false });
      return;
    }

    const stage = DEMO_STAGES[stageIndex];
    setLoadingAction(`stage_${stageIndex}`);
    setStatusMessage(null);

    try {
      const now = Date.now();
      const seq = await getNextSequence();

      if (stage.id === 'stage_1_safe') {
        // Clear CV
        await api.post(`/devices/${deviceId}/telemetry/cv-telemetry`, {
          schema_version: '2.0',
          device_id: deviceId,
          timestamp_ms: now,
          sequence_no: seq,
          pipeline_status: 'HEALTHY',
          vision: {
            visibility_score: 0.98,
            visibility_state: 'CLEAR',
            objects: [],
          },
          risk_state: 'SAFE',
          reason_codes: [],
        });

        // Nominal sensors
        await api.post(`/devices/${deviceId}/telemetry`, {
          schema_version: '1.0',
          device_id: deviceId,
          timestamp_ms: now + 50,
          sequence_no: seq + 1,
          sensors: {
            vibration: { accel_x: 0.04, accel_y: 0.05, accel_z: 0.1, rms: 0.11, unit: 'g' },
            temperature: { value: 35.5, unit: 'C' },
            belt_speed: { value: 2.52, unit: 'm/s' },
            motor_current: { value: 15.2, unit: 'A' },
            extra: [],
          },
          local_alert: { active: false, reason: null },
          relay_state: 'CLOSED',
          wifi_rssi: -58,
          free_heap_bytes: 48000,
        });
      } else if (stage.id === 'stage_2_developing') {
        // Developing CV (mild haze, vehicle far)
        await api.post(`/devices/${deviceId}/telemetry/cv-telemetry`, {
          schema_version: '2.0',
          device_id: deviceId,
          timestamp_ms: now,
          sequence_no: seq,
          pipeline_status: 'HEALTHY',
          vision: {
            visibility_score: 0.65,
            visibility_state: 'REDUCED',
            objects: [
              {
                class: 'vehicle',
                confidence: 0.82,
                bbox: [120, 120, 190, 190],
                proximity: 'FAR',
              },
            ],
          },
          risk_state: 'SAFE',
          reason_codes: ['MILD_ATMOSPHERIC_HAZE'],
        });

        // Sensors drifting upward
        await api.post(`/devices/${deviceId}/telemetry`, {
          schema_version: '1.0',
          device_id: deviceId,
          timestamp_ms: now + 50,
          sequence_no: seq + 1,
          sensors: {
            vibration: { accel_x: 0.35, accel_y: 0.45, accel_z: 1.05, rms: 1.15, unit: 'g' },
            temperature: { value: 54.0, unit: 'C' },
            belt_speed: { value: 2.45, unit: 'm/s' },
            motor_current: { value: 19.8, unit: 'A' },
            extra: [],
          },
          local_alert: { active: false, reason: null },
          relay_state: 'CLOSED',
          wifi_rssi: -60,
          free_heap_bytes: 46000,
        });
      } else if (stage.id === 'stage_3_warning') {
        // Caution CV (person at medium distance, reduced visibility)
        await api.post(`/devices/${deviceId}/telemetry/cv-telemetry`, {
          schema_version: '2.0',
          device_id: deviceId,
          timestamp_ms: now,
          sequence_no: seq,
          pipeline_status: 'HEALTHY',
          vision: {
            visibility_score: 0.35,
            visibility_state: 'REDUCED',
            objects: [
              {
                class: 'person',
                confidence: 0.91,
                bbox: [140, 160, 230, 310],
                proximity: 'MEDIUM',
              },
            ],
          },
          risk_state: 'CAUTION',
          reason_codes: ['REDUCED_VISIBILITY', 'MEDIUM_PERSON'],
        });

        // Sensor crossing caution thresholds (RMS 1.68g > 1.5g, Temp 67.5°C > 65°C)
        await api.post(`/devices/${deviceId}/telemetry`, {
          schema_version: '1.0',
          device_id: deviceId,
          timestamp_ms: now + 50,
          sequence_no: seq + 1,
          sensors: {
            vibration: { accel_x: 0.62, accel_y: 0.75, accel_z: 1.38, rms: 1.68, unit: 'g' },
            temperature: { value: 67.5, unit: 'C' },
            belt_speed: { value: 2.38, unit: 'm/s' },
            motor_current: { value: 23.2, unit: 'A' },
            extra: [],
          },
          local_alert: { active: false, reason: null },
          relay_state: 'CLOSED',
          wifi_rssi: -61,
          free_heap_bytes: 44000,
        });
      } else if (stage.id === 'stage_4_critical') {
        // Danger CV (vehicle close, low visibility)
        await api.post(`/devices/${deviceId}/telemetry/cv-telemetry`, {
          schema_version: '2.0',
          device_id: deviceId,
          timestamp_ms: now,
          sequence_no: seq,
          pipeline_status: 'HEALTHY',
          vision: {
            visibility_score: 0.12,
            visibility_state: 'LOW',
            objects: [
              {
                class: 'vehicle',
                confidence: 0.96,
                bbox: [50, 50, 410, 420],
                proximity: 'CLOSE',
              },
            ],
          },
          risk_state: 'DANGER',
          reason_codes: ['LOW_VISIBILITY', 'CLOSE_VEHICLE'],
        });

        // Sensor critical jam (RMS 2.85g > 2.5g, Temp 78.5°C > 75°C, Curr 29.2A > 28A)
        await api.post(`/devices/${deviceId}/telemetry`, {
          schema_version: '1.0',
          device_id: deviceId,
          timestamp_ms: now + 50,
          sequence_no: seq + 1,
          sensors: {
            vibration: { accel_x: 0.95, accel_y: 1.15, accel_z: 2.38, rms: 2.85, unit: 'g' },
            temperature: { value: 78.5, unit: 'C' },
            belt_speed: { value: 0.85, unit: 'm/s' },
            motor_current: { value: 29.2, unit: 'A' },
            extra: [],
          },
          local_alert: { active: true, reason: 'BEARING_OVERHEAT_TRIP' },
          relay_state: 'OPEN',
          wifi_rssi: -63,
          free_heap_bytes: 42000,
        });
      } else if (stage.id === 'stage_5_mitigation') {
        // Emergency shutdown & mist cannons: cooling telemetry
        await api.post(`/devices/${deviceId}/telemetry/cv-telemetry`, {
          schema_version: '2.0',
          device_id: deviceId,
          timestamp_ms: now,
          sequence_no: seq,
          pipeline_status: 'HEALTHY',
          vision: {
            visibility_score: 0.75,
            visibility_state: 'REDUCED',
            objects: [],
          },
          risk_state: 'CAUTION',
          reason_codes: ['MIST_SUPPRESSION_ACTIVE'],
        });

        await api.post(`/devices/${deviceId}/telemetry`, {
          schema_version: '1.0',
          device_id: deviceId,
          timestamp_ms: now + 50,
          sequence_no: seq + 1,
          sensors: {
            vibration: { accel_x: 0.2, accel_y: 0.25, accel_z: 0.55, rms: 0.65, unit: 'g' },
            temperature: { value: 50.0, unit: 'C' },
            belt_speed: { value: 0.0, unit: 'm/s' },
            motor_current: { value: 5.0, unit: 'A' },
            extra: [],
          },
          local_alert: { active: false, reason: null },
          relay_state: 'CLOSED',
          wifi_rssi: -59,
          free_heap_bytes: 45000,
        });

        // Acknowledge any active alerts on this device
        try {
          const alertRes = await api.get(`/alerts?device_id=${deviceId}&status=ACTIVE`);
          for (const a of alertRes.data.alerts || []) {
            await api.post(`/alerts/${a.alert_id}/acknowledge`, { note: 'Operator acknowledged mitigation protocol' });
          }
        } catch {
          // ignore
        }
      } else if (stage.id === 'stage_6_recovery') {
        // Full restoration
        await api.post(`/devices/${deviceId}/telemetry/cv-telemetry`, {
          schema_version: '2.0',
          device_id: deviceId,
          timestamp_ms: now,
          sequence_no: seq,
          pipeline_status: 'HEALTHY',
          vision: {
            visibility_score: 0.98,
            visibility_state: 'CLEAR',
            objects: [],
          },
          risk_state: 'SAFE',
          reason_codes: [],
        });

        await api.post(`/devices/${deviceId}/telemetry`, {
          schema_version: '1.0',
          device_id: deviceId,
          timestamp_ms: now + 50,
          sequence_no: seq + 1,
          sensors: {
            vibration: { accel_x: 0.04, accel_y: 0.05, accel_z: 0.1, rms: 0.12, unit: 'g' },
            temperature: { value: 35.8, unit: 'C' },
            belt_speed: { value: 2.50, unit: 'm/s' },
            motor_current: { value: 15.2, unit: 'A' },
            extra: [],
          },
          local_alert: { active: false, reason: null },
          relay_state: 'CLOSED',
          wifi_rssi: -58,
          free_heap_bytes: 48000,
        });

        // Resolve all alerts
        try {
          const alertRes = await api.get(`/alerts?device_id=${deviceId}`);
          for (const a of alertRes.data.alerts || []) {
            if (a.status !== 'RESOLVED') {
              await api.post(`/alerts/${a.alert_id}/resolve`, { resolution_note: 'Resolved and cleared after full inspection' });
            }
          }
        } catch {
          // ignore
        }
      }

      setCurrentStageIdx(stageIndex);
      setStatusMessage({
        text: `Injected Stage ${stage.stageNumber}: "${stage.name}" into ${deviceId}`,
        success: true,
      });

      if (onScenarioInjected) {
        onScenarioInjected(`Stage ${stage.stageNumber}: ${stage.name}`);
      }
    } catch (err: any) {
      console.error('Failed to execute stage:', err);
      const detail = err.response?.data?.detail || err.message || 'Injection error';
      setStatusMessage({
        text: `Stage execution failed: ${detail}`,
        success: false,
      });
    } finally {
      setLoadingAction(null);
    }
  };

  // Auto-play state machine: advances every 4 seconds through the 6 stages
  useEffect(() => {
    if (isAutoPlaying) {
      autoPlayTimerRef.current = setTimeout(async () => {
        if (currentStageIdx < DEMO_STAGES.length - 1) {
          const nextIdx = currentStageIdx + 1;
          await executeStage(nextIdx);
        } else {
          setIsAutoPlaying(false);
          setStatusMessage({
            text: 'End-to-end SIH demonstration sequence completed successfully!',
            success: true,
          });
        }
      }, 4000);
    }
    return () => {
      if (autoPlayTimerRef.current) clearTimeout(autoPlayTimerRef.current);
    };
  }, [isAutoPlaying, currentStageIdx]);

  const toggleAutoPlay = () => {
    if (isAutoPlaying) {
      setIsAutoPlaying(false);
      if (autoPlayTimerRef.current) clearTimeout(autoPlayTimerRef.current);
    } else {
      setIsAutoPlaying(true);
      if (currentStageIdx >= DEMO_STAGES.length - 1) {
        executeStage(0);
      } else {
        executeStage(currentStageIdx);
      }
    }
  };

  // Quick scenario executor
  const injectQuickScenario = async (scenario: QuickScenario) => {
    if (!deviceId) return;
    setLoadingAction(scenario.id);
    setStatusMessage(null);

    try {
      const now = Date.now();
      const seq = await getNextSequence();

      if (scenario.id === 'dust_plume') {
        await api.post(`/devices/${deviceId}/telemetry/cv-telemetry`, {
          schema_version: '2.0',
          device_id: deviceId,
          timestamp_ms: now,
          sequence_no: seq,
          pipeline_status: 'HEALTHY',
          vision: { visibility_score: 0.15, visibility_state: 'LOW', objects: [] },
          risk_state: 'DANGER',
          reason_codes: ['LOW_VISIBILITY'],
        });
      } else if (scenario.id === 'personnel_fog') {
        await api.post(`/devices/${deviceId}/telemetry/cv-telemetry`, {
          schema_version: '2.0',
          device_id: deviceId,
          timestamp_ms: now,
          sequence_no: seq,
          pipeline_status: 'HEALTHY',
          vision: {
            visibility_score: 0.35,
            visibility_state: 'REDUCED',
            objects: [{ class: 'person', confidence: 0.91, bbox: [140, 160, 230, 310], proximity: 'MEDIUM' }],
          },
          risk_state: 'CAUTION',
          reason_codes: ['REDUCED_VISIBILITY', 'MEDIUM_PERSON'],
        });
      } else if (scenario.id === 'thermal_cascade') {
        await api.post(`/devices/${deviceId}/telemetry`, {
          schema_version: '1.0',
          device_id: deviceId,
          timestamp_ms: now,
          sequence_no: seq,
          sensors: {
            vibration: { accel_x: 0.95, accel_y: 1.15, accel_z: 2.38, rms: 2.85, unit: 'g' },
            temperature: { value: 78.5, unit: 'C' },
            belt_speed: { value: 0.85, unit: 'm/s' },
            motor_current: { value: 29.2, unit: 'A' },
            extra: [],
          },
          local_alert: { active: true, reason: 'BEARING_OVERHEAT_TRIP' },
          relay_state: 'OPEN',
          wifi_rssi: -62,
          free_heap_bytes: 42000,
        });
      } else if (scenario.id === 'safe_baseline') {
        await api.post(`/devices/${deviceId}/telemetry/cv-telemetry`, {
          schema_version: '2.0',
          device_id: deviceId,
          timestamp_ms: now,
          sequence_no: seq,
          pipeline_status: 'HEALTHY',
          vision: { visibility_score: 0.98, visibility_state: 'CLEAR', objects: [] },
          risk_state: 'SAFE',
          reason_codes: [],
        });
        await api.post(`/devices/${deviceId}/telemetry`, {
          schema_version: '1.0',
          device_id: deviceId,
          timestamp_ms: now + 50,
          sequence_no: seq + 1,
          sensors: {
            vibration: { accel_x: 0.04, accel_y: 0.05, accel_z: 0.1, rms: 0.12, unit: 'g' },
            temperature: { value: 35.5, unit: 'C' },
            belt_speed: { value: 2.52, unit: 'm/s' },
            motor_current: { value: 15.2, unit: 'A' },
            extra: [],
          },
          local_alert: { active: false, reason: null },
          relay_state: 'CLOSED',
          wifi_rssi: -58,
          free_heap_bytes: 48000,
        });
      }

      setStatusMessage({ text: `Injected "${scenario.title}" successfully`, success: true });
      if (onScenarioInjected) onScenarioInjected(scenario.title);
    } catch (err: any) {
      setStatusMessage({ text: `Injection failed: ${err.message}`, success: false });
    } finally {
      setLoadingAction(null);
    }
  };

  const currentStage = DEMO_STAGES[currentStageIdx];

  return (
    <div className="bg-slate-900/90 border border-slate-700/80 rounded-xl p-5 shadow-2xl backdrop-blur-md">
      {/* Top Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-4 border-b border-slate-800">
        <div className="flex items-center space-x-3">
          <div className="p-2 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-400">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <h3 className="font-bold text-slate-100 text-sm tracking-wide uppercase">
                Deterministic SIH Demo Scenario Controller
              </h3>
              <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30 font-bold">
                SIH26007 Evaluator
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Live deterministic verification: <span className="font-mono text-slate-300">SAFE → Anomaly → WARNING → CRITICAL → Recommended Action → Recovery → Resolved</span>
            </p>
          </div>
        </div>

        {/* Tab & Auto-Play Controls */}
        <div className="flex items-center space-x-2.5">
          <div className="bg-slate-950 p-1 rounded-lg border border-slate-800 flex space-x-1">
            <button
              type="button"
              onClick={() => setActiveTab('guided')}
              className={`px-3 py-1 text-xs rounded font-medium transition-colors ${
                activeTab === 'guided'
                  ? 'bg-amber-500 text-slate-950 font-bold'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Guided Flow (6 Stages)
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('quick')}
              className={`px-3 py-1 text-xs rounded font-medium transition-colors ${
                activeTab === 'quick'
                  ? 'bg-amber-500 text-slate-950 font-bold'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Direct Hazards
            </button>
          </div>

          <button
            type="button"
            onClick={toggleAutoPlay}
            disabled={!deviceId}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold font-mono flex items-center space-x-1.5 transition-all shadow-md ${
              isAutoPlaying
                ? 'bg-rose-600 hover:bg-rose-700 text-white animate-pulse'
                : 'bg-emerald-600 hover:bg-emerald-500 text-white'
            }`}
          >
            {isAutoPlaying ? (
              <>
                <Pause className="w-3.5 h-3.5 fill-current" />
                <span>Pause Auto-Play</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Auto-Play SIH Demo</span>
              </>
            )}
          </button>
        </div>
      </div>

      {statusMessage && (
        <div
          className={`mt-3 text-xs px-3.5 py-2 rounded-lg border flex items-center space-x-2 animate-fade-in ${
            statusMessage.success
              ? 'bg-emerald-950/70 border-emerald-700 text-emerald-300'
              : 'bg-rose-950/70 border-rose-700 text-rose-300'
          }`}
        >
          {statusMessage.success ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0 text-rose-400" />
          )}
          <span className="font-mono">{statusMessage.text}</span>
        </div>
      )}

      {/* GUIDED FLOW TAB */}
      {activeTab === 'guided' && (
        <div className="mt-4 space-y-4">
          {/* Stepper Timeline Buttons */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
            {DEMO_STAGES.map((stg, idx) => {
              const isCurrent = currentStageIdx === idx;
              const isExecuting = loadingAction === `stage_${idx}`;

              return (
                <button
                  key={stg.id}
                  type="button"
                  disabled={!deviceId || loadingAction !== null}
                  onClick={() => executeStage(idx)}
                  className={`p-2.5 rounded-lg border text-left flex flex-col justify-between transition-all ${
                    isCurrent
                      ? 'bg-amber-500/10 border-amber-500 text-amber-300 shadow-md ring-1 ring-amber-500/50'
                      : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:border-slate-600 hover:text-slate-200'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[10px] font-mono font-bold uppercase">
                      Stage {stg.stageNumber}
                    </span>
                    {isExecuting ? (
                      <Loader2 className="w-3 h-3 animate-spin text-amber-400" />
                    ) : isCurrent ? (
                      <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
                    ) : null}
                  </div>
                  <span className="text-xs font-bold line-clamp-1 text-slate-200">
                    {stg.name.split('. ')[1]}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Active Stage Details Card */}
          <div className="bg-slate-950/80 border border-slate-800 rounded-lg p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-850">
              <div className="flex items-center space-x-2">
                <span className={`px-2.5 py-0.5 rounded text-[11px] font-bold uppercase font-mono border ${currentStage.badgeColor}`}>
                  {currentStage.targetRisk}
                </span>
                <h4 className="text-sm font-bold text-white">
                  Active Demonstration Stage: {currentStage.name}
                </h4>
              </div>
              <div className="flex items-center space-x-2">
                <button
                  type="button"
                  disabled={currentStageIdx === 0 || loadingAction !== null}
                  onClick={() => executeStage(currentStageIdx - 1)}
                  className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-xs font-mono rounded text-slate-300"
                >
                  ← Prev
                </button>
                <button
                  type="button"
                  disabled={currentStageIdx === DEMO_STAGES.length - 1 || loadingAction !== null}
                  onClick={() => executeStage(currentStageIdx + 1)}
                  className="px-3 py-1 bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-xs font-mono font-bold rounded text-slate-950 flex items-center space-x-1"
                >
                  <span>Next Stage</span>
                  <ArrowRight className="w-3 h-3" />
                </button>
              </div>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">
              {currentStage.description}
            </p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1 text-xs">
              <div className="p-2.5 rounded bg-slate-900/90 border border-slate-800 font-mono">
                <span className="text-[10px] text-slate-400 uppercase tracking-wider block mb-1">
                  Expected Dashboard & AI Response:
                </span>
                <span className="text-cyan-300">{currentStage.expectedState}</span>
              </div>
              <div className="p-2.5 rounded bg-slate-900/90 border border-slate-800 font-mono">
                <span className="text-[10px] text-slate-400 uppercase tracking-wider block mb-1">
                  Target Operator Procedure:
                </span>
                <span className="text-amber-300">{currentStage.operatorAction}</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* QUICK HAZARDS TAB */}
      {activeTab === 'quick' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 mt-4">
          {QUICK_SCENARIOS.map((scenario) => {
            const isLoading = loadingAction === scenario.id;

            return (
              <div
                key={scenario.id}
                className="group relative flex flex-col justify-between bg-slate-950/60 border border-slate-800 hover:border-slate-600 rounded-lg p-3.5 transition-all duration-200"
              >
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded ${scenario.badgeColor}`}>
                      {scenario.badge}
                    </span>
                    <span className="text-[10px] font-mono text-slate-500 uppercase">
                      {scenario.type} telemetry
                    </span>
                  </div>

                  <h4 className="text-xs font-semibold text-slate-200 group-hover:text-amber-300 transition-colors line-clamp-2">
                    {scenario.title}
                  </h4>

                  <p className="text-[11px] text-slate-400 mt-1.5 leading-relaxed">
                    {scenario.description}
                  </p>
                </div>

                <div className="mt-3 pt-3 border-t border-slate-800/80">
                  <p className="text-[10px] text-slate-500 italic mb-2.5">
                    Target: {scenario.expectedOutcome}
                  </p>

                  <button
                    type="button"
                    disabled={isLoading || !deviceId}
                    onClick={() => injectQuickScenario(scenario)}
                    className={`w-full py-1.5 px-3 rounded text-xs font-medium flex items-center justify-center space-x-1.5 transition-all ${
                      isLoading
                        ? 'bg-slate-800 text-slate-400 cursor-not-allowed'
                        : 'bg-slate-800 hover:bg-amber-600 text-slate-200 hover:text-white border border-slate-700 hover:border-amber-500 shadow-sm active:scale-98'
                    }`}
                  >
                    {isLoading ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Injecting...</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>Inject Hazard</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
