> [!WARNING]
> **PROJECT MIGRATION IN PROGRESS**
> This document was originally drafted for **SIH26008 ConveyorGuard**. 
> The project has been officially re-targeted to **SIH26007 MineGuard AI** (Safe and Efficient Operation of Mine Vehicles in Fog and Low Visibility Conditions).
> Much of the domain-specific conveyor belt terminology (vibration, belt slip, joint rupture) in this document is **DEPRECATED** and pending a rewrite. 
> Core infrastructure concepts (FastAPI, React, MQTT, Auth) remain valid.

# ConveyorGuard — AI / Analytics Architecture

> **Project:** SIH-ConveyorGuard | SIH26008
> **Document Version:** 2.0.0  (updated 2026-09-04 — top-tier rewrite)
>
> **HONESTY POLICY:** This document does NOT claim supervised-learning accuracy
> without a labelled failure dataset. All claims are separated by tier:
> deterministic rules (always-on), statistical detection (unsupervised),
> risk scoring (composite), and future supervised learning (deferred).
> We do NOT overstate AI capability to judges.

---

## 1. Problem-Specific AI Context

SIH26008 demands detection of two physically distinct failure modes and their precursors:

| Failure Mode                  | Physical Signature                                     | Primary Sensor Signal                        |
|-------------------------------|--------------------------------------------------------|----------------------------------------------|
| **Belt joint / splice wear**  | Periodic impulse at joint-pass freq; amplitude grows  | Vibration kurtosis + FFT at joint frequency  |
| **Belt surface damage / tear**| Sudden vibration step change; lateral loading anomaly | Vibration RMS spike + axial imbalance        |
| **Belt slip / mistrack**      | Speed drop without proportional current drop          | Speed vs current cross-signal                |
| **Motor / bearing overload**  | Sustained high current + temperature rise             | Current + temperature trending               |
| **Belt jam / blockage**       | Speed → 0 + current → max simultaneously             | Speed × current fusion event                 |

**Core challenge (the SIH requirement):** Traditional threshold alarms fire AFTER damage has
occurred. The SIH solution must detect BEFORE rupture using:
1. **Trend detection** — is the signal degrading over time?
2. **Pattern matching** — does the signature match known damage modes?
3. **Risk scoring** — how close to failure right now?
4. **Cross-sensor fusion** — single-sensor ambiguity resolved by multi-signal agreement.

---

## 2. Four-Tier AI Architecture

```
═══════════════════════════════════════════════════════════════════
 SAFETY PATH  (independent of software; must never rely on network)
═══════════════════════════════════════════════════════════════════
  Sensor → ESP8266 local safety logic → physical relay actuator
  This is the PRIMARY and SOLE protection for physical emergency stop.
  It operates entirely on-device, requires no Wi-Fi, no MQTT, no backend.
  It cannot be disabled remotely.

═══════════════════════════════════════════════════════════════════
 SOFTWARE / AI PATH  (monitoring, analysis, remote alerting)
═══════════════════════════════════════════════════════════════════
  Sensor → MQTT → Device Adapter → rules/AI → backend → dashboard
                                        ↓
                                remote E-stop command (secondary)
  The software path provides monitoring, early warning, analytics,
  and a secondary remote stop capability. It is NOT the primary
  protection mechanism. Software/network failure does not compromise
  the hardware safety path above.
```

Within the SOFTWARE PATH, processing is structured as four tiers:

```
TIER 1 (SOFTWARE): SECONDARY DETERMINISTIC MONITORING
  Adapter re-evaluates the same threshold rules as the firmware.
  Purpose: detect threshold breaches in software (e.g. if device
  local alert was missed or device is a simulator); create alerts;
  issue remote E-stop command as a secondary action.
  This is NOT a replacement for on-device safety logic.
  It provides software-layer defence-in-depth only.

TIER 2: STATISTICAL ANOMALY DETECTION  (unsupervised ML, no failure labels needed)
  Feature vectors vs learned normal distribution (Isolation Forest)
  -> Detects multivariate deviations BEFORE thresholds are breached
  -> Generates EARLY_ANOMALY state — the key demo differentiator
  -> Honest capability: detects "unusual" not "definitely failing"

TIER 3: RISK SCORING  (deterministic formula, domain-configurable)
  Composite of: anomaly score + threshold proximity + trend slope + cross-sensor signals
  -> Produces Health Score [0-100] per device
  -> Produces Joint Degradation Risk Index [0.0-1.0]
  -> Human-interpretable, auditable, no black box
  -> Configurable weights via environment variables (not hardcoded)

TIER 4: SUPERVISED / PREDICTIVE  (DEFERRED — requires labelled historical data)
  LSTM / Random Forest on failure-labelled time series
  -> NOT implemented in prototype
  -> Architecture reserves a plug-in slot in ai_service/pipeline/
  -> Documented as roadmap: can be added once real failure data is collected
  -> We do NOT falsely claim this capability for the demo
```

**Architectural safety guarantee:**
The on-device firmware relay trigger (Safety Path) operates entirely independently
of the software stack. A crash, network failure, or ML service outage in the Software
Path does NOT prevent or delay the physical emergency stop. The software path adds
monitoring depth and early warning capability; it does not substitute for hardware safety.

---

## 3. Processing Pipeline (End-to-End)

```
Raw Telemetry (1s polling from device/simulator)
  |
  +--[TIER 1: Threshold Evaluator]---------------+
  |   Runs on every single reading               |
  |   IF any sensor > critical_threshold:        |
  |     -> relay OPEN (on device: <100ms)        |
  |     -> create CRITICAL alert immediately     +-> Alert Engine -> E-Stop Command
  |                                              |
  v (continues in parallel)                     |
Feature Extractor (rolling 60s window)           |
  |                                              |
  +-- Vibration: RMS, kurtosis, impulse_factor, crest_factor, FFT, axial_imbalance
  +-- Temperature: mean, rate_of_rise, exceedance_pct
  +-- Speed: mean, variability, slip_index, instantaneous_drop
  +-- Current: mean, load_factor, spike_flag, drop_flag
  +-- Cross-sensor: speed_current_decoupling, speed_current_overload,
  |                 vib_temp_co_rise, speed_vib_asymmetry
  +-- Joint: fft_at_joint_freq, impulse_at_joint_interval [DISABLED until belt geometry known]
  |
  v
[TIER 2: Isolation Forest Scorer]
  anomaly_score: float [0.0, 1.0]
  contributing_features: top-3 by anomaly importance
  |
  v
[TIER 3: Risk Scorer]
  health_score: int [0, 100]
  joint_risk_index: float [0.0, 1.0]
  trend_slope: DEGRADING | STABLE | IMPROVING
  risk_level: LOW | MEDIUM | HIGH | CRITICAL
  |
  v
[Alert / Decision Engine]
  Evaluate against state machine
  Build evidence bundle
  Publish to Redis -> WebSocket -> Dashboard
```

---

## 4. Feature Extraction Specification

### 4.1 Vibration Features (Primary Signal for SIH26008)

> **Validation note:** The features below are selected based on established vibration
> analysis literature for rotating machinery and conveyor systems. Their specific
> effectiveness for THIS conveyor system on THIS hardware will be confirmed only after
> experimental testing on the real hardware with the assembled system.
> The column "Candidate Role" describes the expected diagnostic value — not a
> validated claim. Features will be ranked by measured discriminative power in P10.

| Feature              | Formula                                | Candidate Role for SIH26008                              | MVP? |
|----------------------|----------------------------------------|----------------------------------------------------------|------|
| RMS                  | sqrt(mean(ax²+ay²+az²))               | Overall vibration level; baseline reference              | YES  |
| Impulse Factor       | peak_value / mean(abs_values)          | **Candidate** joint/bearing damage indicator — literature suggests it rises before rupture; to be validated on real hardware | YES  |
| Kurtosis             | kurtosis(rms_series, window=60s)       | **Candidate** impulsive event detector — high kurtosis may indicate shock events consistent with joint damage; to be validated | YES  |
| Crest Factor         | peak_value / rms_value                 | Candidate early-stage damage indicator; corroborates kurtosis | YES  |
| RMS Slope            | linregress(rms_series[-300s:]).slope   | Is overall vibration level trending upward?              | YES  |
| Axial imbalance      | std(accel_z) / mean(abs(accel_z))     | Candidate belt misalignment / lateral skew indicator     | YES  |
| FFT @ joint_freq     | FFT magnitude at f = speed/belt_length | Candidate direct joint-pass energy indicator — requires belt geometry and adequate sample rate; to be validated | MVP+ |
| FFT @ 2×joint_freq   | Second harmonic of joint frequency     | Candidate harmonic confirmation; corroborates FFT @ joint_freq | MVP+ |

> MVP+ features require confirmed belt geometry (S-001, S-002) from HARDWARE_SPEC.md §H.8.
> They default to DISABLED and activate automatically when env vars are set.

**Signal processing notes:**
- FFT requires consecutive samples at a known sample rate.
- At 1s telemetry interval: FFT max frequency = 0.5 Hz — insufficient for mechanical analysis.
- For meaningful FFT: telemetry_interval must be <= 100ms when hardware is confirmed.
- At 100ms: max frequency = 5 Hz; joint pass frequency for typical belts ≈ 0.1-1.0 Hz — adequate.
- The adapter accepts variable telemetry_interval_ms; this is configurable per device.

### 4.2 Temperature Features

| Feature              | Formula                             | Why It Matters       | MVP? |
|----------------------|-------------------------------------|----------------------|------|
| Mean (5 min)         | mean(temp, window=300s)             | Baseline thermal load| YES  |
| Rate of rise         | linregress(temp[-600s:]).slope      | Bearing overheating  | YES  |
| Exceedance fraction  | time_above_warn / window_len        | Sustained vs transient| YES |

### 4.3 Belt Speed Features

| Feature              | Formula                                       | Why It Matters              | MVP? |
|----------------------|-----------------------------------------------|-----------------------------|------|
| Mean speed           | mean(speed, 60s)                              | Baseline                    | YES  |
| Speed variability    | std(speed, 60s)                               | Flutter / tension change    | YES  |
| Slip index           | (nominal - mean_speed) / nominal              | Belt slip detection         | MVP+ |
| Instantaneous drop   | any(speed < 0.3 × nominal for > 3s)           | Jam event detection         | MVP+ |

> MVP+ requires confirmed nominal speed (S-002). Without it, raw speed value used directly.

### 4.4 Motor Current Features

| Feature              | Formula                                       | Why It Matters              | MVP? |
|----------------------|-----------------------------------------------|-----------------------------|------|
| Mean current         | mean(current, 60s)                            | Load baseline               | YES  |
| Current variability  | std(current, 60s)                             | Load instability            | YES  |
| Spike flag           | max(current) > 1.5 × mean                     | Jam / blockage indicator    | YES  |
| Load factor          | mean_current / rated_current                  | Overload percentage         | MVP+ |
| Drop flag            | mean < 0.3 × rated (while belt running)       | Belt detachment             | MVP+ |

> MVP+ requires confirmed rated motor current (S-003).

### 4.5 Cross-Sensor Fusion Features (Key Technical Differentiator)

| Feature                      | Condition                                          | What It Uniquely Detects         | MVP? |
|------------------------------|----------------------------------------------------|----------------------------------|------|
| speed_current_decoupling     | speed drops AND current does NOT rise proportionally | Belt slip (not overload)       | YES  |
| speed_current_overload       | speed drops AND current rises simultaneously        | Belt jam / blockage             | YES  |
| vib_temp_co_rise             | vib_rms AND temp both increasing over 5 min         | Bearing failure cascade         | YES  |
| speed_vib_asymmetry          | vib spikes NOT correlated with speed changes        | Joint damage (not mechanical slip)| YES|

These cross-sensor features are the strongest evidence of specific damage mechanisms
and the core of what differentiates this system from simple threshold monitoring.

---

## 5. Isolation Forest Configuration

```
Algorithm:    sklearn.ensemble.IsolationForest
Input:        14-feature vector (expandable; joint features added when geometry known)
Training:     10-30 minutes of confirmed NORMAL operation
              - Simulator NORMAL scenario: 10 min before any anomaly injection
              - Real hardware: first 10 min after calibration confirmation
Contamination: 0.02 (2% of training data assumed subtly anomalous)
n_estimators: 100
max_samples:  min(256, n_training_samples)
random_state: 42 (reproducible demo results)

Output mapping:
  sklearn raw score -> normalised [0.0, 1.0]:
  score = (raw - min_possible) / (max_possible - min_possible)

  State transition operating points (CONFIGURABLE — demo-calibrated, NOT scientifically
  validated failure thresholds; set by env vars and tuned during P10 hardware testing):
  score >= cfg.if_critical_threshold (default: 0.90) -> contributes to CRITICAL state
  score >= cfg.if_high_risk_threshold (default: 0.75) -> contributes to HIGH_RISK state
  score >= cfg.if_anomaly_threshold   (default: 0.55) -> EARLY_ANOMALY state
  score <  cfg.if_anomaly_threshold   (default: 0.55) -> NORMAL (no anomaly contribution)

  These default values were chosen to produce visible demo transitions on synthetic
  data. They MUST be re-calibrated against real hardware baseline data in P10.
  A miscalibrated threshold will produce either excessive false positives (too low)
  or missed detections (too high). Calibration procedure: train on 10 min NORMAL real
  data; verify EARLY_ANOMALY fires on injected anomaly before threshold breach.

Persistence:  joblib -> models/{device_id}_if_v{unix_ts}.pkl
Retraining:   Manual trigger via API (demo) OR automatic when
              > 20% of normal data is stale (background cron)
```

**Honest capability statement:**
- Detects multivariate deviations from the trained normal distribution. ✓
- No labelled failure data required. ✓
- Can detect novel failure modes not seen before. ✓
- Does NOT classify the failure type (only signals "unusual"). ✗
- Does NOT provide time-to-failure prediction without historical data. ✗

---

## 6. Risk Scoring Formula

```python
health_score = 100.0 * (
    1.0
    - W_vib     * clamp(vib_rms / cfg.vib_crit,           0.0, 1.0)
    - W_temp    * clamp(temp_c / cfg.temp_crit,            0.0, 1.0)
    - W_speed   * clamp(slip_index,                        0.0, 1.0)  # or raw if nominal unknown
    - W_current * clamp(load_factor,                       0.0, 1.0)  # or raw fraction if rated unknown
    - W_anomaly * anomaly_score
    - W_trend   * clamp(rms_slope_normalised,              0.0, 1.0)
)
health_score = max(0.0, min(100.0, health_score))
```

| Weight       | Default | Rationale                           | Configurable via    |
|--------------|---------|-------------------------------------|---------------------|
| W_vib        | 0.30    | Primary SIH26008 signal             | Env var + API       |
| W_temp       | 0.20    | Bearing/motor thermal health        | Env var + API       |
| W_speed      | 0.15    | Slip/jam indicator                  | Env var + API       |
| W_current    | 0.15    | Load anomaly indicator              | Env var + API       |
| W_anomaly    | 0.15    | Unsupervised ML contribution        | Env var + API       |
| W_trend      | 0.05    | Degradation direction bonus         | Env var + API       |

Sum enforced = 1.0 at startup. All weights reconfigurable without code changes.

**Joint Risk Index (when belt geometry is confirmed):**
```python
joint_risk = clamp(
    (fft_joint_amplitude - fft_joint_baseline) / max(fft_joint_baseline, 0.001),
    0.0, 1.0
)
```
Defaults to 0.0 (DISABLED) until belt_length + nominal_speed are set in env vars.

---

## 7. Demo State Machine

```
NORMAL
  Condition: health_score >= 80 AND anomaly_score < 0.55 AND no threshold breach
  Dashboard: Green, health gauge 80-100, normal sensor charts
  Transitions -> EARLY_ANOMALY

EARLY_ANOMALY  [THE KEY DIFFERENTIATOR — detection BEFORE threshold breach]
  Condition: anomaly_score >= 0.55 (sensor values still within warning thresholds)
  Dashboard: Amber pulse on AI panel, anomaly score shown, top features shown
  Alert: AI_ANOMALY severity=WARNING; evidence bundle with contributing features
  Message: "Statistical anomaly detected. Sensor values within range but pattern is unusual."
  Transitions -> WARNING (threshold breached) | NORMAL (anomaly resolves)

WARNING
  Condition: any sensor > warning_threshold
  Dashboard: Yellow alert banner, sensor evidence card, health score declining
  Alert: VIBRATION_WARNING / TEMP_WARNING / etc; evidence bundle
  Transitions -> HIGH_RISK (health<40 OR anomaly>0.75) | NORMAL (5 clean readings)

HIGH_RISK
  Condition: health_score < 40 OR (anomaly_score > 0.75 AND trend=DEGRADING)
  Dashboard: Orange banner, risk score prominent, "Inspection Recommended" indicator
  Alert: HIGH_RISK; evidence bundle with joint_risk_index (if available)
  Transitions -> CRITICAL (critical threshold) | WARNING (improvement)

CRITICAL
  Condition: any sensor > critical_threshold OR health_score < 20
  Dashboard: Red banner, complete evidence bundle, relay state
  Action: AUTO-ISSUE EMERGENCY_STOP command to device
  Alert: CRITICAL; evidence bundle; action_taken = "EMERGENCY_STOP issued"
  Transitions -> EMERGENCY_STOP (relay OPEN confirmed in telemetry)

EMERGENCY_STOP
  Condition: relay_state = "OPEN" confirmed in next telemetry message
  Dashboard: Red locked screen, large CONVEYOR STOPPED, full evidence log
  Requires: Operator acknowledgement + inspection note before any resume
  Transitions -> RECOVERY (operator ACK + inspection)

RECOVERY
  Condition: Operator issues RESUME command after acknowledging inspection
  Dashboard: Blue banner, "Recovery in progress", countdown of clean readings
  Required: 10 consecutive readings with ALL sensors within NORMAL range
  Action: Issue RESUME command; reset trend baseline; re-enable AI inference
  Transitions -> NORMAL (all clear) | CRITICAL (new breach during recovery)
```

---

## 8. Alert Evidence Bundle (Required on Every Alert)

```json
{
  "alert_id": "ALT_abc123",
  "device_id": "ESP_A1B2C3",
  "severity": "CRITICAL",
  "type": "VIBRATION_CRITICAL",
  "state_transition": "WARNING -> CRITICAL",
  "message": "Vibration RMS 3.4g exceeds critical threshold 2.5g",
  "timestamp_ms": 1725393600000,
  "sensor_evidence": {
    "vibration_rms":   { "value": 3.4,  "threshold": 2.5,  "unit": "g",   "breach": true  },
    "temperature":     { "value": 52.1, "threshold": 75.0, "unit": "C",   "breach": false },
    "belt_speed":      { "value": 2.3,  "threshold_min": 0.5, "unit": "m/s", "breach": false },
    "motor_current":   { "value": 18.2, "threshold": 28.0, "unit": "A",   "breach": false }
  },
  "ai_evidence": {
    "health_score": 22,
    "anomaly_score": 0.87,
    "risk_level": "CRITICAL",
    "joint_risk_index": 0.45,
    "health_trend": "DEGRADING",
    "top_contributing_features": [
      { "feature": "vibration_rms",    "contribution": 0.42 },
      { "feature": "impulse_factor",   "contribution": 0.28 },
      { "feature": "kurtosis",         "contribution": 0.18 }
    ]
  },
  "device_state": {
    "before": "WARNING",
    "after":  "CRITICAL",
    "relay_state": "OPEN"
  },
  "action_taken": "EMERGENCY_STOP command issued automatically",
  "operator_options": ["ACKNOWLEDGE", "RESUME_AFTER_INSPECTION"]
}
```

The dashboard renders EVERY field of this bundle in the alert detail panel.
No "black box" — every decision is explainable to judges.

---

## 9. Minimum Viable Feature Set for Demo

| Feature                  | In MVP? | Demo Moment                                         |
|--------------------------|---------|-----------------------------------------------------|
| vibration_rms            | YES     | Core signal; chart trend shown live                 |
| impulse_factor           | YES     | Rises before RMS breach — proves pre-damage detection|
| kurtosis                 | YES     | Separates joint damage from friction noise          |
| belt_speed               | YES     | Slip shown in real-time                             |
| motor_current            | YES     | Load anomaly confirmation                           |
| speed_current_decoupling | YES     | Cross-sensor fusion demo moment                     |
| vib_temp_co_rise         | YES     | Bearing failure cascade scenario                    |
| rms_slope                | YES     | Trend: "degrading for the last 3 minutes"           |
| anomaly_score            | YES     | AI layer; visible before threshold breach           |
| health_score             | YES     | Integrated 0-100 number; drops progressively        |
| fft_joint_freq           | MVP+    | Only if belt geometry confirmed before demo         |
| joint_risk_index         | MVP+    | Only if belt geometry confirmed before demo         |
| load_factor              | MVP+    | Only if motor rating confirmed before demo          |
| LSTM forecasting         | NO      | Deferred — cannot honestly claim without data       |
| Time-to-failure          | NO      | Deferred — cannot honestly claim without data       |

---

## 10. Synthetic Scenario Playbook (Simulator + Demo + AI Training)

| Scenario          | Duration | What the Simulator Injects                           | Expected System Response                |
|-------------------|----------|------------------------------------------------------|-----------------------------------------|
| NORMAL            | 10+ min  | All sensors within configured normal bands           | health=85-100; anomaly<0.3; NORMAL      |
| EARLY_VIBRATION   | 60 s     | vib_rms +30% above baseline; still below warn thresh | anomaly>0.55; EARLY_ANOMALY; no relay   |
| JOINT_DEGRADING   | 5 min    | kurtosis +5%/min; impulse_factor +5%/min; RMS rising | health declining; WARNING; joint_risk rising|
| BELT_SLIP         | 30 s     | speed -40%; current +10%                             | speed_current_decoupling; WARNING       |
| OVERLOAD          | 20 s     | current +80% of configured critical                  | WARNING -> CRITICAL; emergency stop     |
| BELT_JAM          | 10 s     | speed -> 0; current -> max                           | CRITICAL immediate; emergency stop      |
| BEARING_CASCADE   | 3 min    | temp +2°C/min; vib_rms +20%; vib_temp_co_rise        | health declining; HIGH_RISK; WARNING    |
| JOINT_RUPTURE     | climax   | kurtosis spike + speed anomaly simultaneously        | CRITICAL; max anomaly; emergency stop   |

Scenarios are chainable. Demo script: NORMAL (60s) -> JOINT_DEGRADING (5min) -> JOINT_RUPTURE (30s).
This shows the complete detection arc: AI early warning -> progressive risk -> emergency stop.

---

## 11. What Is Deferred (Explicitly Not in Prototype)

| Item                         | Why Deferred                                              |
|------------------------------|-----------------------------------------------------------|
| LSTM / deep learning models  | Requires weeks of labelled failure data; not honest       |
| Random Forest classifier     | Requires labelled failure examples; none available        |
| Predicted time-to-failure    | Cannot honestly claim without historical trajectories     |
| Computer vision / cameras    | Not confirmed in scope (S-005)                            |
| Magnetic / X-ray sensing     | Not confirmed in scope                                    |
| Multi-device fleet analytics | Scale not confirmed (S-006)                               |
| OTA model retraining         | Post-MVP operational feature                              |
| Production ML pipeline       | Kubeflow / MLflow out of scope for prototype              |

---

## 12. AI Service Package Structure

```
packages/ai_service/
  main.py                    <- Scheduler: per-device inference loop (every 60s)
  config.py                  <- All weights, thresholds, window sizes (env-var driven)
  pipeline/
    feature_extractor.py     <- Rolling window; all features; optional joint features
    tier2_anomaly.py         <- IsolationForest wrapper; score normalisation
    tier3_risk_scorer.py     <- Health score formula; joint risk; trend classification
    evidence_builder.py      <- Assembles complete alert evidence bundle
    cross_sensor_fusion.py   <- Decoupling, co-rise, asymmetry detectors
  models/
    model_store.py           <- joblib serialise/load with versioning
    trainer.py               <- Baseline training on NORMAL data; validation
    .gitkeep
  data/
    data_client.py           <- Read rolling telemetry from Redis + SQLite
    result_writer.py         <- Write to SQLite ai_predictions; update Redis; publish alert
  tests/
    test_feature_extractor.py
    test_tier2_anomaly.py
    test_tier3_risk_scorer.py
    test_cross_sensor_fusion.py
    test_evidence_builder.py
  requirements.txt           <- scikit-learn, pandas, numpy, scipy, joblib, redis, sqlalchemy
```
