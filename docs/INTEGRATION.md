> [!WARNING]
> **PROJECT MIGRATION IN PROGRESS**
> This document was originally drafted for **SIH26008 ConveyorGuard**. 
> The project has been officially re-targeted to **SIH26007 MineGuard AI** (Safe and Efficient Operation of Mine Vehicles in Fog and Low Visibility Conditions).
> Much of the domain-specific conveyor belt terminology (vibration, belt slip, joint rupture) in this document is **DEPRECATED** and pending a rewrite. 
> Core infrastructure concepts (FastAPI, React, MQTT, Auth) remain valid.

# ConveyorGuard — Integration Architecture

> **Project:** SIH-ConveyorGuard | SIH26008
> **Document Version:** 1.0.0

---

## 1. Service Startup Sequence

All services must start in this order (handled by `scripts/start_all.sh`):

```
1. redis-server          -- Event bus and cache
2. mosquitto             -- MQTT broker
3. backend (uvicorn)     -- REST API + WebSocket
4. device_adapter        -- MQTT subscriber -> Backend bridge
5. ai_service            -- Background analytics loop
6. simulator (optional)  -- Device simulation (dev only)
7. frontend (vite)       -- React dev server (dev only)
```

**Health gate:** Each service waits for its upstream dependencies before proceeding.
- Backend: waits for Redis (ping) and SQLite file access
- device_adapter: waits for MQTT broker (connect retry) and Backend (/health check)
- ai_service: waits for Redis and SQLite

---

## 2. Data Flow — Telemetry Path

```
ESP8266 Firmware
  |
  | PUBLISH conveyor/{id}/telemetry (MQTT QoS 1)
  v
Mosquitto Broker
  |
  | SUBSCRIBE conveyor/+/telemetry
  v
Device Adapter Service
  |
  +-- 1. Validate JSON schema (version + required fields)
  |
  +-- 2. Resolve device_id -> internal device record (DB lookup, cached in Redis)
  |
  +-- 3. Write to SQLite: telemetry_readings table
  |
  +-- 4. Update Redis HSET: devices:{device_id}:latest_telemetry
  |
  +-- 5. PUBLISH to Redis channel: telemetry:{device_id}
  |
  +-- 6. Call Alert Engine (in-process): evaluate thresholds
       |
       +-- If threshold breached: create alert in DB, PUBLISH to Redis: alerts
  v
WebSocket Gateway (subscribed to Redis channels)
  |
  | Push JSON events to all connected dashboard clients
  v
React Dashboard
  |
  +-- Update sensor charts (TELEMETRY event)
  +-- Show toast + update alert table (ALERT event)
  +-- Update device state badge (DEVICE_STATE event)
```

---

## 3. Device Simulator — Integration Point

The simulator replaces the ESP8266 firmware for software-only testing.

```
packages/simulator/
  main.py              <- CLI entry point
  scenarios/
    normal.py          <- Steady-state realistic readings
    anomaly.py         <- Spike injection scenarios
    joint_degradation.py <- Progressive joint wear simulation
    belt_slip.py       <- Speed reduction pattern
  device.py            <- SimulatedDevice class (MQTT publisher)
  config.py            <- Scenario parameters
```

**CLI Usage:**
```bash
# Run 2 virtual devices in normal mode
python main.py --devices 2 --scenario normal --interval 1.0

# Run 1 device in anomaly mode (vibration spike after 60s)
python main.py --devices 1 --scenario anomaly --anomaly_after 60

# Run joint degradation scenario (progressive over 10 minutes)
python main.py --devices 1 --scenario joint_degradation --duration 600
```

**Integration guarantee:** The simulator publishes to the identical MQTT topics and
JSON schema as the real ESP8266 firmware. Any schema change MUST be reflected in both.

---

## 4. Alert Engine Integration

```
Device Adapter receives telemetry
  |
  v
AlertEngine.evaluate(device_id, telemetry_row, device_config)
  |
  +-- Load current alert state for device from Redis
  |
  +-- Compare each sensor to WARNING and CRITICAL thresholds
  |
  +-- Determine new alert state (state machine — see §5)
  |
  +-- If state changed:
  |    - Write alert record to SQLite
  |    - Publish ALERT event to Redis
  |    - If SHUTDOWN: publish EMERGENCY_STOP command to MQTT
  |
  +-- Update device state in Redis + SQLite
```

---

## 5. Alert State Machine

```
States: NORMAL -> WARNING -> CRITICAL -> SHUTDOWN
         ^           |           |
         |           v           v
         +------- RESOLVED <----+

Transitions:
  NORMAL    -> WARNING    : any warning threshold breached
  WARNING   -> CRITICAL   : any critical threshold breached
  CRITICAL  -> SHUTDOWN   : sustained critical for > 3 readings OR operator command
  SHUTDOWN  -> NORMAL     : operator issues RESUME command AND all sensors back to normal
  CRITICAL  -> NORMAL     : all sensors return below warning threshold for 5 readings
  WARNING   -> NORMAL     : all sensors return below warning threshold for 5 readings

Deduplication rule:
  Do NOT create a new alert if an ACTIVE alert of the same type and severity
  already exists for the device. Only create when state changes.
```

---

## 6. AI Service Integration

```
ai_service main loop (runs every 60 seconds per device):
  |
  +-- Read last 60 telemetry rows from SQLite for device
  |
  +-- Extract features (feature_extractor.py)
  |
  +-- Run IsolationForest inference -> anomaly_score
  |
  +-- Compute health score
  |
  +-- Run joint degradation analysis (every 5 min)
  |
  +-- Write to SQLite: ai_predictions, anomaly_events
  |
  +-- Update Redis HSET: devices:{id}:health_score
  |
  +-- If anomaly_score > 0.6: create AI_ANOMALY alert via alert engine
  |
  +-- If joint_risk_index > 0.7: create JOINT_RISK_HIGH alert
  |
  +-- Run forecaster (every 15 min) -> write to ai_predictions
```

---

## 7. WebSocket Gateway Integration

```python
# packages/backend/app/websocket/gateway.py

# On client connect:
#   1. Validate JWT token (query param)
#   2. Subscribe to Redis channels:
#      - telemetry:*  (all devices)
#      - alerts
#      - device_state
#   3. Send current device states snapshot to new client

# On Redis message:
#   1. Determine target audience (all clients / device-specific)
#   2. Format as WebSocket JSON event (see API_SPEC.md §7)
#   3. Send to all connected eligible clients

# On client disconnect:
#   1. Unsubscribe from Redis channels
#   2. Remove from connection pool
```

---

## 8. Environment Variables

All services read configuration from environment variables.
A `scripts/dev.env` template is provided:

```bash
# MQTT
MQTT_HOST=localhost
MQTT_PORT=1883
MQTT_USERNAME=                 # UNKNOWN - depends on mosquitto config
MQTT_PASSWORD=                 # UNKNOWN

# Database
DATABASE_URL=sqlite:///./conveyor_guard.db

# Redis
REDIS_URL=redis://localhost:6379/0

# JWT
JWT_SECRET=CHANGE_ME_IN_PRODUCTION
JWT_ALGORITHM=HS256
JWT_EXPIRE_HOURS=24

# Backend
BACKEND_HOST=0.0.0.0
BACKEND_PORT=8000
LOG_LEVEL=INFO

# AI Service
AI_INFERENCE_INTERVAL_SECONDS=60
AI_MODEL_DIR=./models
AI_TRAINING_BASELINE_MINUTES=30

# Frontend (Vite .env)
VITE_API_BASE_URL=http://localhost:8000
VITE_WS_URL=ws://localhost:8000/ws/live
```

---

## 9. Monorepo Package Structure

```
SIH-ConveyorGuard/
  docs/                    <- Architecture documents (this folder)
  packages/
    firmware/              <- ESP8266 Arduino sketch
      src/
        main.ino
        config.h
        sensors/
        mqtt/
        emergency_stop/
      README.md
    backend/               <- FastAPI application
      app/
        api/               <- Route handlers
        models/            <- SQLAlchemy ORM models
        schemas/           <- Pydantic schemas
        services/          <- Business logic
        alert_engine/
        websocket/
        auth/
        db.py
        main.py
      migrations/          <- Alembic migration scripts
      tests/
      requirements.txt
      alembic.ini
    device_adapter/        <- MQTT subscriber bridge
      adapter.py
      validator.py
      tests/
      requirements.txt
    ai_service/            <- Analytics and ML
      (see AI_SPEC.md §7)
    simulator/             <- Python device simulator
      (see §3 above)
    frontend/              <- React dashboard
      src/
        pages/
        components/
        hooks/
        store/             <- Zustand state
        api/               <- Axios clients
        ws/                <- WebSocket client
      public/
      package.json
      vite.config.ts
      tailwind.config.js
  scripts/
    start_all.sh           <- Start all services
    stop_all.sh
    dev.env                <- Environment template
    seed_db.py             <- Seed test devices/users
  e2e/                     <- Playwright end-to-end tests
  locust_tests/            <- Load tests
  .gitignore
  README.md
```

---

## 10. Demo Startup Checklist

```
[ ] 1. Copy scripts/dev.env -> .env and set JWT_SECRET
[ ] 2. Install Python deps: pip install -r packages/backend/requirements.txt
[ ] 3. Install frontend deps: npm install (packages/frontend)
[ ] 4. Run DB migrations: alembic upgrade head
[ ] 5. Seed database: python scripts/seed_db.py
[ ] 6. Start all services: bash scripts/start_all.sh
[ ] 7. Open dashboard: http://localhost:5173
[ ] 8. Login with admin / changeme
[ ] 9. Verify simulated device appears ONLINE
[ ] 10. Trigger anomaly: python packages/simulator/main.py --scenario anomaly
[ ] 11. Observe alert in dashboard
```
