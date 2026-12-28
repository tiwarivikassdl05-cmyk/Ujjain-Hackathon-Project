# MineGuard AI / SIH-ConveyorGuard — Hardware / Software Data Contract

> **Project:** MineGuard AI / SIH-ConveyorGuard
> **Problem Statement:** SIH26007 — Safe and Efficient Operation of Mine Vehicles in Fog and Low Visibility Conditions
> **Document Version:** 2.0.0
> **Status:** AUTHORITATIVE DATA CONTRACT

---

## 1. Overview & System Boundary

This contract specifies the network protocols, message topics, payload structures, and field semantics exchanged between edge perception devices (or the CV pipeline / simulator) and the backend ingestion tier.

```
+-------------------------------------------------------------------------+
| EDGE PERCEPTION TIER (Camera / CV Pipeline / Edge Computer)             |
|   - MobileNet-SSD Object Detector ('vehicle', 'person')                 |
|   - Visibility Estimator (Contrast StdDev + Canny Edge Density)         |
|   - Risk Classifier (SAFE / CAUTION / DANGER)                           |
+-------------------------------------------------------------------------+
                                    |
                    MQTT Topics (QoS 1 / QoS 0)
                                    |
                                    v
+-------------------------------------------------------------------------+
| DEVICE ADAPTER & INGESTION TIER (Broker & Ingestion Service)             |
|   - Subscribes to: mineguard/{device_id}/cv-telemetry                   |
|   - Subscribes to: mineguard/{device_id}/heartbeat                      |
|   - Validates Schema 2.0 & sequence monotonic ordering                  |
|   - Persists to cv_telemetry_readings & updates Alert Engine            |
+-------------------------------------------------------------------------+
```

> [!IMPORTANT]
> **SAFETY & METRIC DISCLAIMER**
> 1. **No Autonomous Vehicle Control:** MineGuard AI is an advisory collision-avoidance and visibility warning system. It does **not** actuate vehicle brakes, steering, or engine throttle.
> 2. **Frame-Relative Proximity:** Obstacle proximity values (`FAR`, `MEDIUM`, `CLOSE`) are computed strictly from normalized bounding box vertical ratios relative to camera frame height. They do **not** represent physical meters or laser/radar distance measurements.

---

## 2. Active SIH26007 Contract: Computer Vision Perception

### 2.1 MQTT Broker Configuration

| Parameter | Value |
|:---|:---|
| Protocol | MQTT 3.1.1 over plain TCP |
| Broker Port | `1883` |
| CV Telemetry QoS | `1` (At least once delivery) |
| Heartbeat QoS | `0` (Fire and forget) |
| Retained Messages | `false` |

### 2.2 Active MQTT Topic Namespace

```
mineguard/
  {device_id}/
    cv-telemetry    <- Edge device publishes perception telemetry (QoS 1)
    heartbeat       <- Edge device publishes periodic liveness pings (QoS 0)
```

**`{device_id}` Format:** Alphanumeric identifier assigned to the mine vehicle / edge perception unit (e.g., `MINE_HAUL_01`, `EXCAVATOR_04`).

---

### 2.3 CV Telemetry JSON Schema (Version 2.0)

**Topic:** `mineguard/{device_id}/cv-telemetry`
**HTTP Equivalent:** `POST /api/v1/devices/{device_id}/telemetry/cv-telemetry`
**Publish Frequency:** $5\text{--}10\text{ Hz}$ or frame-rate paced (simulator default: $1\text{ s}$)

#### Example Payload
```json
{
  "schema_version": "2.0",
  "device_id": "MINE_HAUL_01",
  "timestamp_ms": 1725393600000,
  "sequence_no": 104,
  "pipeline_status": "HEALTHY",
  "vision": {
    "visibility_score": 0.78,
    "visibility_state": "CLEAR",
    "objects_detected": [
      {
        "class": "vehicle",
        "confidence": 0.91,
        "bbox": [120, 200, 310, 480],
        "proximity": "MEDIUM"
      }
    ]
  },
  "risk_state": "SAFE",
  "reason_codes": [],
  "error_detail": null
}
```

#### Field Specifications

| Field | Type | Mandatory | Semantics & Permitted Values |
|:---|:---|:---|:---|
| `schema_version` | string | Yes | Fixed value `"2.0"`. |
| `device_id` | string | Yes | Target device identifier. Must match URL/topic parameter. |
| `timestamp_ms` | int64 | Yes | Capture timestamp in Unix epoch milliseconds. |
| `sequence_no` | integer | Yes | Monotonically increasing counter per device. Enforced unique. |
| `pipeline_status` | string | Yes | `"HEALTHY"`, `"DEGRADED"`, `"OFFLINE"`. |
| `vision` | object | No | Present when `pipeline_status` is `"HEALTHY"` or `"DEGRADED"`. |
| `vision.visibility_score` | float | Yes | Estimated visibility index between `0.0` and `1.0`. |
| `vision.visibility_state` | string | Yes | `"CLEAR"`, `"REDUCED"`, or `"LOW"`. |
| `vision.objects_detected` | array | Yes | Array of detected obstacle objects (may be empty `[]`). |
| `objects_detected[].class`| string | Yes | `"vehicle"` or `"person"`. |
| `objects_detected[].confidence` | float | Yes | Detection confidence score between `0.0` and `1.0`. |
| `objects_detected[].bbox` | array | Yes | Bounding box coordinates: `[ymin, xmin, ymax, xmax]` in pixels. |
| `objects_detected[].proximity` | string | Yes | `"FAR"`, `"MEDIUM"`, `"CLOSE"`. |
| `risk_state` | string | Yes | Operational risk state: `"SAFE"`, `"CAUTION"`, or `"DANGER"`. |
| `reason_codes` | string[] | Yes | Diagnostic triggers, e.g. `["LOW_VISIBILITY"]`, `["PROXIMITY_CLOSE_PERSON"]`. |
| `error_detail` | string | No | Descriptive error string when `pipeline_status` is not `"HEALTHY"`. |

---

### 2.4 Perception & Metric Definitions

#### Atmospheric Visibility Estimation
Computed from grayscale contrast variance and high-frequency edge density:
$$\text{score} = (\text{std\_score} \times 0.7) + (\text{edge\_score} \times 0.3)$$
- **`CLEAR`**: $\text{score} \ge 0.60$ — Minimal atmospheric attenuation.
- **`REDUCED`**: $0.30 \le \text{score} < 0.60$ — Moderate haze, fog, or dust.
- **`LOW`**: $\text{score} < 0.30$ — Severe visibility impairment.

#### Frame-Relative Obstacle Proximity
Determined by the ratio of bounding box height to the total frame height:
$$\text{ratio} = \frac{\text{bbox\_ymax} - \text{bbox\_ymin}}{\text{frame\_height}}$$
- **`FAR`**: $\text{ratio} < 0.15$
- **`MEDIUM`**: $0.15 \le \text{ratio} \le 0.40$
- **`CLOSE`**: $\text{ratio} > 0.40$

#### Deterministic Risk State Classification
- **`DANGER`**: Triggered when any detected obstacle has `CLOSE` proximity, or when visibility is `LOW` while any obstacle is in view.
- **`CAUTION`**: Triggered when any detected obstacle has `MEDIUM` proximity, or when visibility is `REDUCED`.
- **`SAFE`**: Clear visibility with either no detected obstacles or only `FAR` obstacles.

---

### 2.5 MineGuard Heartbeat Schema

**Topic:** `mineguard/{device_id}/heartbeat`
**Direction:** Edge Device $\rightarrow$ Broker $\rightarrow$ Ingestion
**QoS:** `0`
**Interval:** Periodic (default every $10\text{--}30\text{ s}$)

```json
{
  "device_id": "MINE_HAUL_01",
  "timestamp_ms": 1725393600000,
  "state": "ONLINE"
}
```

Backend updates device `last_seen_at` and marks `online = 1`, `state = 'ONLINE'`. If no telemetry or heartbeat is received within 10 seconds, the frontend flags the device as `OFFLINE (STALE)`.

---

## 3. Retained Legacy Contract: Conveyor Belt Sensors (SIH26008)

The following contract definitions are retained for backwards compatibility with the conveyor hardware prototype.

### 3.1 Legacy Conveyor MQTT Topics

```
conveyor/
  {device_id}/
    telemetry         <- Sensor readings (vibration, temp, speed, current)
    status            <- Device configuration and health (retained)
    heartbeat         <- Periodic liveness ping
    cmd/
      emergency_stop  <- E-stop command from backend
      config_update   <- Configuration threshold updates
```

### 3.2 Legacy Telemetry Payload (Schema 1.0)

**Topic:** `conveyor/{device_id}/telemetry` (QoS 1)

```json
{
  "schema_version": "1.0",
  "device_id": "ESP_A1B2C3",
  "timestamp_ms": 1725393600000,
  "sequence_no": 42,
  "sensors": {
    "vibration": {
      "accel_x": 0.12,
      "accel_y": -0.03,
      "accel_z": 9.81,
      "rms": 0.13,
      "unit": "g"
    },
    "temperature": {
      "value": 38.5,
      "unit": "C"
    },
    "belt_speed": {
      "value": 2.35,
      "unit": "m/s"
    },
    "motor_current": {
      "value": 14.2,
      "unit": "A"
    },
    "extra": []
  },
  "local_alert": {
    "active": false,
    "reason": null
  },
  "relay_state": "CLOSED",
  "wifi_rssi": -67,
  "free_heap_bytes": 28432
}
```

### 3.3 Legacy Commands

- **`conveyor/{device_id}/cmd/emergency_stop`**: Triggers local motor circuit relay trip (`OPEN`).
- **`conveyor/{device_id}/cmd/config_update`**: Dynamically adjusts on-device vibration, temperature, speed, and current thresholds.
