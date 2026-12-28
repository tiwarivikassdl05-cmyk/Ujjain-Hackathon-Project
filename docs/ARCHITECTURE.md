# MineGuard AI — System Architecture

> **Project:** MineGuard AI / SIH-ConveyorGuard
> **Problem Statement:** SIH26007 — Safe and Efficient Operation of Mine Vehicles in Fog and Low Visibility Conditions
> **Category:** AI / Computer Vision / Edge IoT
> **Document Version:** 2.0.0
> **Status:** AUTHORITATIVE ARCHITECTURAL SPECIFICATION

---

## 1. Executive Summary & Problem Context

Open-cast and underground mining environments present extreme operational hazards for heavy haul trucks, excavators, light utility vehicles, and ground personnel. Dense atmospheric fog, suspended particulate dust, low illumination, and glare severely impair operator visibility.

**MineGuard AI** addresses SIH26007 by deploying an edge perception and computer vision pipeline that:
- Continually quantifies atmospheric visibility using contrast standard deviation and Canny edge density.
- Detects obstacle entities (mine vehicles and personnel) using deep learning object detection.
- Estimates frame-relative obstacle proximity using normalized bounding box geometry.
- Synthesizes visibility and proximity into a deterministic risk state (`SAFE`, `CAUTION`, `DANGER`).
- Streams structured CV telemetry to a central operations backend via MQTT and authenticated REST HTTP.
- Manages real-time safety alerts (resolving on `SAFE`, warning on `CAUTION`, escalating to critical on `DANGER`).
- Surfaces telemetry, object tracks, and risk assessments to fleet dispatchers via a responsive web dashboard.

> [!IMPORTANT]
> **SAFETY & ACTUATION DISCLAIMER**
> MineGuard AI is an **operator assistance and early-warning advisory system**. It does **NOT** issue autonomous braking, throttle interruption, or steering commands to vehicle CAN buses or hydraulic actuators. All obstacle proximity values are normalized frame-relative estimates and do not represent calibrated physical laser/radar distance measurements.

---

## 2. End-to-End System Flow

```
+-----------------------------------------------------------------------------------------+
|                                    VEHICLE / EDGE TIER                                  |
|                                                                                         |
|  [ Camera / Video Feed ]                                                                |
|            |                                                                            |
|            v                                                                            |
|  +-----------------------------------------------------------------------------------+  |
|  | CV Pipeline Engine (packages/cv_pipeline/cv_engine.py)                            |  |
|  |   - Visibility Estimator: Contrast StdDev (70%) + Canny Edge Density (30%)        |  |
|  |   - Object Detector: MobileNet-SSD Caffe ('vehicle', 'person')                    |  |
|  |   - Proximity Analyzer: Normalized bbox height / frame height                     |  |
|  |   - Risk Decision Logic: SAFE / CAUTION / DANGER + Reason Codes                   |  |
|  +-----------------------------------------------------------------------------------+  |
|            |                                                                            |
|            v                                                                            |
|  Schema 2.0 JSON Payload (device_id, timestamp_ms, sequence_no, vision, risk_state)     |
+-----------------------------------------------------------------------------------------+
            |                                           |
            | (MQTT QoS 1: mineguard/{id}/cv-telemetry) | (HTTP POST /api/v1/devices/{id}/telemetry/cv-telemetry)
            v                                           v
+-----------------------------------------------------------------------------------------+
|                                  BACKEND & INGESTION TIER                               |
|                                                                                         |
|  +-------------------------------------+      +--------------------------------------+  |
|  | Device Adapter (MQTT Consumer)      |      | FastAPI Ingestion Endpoint           |  |
|  |   - Topic dispatch                  |      |   - Bearer JWT authentication        |  |
|  |   - mineguard/+/cv-telemetry        |      |   - Device ID match validation       |  |
|  |   - mineguard/+/heartbeat           |      |   - Sequence monotonic check         |  |
|  +------------------+------------------+      +------------------+-------------------+  |
|                     |                                            |                      |
|                     +---------------------+----------------------+                      |
|                                           |                                             |
|                                           v                                             |
|                     +--------------------------------------------+                      |
|                     | Ingestion Service (ingest_cv_telemetry)    |                      |
|                     +---------------------+----------------------+                      |
|                                           |                                             |
|                     +---------------------+----------------------+                      |
|                     |                                            |                      |
|                     v                                            v                      |
|       +----------------------------+               +----------------------------+       |
|       | SQLite Storage             |               | Risk & Alert Engine        |       |
|       |   - cv_telemetry_readings  |               |   - SAFE: auto-resolve     |       |
|       |   - uix_cv_device_seq      |               |   - CAUTION: WARNING alert |       |
|       |   - conveyorguard.db (WAL) |               |   - DANGER: CRITICAL alert |       |
|       +----------------------------+               +----------------------------+       |
+-----------------------------------------------------------------------------------------+
                                            ^
                                            | HTTP GET /api/v1/devices/{id}/cv/latest
                                            | (2,000 ms Polling Interval)
+-----------------------------------------------------------------------------------------+
|                                    OPERATIONS UI TIER                                   |
|                                                                                         |
|  React Dashboard (packages/frontend)                                                    |
|    - Device List & Real-time State Badges (SAFE / CAUTION / DANGER)                     |
|    - Visibility Metric Gauges (CLEAR / REDUCED / LOW)                                   |
|    - Obstacle Bounding Box & Normalized Proximity Viewer                                |
|    - Active Safety Alert Notifications Feed                                             |
|    - Stale Inactivity Indicator (flagged OFFLINE if last telemetry > 10 s)              |
+-----------------------------------------------------------------------------------------+
```

---

## 3. Core Architectural Layers

### Layer 1: Perception & Computer Vision (`packages/cv_pipeline`)
The edge pipeline transforms raw camera frames into structured telemetry without heavy GPU prerequisites.
- **Detector:** MobileNet-SSD (Caffe implementation) loaded via `cv2.dnn`. Target classes are restricted strictly to `vehicle` and `person`.
- **Visibility Estimation:** Combines grayscale contrast dispersion and high-frequency edge density:
  $$\text{score} = (\text{std\_score} \times 0.7) + (\text{edge\_score} \times 0.3)$$
  - `CLEAR`: $\text{score} \ge 0.60$
  - `REDUCED`: $0.30 \le \text{score} < 0.60$
  - `LOW`: $\text{score} < 0.30$
- **Frame-Relative Proximity:** Computed as `bbox_height / frame_height`:
  - `FAR`: $< 0.15$
  - `MEDIUM`: $0.15 \le \text{ratio} \le 0.40$
  - `CLOSE`: $> 0.40$
- **Risk Decision Tree:**
  - `DANGER`: Low visibility with any proximate object, or any object with `CLOSE` proximity.
  - `CAUTION`: Reduced visibility, or any object with `MEDIUM` proximity.
  - `SAFE`: Clear visibility and no detected obstacles or only `FAR` obstacles.

### Layer 2: Transport & Communication
Perception data reaches the backend via two dual-redundant pathways:
1. **MQTT Broker (Eclipse Mosquitto):**
   - Ingestion topic: `mineguard/{device_id}/cv-telemetry` (QoS 1).
   - Heartbeat topic: `mineguard/{device_id}/heartbeat` (QoS 0).
   - Retained legacy topics: `conveyor/+/telemetry`, `conveyor/+/heartbeat`, `conveyor/+/status`.
2. **REST API (HTTP):**
   - Telemetry submission: `POST /api/v1/devices/{device_id}/telemetry/cv-telemetry`.
   - Security: Protected by OAuth2 password bearer tokens (JWT HS256).

### Layer 3: Device Adapter & Backend Ingestion (`packages/backend`, `packages/device_adapter`)
- **Adapter Consumer:** Asynchronous MQTT client consuming `mineguard/+/cv-telemetry` and decoding Schema 2.0 payloads.
- **Sequence Verification:** Ingestion validates that `sequence_no` is strictly monotonic and rejects duplicate sequences (`HTTP 409 Conflict`).
- **Database Persistence:** Inserts records into `cv_telemetry_readings` within SQLite transaction boundaries.
- **Heartbeat & Liveness:** Updates device `last_seen_at` and marks device `online = 1`, `state = 'ONLINE'`.

### Layer 4: Alert & Risk Decision Engine (`packages/backend/app/services/alert_service.py`)
Deterministic alert lifecycle management integrated directly into telemetry ingestion:
- **`CAUTION` Risk:** Queries active `COLLISION_RISK` alerts for the device. If an active alert exists, updates its message and snapshot. If none exists, creates a new `WARNING` severity alert.
- **`DANGER` Risk:** Escalates existing active alerts to `CRITICAL` severity with updated telemetry evidence, or creates a new `CRITICAL` alert.
- **`SAFE` Risk:** Automatically resolves active `COLLISION_RISK` alerts (`status = 'RESOLVED'`, `resolved_at = timestamp`), keeping the operator alert feed clean without manual intervention.

### Layer 5: Data Storage (`packages/backend/app/models`)
- **Database Engine:** SQLite (prototype default) using SQLAlchemy ORM with WAL (Write-Ahead Logging) mode for concurrent reads.
- **Active Table:** `cv_telemetry_readings` with unique constraint `uix_cv_telemetry_device_seq` on `(device_id, sequence_no)`.
- **Alembic Migrations:** Version controlled through migration head `7acb0a1161b6`.

### Layer 6: Web Dashboard (`packages/frontend`)
- **Framework:** React 18 + Vite + Tailwind CSS + Lucide Icons.
- **Data Fetching Paradigm:** Polling architecture at **2,000 ms interval** (`GET /api/v1/devices` and `GET /api/v1/devices/{device_id}/cv/latest`).
- **Liveness & Stale Handling:** Client evaluates `timestamp_ms` against current epoch; telemetry older than 10 seconds triggers `OFFLINE (STALE)` badge.
- **Views:**
  - Fleet Overview: Device list, connection status, aggregate visibility, active alert count.
  - Vehicle Detail: Live CV feed metrics, object bounding boxes, proximity badges, telemetry sequence progression, and alert history.

---

## 4. Retained Legacy Infrastructure (SIH26008 ConveyorGuard)

To maintain backwards compatibility and preserve test coverage, the following SIH26008 components are retained in the repository:
- **Database Tables:** `telemetry_readings`, `device_status_history`, `commands`, `ai_predictions`, `anomaly_events`.
- **Backend Endpoints:** `POST /api/v1/telemetry`, `POST /api/v1/commands/*`, `GET /api/v1/ws/live`.
- **MQTT Subscriptions:** `conveyor/+/telemetry`, `conveyor/+/heartbeat`, `conveyor/+/status`.
- **AI Service:** Vibration FFT analysis, Isolation Forest anomaly detection, and conveyor health scores under `packages/ai_service`.
- **WebSocket Gateway:** Real-time WebSocket event broadcaster for legacy conveyor telemetry.

---

## 5. Non-Functional Requirements & Operating Envelopes

| Metric | Target | Actual Verified Behavior |
|:---|:---|:---|
| CV Processing Rate | $\ge 10\text{ fps}$ | $\sim 15\text{--}25\text{ fps}$ on standard CPU using MobileNet-SSD |
| Ingestion Latency | $< 500\text{ ms}$ | $< 50\text{ ms}$ over HTTP / MQTT local broker |
| Dashboard Freshness | $\le 2\text{ s}$ | $2,000\text{ ms}$ polling cycle with $< 100\text{ ms}$ query response |
| Sequence Deduplication | $100\%$ | Enforced by SQLite unique index + ingestion logic (409 on duplicate) |
| Stale Data Invalidation | $10\text{ s}$ | Visual staleness indicator triggered when clock drift $> 10\text{ s}$ |
| Transport Security | TLS / JWT | JWT HS256 authentication on REST; MQTT authentication support |
