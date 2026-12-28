> [!WARNING]
> **PROJECT MIGRATION IN PROGRESS**
> This document was originally drafted for **SIH26008 ConveyorGuard**. 
> The project has been officially re-targeted to **SIH26007 MineGuard AI** (Safe and Efficient Operation of Mine Vehicles in Fog and Low Visibility Conditions).
> Much of the domain-specific conveyor belt terminology (vibration, belt slip, joint rupture) in this document is **DEPRECATED** and pending a rewrite. 
> Core infrastructure concepts (FastAPI, React, MQTT, Auth) remain valid.

# ConveyorGuard — Implementation Phases for Antigravity

> **Project:** SIH-ConveyorGuard | SIH26008
> **Document Version:** 1.0.0
> **Role:** This is the master implementation specification for the Antigravity AI agent.
> Work through phases in order. Do not start a phase until the previous phase's
> acceptance criteria are met.

---

## Phase Overview

| Phase | Name                          | Dependencies |
|-------|-------------------------------|--------------|
| P0    | Repository Foundation         | None         |
| P1    | Database                      | P0           |
| P2    | Backend / API skeleton        | P1           |
| P3    | Device Communication (MQTT)   | P2           |
| P4    | Device Simulator              | P3           |
| P5    | Telemetry Ingestion           | P3, P4       |
| P6    | Alert / Decision Engine       | P5           |
| P7    | AI / Analytics Service        | P5           |
| P8    | Frontend Dashboard            | P2, P6       |
| P9    | Real-time WebSocket Updates   | P6, P8       |
| P10   | Real ESP8266 Integration      | P3, P5       |
| P11   | Testing                       | All above    |
| P12   | Demo / Deployment Hardening   | P11          |

---

## P0 — Repository Foundation

> **Document Version:** 1.1.0 (updated 2026-09-04)

### Goal
Create the complete software foundation: monorepo structure, all dependency manifests,
a running FastAPI server (health endpoint only), a running React app (shell only),
all SQLAlchemy ORM models + first migration, all Pydantic schemas, and the simulator
stub that can publish one MQTT message. Everything above is the foundation every
subsequent phase builds on top of.

**P0 scope is strictly foundation only.** No alert engine logic, no AI inference,
no real WebSocket implementation, no MQTT adapter beyond connection. Those are P1-P9.

**P0 does NOT touch firmware.** No `.ino` files, no `config.h`, no Arduino libraries.
Firmware is P10 and requires HARDWARE_SPEC.md to be complete first.

### Dependencies
- None — this is the first phase.
- Software prerequisites on the dev machine:
  - Python 3.11+
  - Node.js 20+
  - pip / venv
  - Redis installed and running (`redis-server`)
  - Mosquitto installed and running (`mosquitto -v`)
  - Git

### Files to Create

```
SIH-ConveyorGuard/
  .gitignore                       <- covers: *.db, .env, node_modules/, __pycache__/,
  |                                    .venv/, dist/, models/*.pkl, *.pyc
  README.md                        <- Project overview, setup, quick-start
  |
  packages/
    backend/
      requirements.txt             <- FastAPI==0.111.*, uvicorn[standard], sqlalchemy==2.0.*,
      |                               alembic, pydantic[email], pydantic-settings,
      |                               paho-mqtt, redis, python-jose[cryptography],
      |                               passlib[bcrypt], httpx, python-dotenv
      alembic.ini                  <- Points to packages/backend/migrations/
      app/
        __init__.py
        main.py                    <- FastAPI() creation; CORS; mount router;
        |                             startup event (DB init, Redis ping check)
        config.py                  <- Pydantic BaseSettings reading from .env
        db.py                      <- SQLAlchemy engine, SessionLocal, Base, get_db()
        models/
          __init__.py              <- imports all models for Alembic autodiscovery
          user.py                  <- User ORM model (DATABASE.md schema)
          device.py                <- Device ORM model
          telemetry.py             <- TelemetryReading ORM model
          alert.py                 <- Alert ORM model
          command.py               <- Command ORM model
          ai_prediction.py         <- AIPrediction ORM model
          anomaly_event.py         <- AnomalyEvent ORM model
          device_status.py         <- DeviceStatusHistory ORM model
        schemas/
          __init__.py
          auth.py                  <- LoginRequest, TokenResponse
          device.py                <- DeviceCreate, DeviceRead, DeviceList
          telemetry.py             <- TelemetryReading (matches CONTRACT Zone B §B.3)
          alert.py                 <- AlertRead, AlertList, AcknowledgeRequest
          command.py               <- CommandCreate, CommandRead
          analytics.py             <- HealthResponse, PredictionResponse, EvidenceBundle
          websocket.py             <- WSTelemetryEvent, WSAlertEvent, WSStateEvent
        api/
          __init__.py
          router.py                <- APIRouter with prefix=/api/v1; mounts all sub-routers
          v1/
            __init__.py
            system.py             <- GET /health  (no auth; returns system status JSON)
            auth.py               <- POST /auth/login stub (returns 501 Not Implemented)
            devices.py            <- All device endpoint stubs (return 501)
            telemetry.py          <- All telemetry endpoint stubs (return 501)
            alerts.py             <- All alert endpoint stubs (return 501)
            commands.py           <- All command endpoint stubs (return 501)
            analytics.py          <- All analytics endpoint stubs (return 501)
        websocket/
          __init__.py
          gateway.py             <- WS endpoint stub; accepts connection; immediately closes
      migrations/
        env.py                   <- Alembic env; imports all models; uses DATABASE_URL
        versions/
          0001_initial_schema.py <- Creates all 8 tables from DATABASE.md
      tests/
        __init__.py
        unit/
          __init__.py
          test_health.py         <- GET /health returns 200 {"status": "healthy"}
          test_models.py         <- All 8 ORM models: create, read, delete
          test_schemas.py        <- Pydantic schema validation for key payloads
    |
    device_adapter/
      requirements.txt           <- paho-mqtt, redis, sqlalchemy, pydantic, python-dotenv
      adapter.py                 <- Stub: connects to MQTT broker; logs connection; exits cleanly
      validator.py               <- Stub: validate_telemetry_message(json) -> bool
      requirements.txt
      tests/
        __init__.py
    |
    ai_service/
      requirements.txt           <- scikit-learn, pandas, numpy, scipy, joblib,
      |                             redis, sqlalchemy, python-dotenv
      main.py                    <- Stub: connects to Redis; prints "AI service ready"; loops
      config.py                  <- AI weights, thresholds, window sizes from env vars
      pipeline/
        __init__.py
        feature_extractor.py    <- STUB: returns empty dict; function signatures defined
        tier2_anomaly.py        <- STUB: returns 0.0; function signatures defined
        tier3_risk_scorer.py    <- STUB: returns {health_score: 100}; signatures defined
        evidence_builder.py     <- STUB: returns empty bundle; signatures defined
      models/
        .gitkeep
      tests/
        __init__.py
    |
    simulator/
      requirements.txt           <- paho-mqtt, numpy, python-dotenv
      main.py                    <- CLI (argparse): connects to broker; publishes ONE
      |                             hardcoded NORMAL telemetry message; exits cleanly
      |                             usage: python main.py --device ESP_SIM001 --scenario normal
      scenarios/
        __init__.py
        normal.py               <- STUB: returns one hardcoded valid telemetry dict
      tests/
        __init__.py
    |
    firmware/
      README.md                  <- "Firmware development begins in P10. Requires
      |                             HARDWARE_SPEC.md to be complete and approved."
      .gitkeep                   <- No .ino files created yet
    |
    frontend/
      package.json               <- React 18, Vite 5, TailwindCSS 3, React Router 6,
      |                             Recharts 2, Zustand, Axios, Lucide React,
      |                             date-fns, react-hot-toast; also vitest, @testing-library/react
      vite.config.ts             <- Vite config; proxy /api -> localhost:8000
      tailwind.config.js         <- Tailwind content paths
      tsconfig.json
      index.html
      src/
        main.tsx                 <- ReactDOM render; Router
        App.tsx                  <- Route definitions: /login, /, /devices, /devices/:id, /alerts
        api/
          axios_client.ts        <- Axios instance; JWT interceptor; base URL from env
        store/
          auth_store.ts          <- Zustand: token, user, setToken, clearToken
        pages/
          LoginPage.tsx          <- Login form (no API call yet; UI only)
          DashboardPage.tsx      <- "Dashboard — coming in P8" placeholder
          DeviceDetailPage.tsx   <- "Device Detail — coming in P8" placeholder
          AlertsPage.tsx         <- "Alerts — coming in P8" placeholder
          NotFoundPage.tsx       <- 404 page
        components/
          layout/
            Navbar.tsx           <- Navigation bar with links
            StatusBar.tsx        <- Bottom bar: "Backend: connecting..."
        __tests__/
          App.test.tsx           <- Renders without crash; /login route exists
  |
  scripts/
    dev.env                      <- Complete env variable template (all vars documented)
    start_all.sh                 <- Ordered startup: redis, mosquitto, backend, simulator
    stop_all.sh                  <- Kill all named processes
    seed_db.py                   <- Creates admin user + 1 demo device ESP_DEMO01
  |
  e2e/
    playwright.config.ts         <- Config only; no test files yet
  |
  docs/                          <- All architecture documents (already complete)
```

### Interfaces Established in P0

After P0 these interfaces are STABLE and must not change without CTO approval:
1. **All 8 ORM model schemas** — downstream phases write to these tables
2. **All Pydantic schemas** — downstream phases implement these contracts
3. **All API endpoint stubs** — downstream phases implement these signatures
4. **GET /health response shape** — integration tests depend on this from P2
5. **Simulator CLI interface** — downstream phases extend scenarios
6. **All env variable names** — defined in dev.env; never renamed silently

### Required Behaviour After P0

| Behaviour                                         | Command to Verify                          |
|---------------------------------------------------|--------------------------------------------|
| FastAPI starts without errors                     | `uvicorn app.main:app --reload`            |
| GET /health returns 200 + valid JSON              | `curl http://localhost:8000/health`        |
| All stubs return 501 Not Implemented              | Manual curl for any /api/v1/* endpoint     |
| All 8 tables created by migration                 | `alembic upgrade head`                     |
| seed_db creates admin user + demo device          | `python scripts/seed_db.py`                |
| Simulator publishes 1 telemetry message           | `python packages/simulator/main.py --device ESP_SIM001` |
| React dev server starts                           | `npm run dev` (packages/frontend)          |
| /login route renders without crash                | Browser: http://localhost:5173/login       |
| All unit tests pass                               | `pytest packages/backend/tests/unit/`      |

### Tests in P0

```
packages/backend/tests/unit/
  test_health.py
    - test_health_endpoint_returns_200
    - test_health_response_has_status_field
  test_models.py
    - test_user_model_create_and_read
    - test_device_model_create_and_read
    - test_telemetry_model_insert
    - test_alert_model_insert
    - test_command_model_insert
    - test_ai_prediction_model_insert
    - test_anomaly_event_model_insert
    - test_device_status_history_model_insert
  test_schemas.py
    - test_telemetry_schema_validates_correct_payload
    - test_telemetry_schema_rejects_missing_device_id
    - test_alert_schema_validates
    - test_evidence_bundle_schema_validates

packages/frontend/src/__tests__/
  App.test.tsx
    - renders without crashing
    - /login route renders LoginPage component
    - / route redirects to /login when unauthenticated (auth guard stub)
```

### Acceptance Criteria for P0

| # | Criterion                                                                  | Pass |
|---|----------------------------------------------------------------------------|------|
| 1 | Full directory structure matches spec above — verified by `find` command   | [ ]  |
| 2 | `pip install -r requirements.txt` succeeds for backend, adapter, AI, sim  | [ ]  |
| 3 | `npm install` succeeds for frontend                                        | [ ]  |
| 4 | `alembic upgrade head` exits 0; all 8 tables exist in SQLite               | [ ]  |
| 5 | `python scripts/seed_db.py` exits 0; admin user + ESP_DEMO01 in DB         | [ ]  |
| 6 | `uvicorn app.main:app` starts; `GET /health` returns `{"status":"healthy"}`| [ ]  |
| 7 | All `/api/v1/*` stub endpoints return HTTP 501 (not 404, not 500)          | [ ]  |
| 8 | Simulator publishes 1 valid MQTT message; adapter stub logs it             | [ ]  |
| 9 | `npm run dev` starts React on :5173; /login renders; no console errors     | [ ]  |
|10 | `pytest packages/backend/tests/unit/` — all 15 tests pass, 0 failures     | [ ]  |
|11 | `npm test` — App.test.tsx passes                                           | [ ]  |
|12 | `.gitignore` covers: *.db, .env, node_modules/, __pycache__/, models/*.pkl | [ ]  |
|13 | No firmware files exist in packages/firmware/ except README.md + .gitkeep  | [ ]  |
|14 | No hardcoded credentials anywhere in source (only in .env template)        | [ ]  |

**P0 is complete when all 14 criteria are checked.**
    frontend/
      package.json       (React, Vite, TailwindCSS, Recharts, Zustand,
                          Axios, React Router 6, Lucide React, date-fns,
                          react-hot-toast)
      vite.config.ts
      tailwind.config.js
      tsconfig.json
      index.html
      src/main.tsx
      src/App.tsx        (router setup)
  scripts/
    dev.env              (env variable template)
    start_all.sh         (stub)
    seed_db.py           (stub)
  e2e/
    playwright.config.ts
  .gitignore
  README.md
```

### Interfaces Established
- Directory structure as specified in INTEGRATION.md §9
- `.gitignore` covers: `*.db`, `node_modules/`, `__pycache__/`, `.env`, `models/*.pkl`, `dist/`

### Required Behaviour
- `cd packages/frontend && npm install && npm run dev` starts without error
- `cd packages/backend && pip install -r requirements.txt` succeeds
- `python packages/backend/app/main.py` (or uvicorn) starts and shows FastAPI startup logs

### Tests
- Verify directory structure matches spec (shell `find` check)
- `npm run build` exits 0

### Acceptance Criteria
- [ ] All directories and stub files created
- [ ] `npm install` succeeds for frontend
- [ ] `pip install -r requirements.txt` succeeds for backend
- [ ] FastAPI app starts and returns 200 on `GET /health`
- [ ] `.gitignore` is in place

---

## P1 — Database

### Goal
Implement the complete SQLite schema, SQLAlchemy ORM models, and Alembic
migration so the database is ready before any business logic is written.

### Dependencies
- P0 complete

### Files / Modules
```
packages/backend/
  app/
    db.py                  (SQLAlchemy engine, session factory, Base)
    models/
      __init__.py
      user.py              (User ORM model)
      device.py            (Device ORM model)
      telemetry.py         (TelemetryReading ORM model)
      alert.py             (Alert ORM model)
      command.py           (Command ORM model)
      ai_prediction.py     (AIPrediction ORM model)
      anomaly_event.py     (AnomalyEvent ORM model)
      device_status.py     (DeviceStatusHistory ORM model)
  migrations/
    env.py
    versions/
      0001_initial_schema.py
scripts/
  seed_db.py              (create admin user, register 1 demo device)
```

### Required Behaviour
- `alembic upgrade head` creates all 8 tables in `conveyor_guard.db`
- `python scripts/seed_db.py` inserts: 1 admin user, 1 demo device `ESP_DEMO01`
- ORM models expose typed attributes matching DATABASE.md schema exactly

### Tests
```
packages/backend/tests/unit/test_models.py
  - test_device_model_creates_and_retrieves
  - test_telemetry_model_inserts
  - test_alert_model_status_transitions
  - test_user_password_hash_not_stored_plaintext
```

### Acceptance Criteria
- [ ] `alembic upgrade head` exits 0, all tables exist
- [ ] `seed_db.py` exits 0
- [ ] All 8 ORM model unit tests pass
- [ ] SQLite WAL mode enabled on startup

---

## P2 — Backend / API Skeleton

### Goal
Implement all REST API endpoints (as stubs returning realistic fixture data
where business logic doesn't exist yet), JWT authentication, and OpenAPI docs.

### Dependencies
- P1 complete

### Files / Modules
```
packages/backend/app/
  auth/
    __init__.py
    jwt_handler.py         (issue, verify, decode JWT)
    password.py            (bcrypt hash and verify)
    dependencies.py        (FastAPI Depends: get_current_user)
  api/
    __init__.py
    router.py              (APIRouter mounting all sub-routers)
    v1/
      auth.py              (POST /auth/login, /auth/logout)
      devices.py           (GET, POST, PATCH, DELETE /devices/*)
      telemetry.py         (GET /devices/:id/telemetry, /latest)
      alerts.py            (GET, POST /alerts/*, acknowledge, resolve)
      commands.py          (POST /commands/emergency_stop, /resume)
      analytics.py         (GET /analytics/health, /predictions)
      system.py            (GET /health)
  schemas/
    auth.py
    device.py
    telemetry.py
    alert.py
    command.py
    analytics.py
  services/
    device_service.py
    telemetry_service.py
    alert_service.py
    command_service.py
    analytics_service.py
```

### Required Behaviour
- All endpoints return HTTP 200/201 with schema-valid JSON (using DB data or fixtures)
- `GET /health` returns `{"status": "healthy"}`
- `POST /auth/login` with `admin / changeme` returns JWT
- All protected endpoints return 401 without token
- `GET /docs` shows full OpenAPI spec

### Tests
```
packages/backend/tests/unit/test_auth.py     (see TESTING.md §3.4)
packages/backend/tests/integration/test_device_api.py (§4)
```

### Acceptance Criteria
- [ ] All 20+ endpoints return expected HTTP status codes
- [ ] JWT login/protected endpoint flow works
- [ ] OpenAPI docs show all endpoints with correct schemas
- [ ] All auth unit + API integration tests pass

---

## P3 — Device Communication (MQTT)

### Goal
Implement the device adapter service that subscribes to MQTT topics, validates
messages, and bridges to the backend. Implement the Mosquitto configuration.

### Dependencies
- P2 complete

### Files / Modules
```
packages/device_adapter/
  adapter.py             (MQTT subscriber, main loop)
  validator.py           (JSON schema validation vs CONTRACT)
  message_handler.py     (dispatch: telemetry, status, heartbeat)
  backend_client.py      (HTTP client to backend API or direct service call)
  requirements.txt
  tests/
    test_adapter.py

scripts/
  mosquitto.conf         (Mosquitto config: allow anonymous for prototype)
```

### Required Behaviour
- adapter.py connects to Mosquitto and subscribes to `conveyor/+/telemetry`,
  `conveyor/+/status`, `conveyor/+/heartbeat`
- On valid message: write to DB (via backend service or direct SQLAlchemy)
- On invalid message: log error, do NOT crash
- On MQTT disconnect: reconnect with exponential backoff (max 30s)
- On unknown device_id: log warning (auto-registration policy: UNKNOWN — default to reject)

### Tests
```
packages/device_adapter/tests/test_adapter.py (TESTING.md §5)
```

### Acceptance Criteria
- [ ] Adapter starts and connects to Mosquitto without error
- [ ] Publishing a valid test message to `conveyor/ESP_DEMO01/telemetry`
      results in a DB row in `telemetry_readings`
- [ ] Invalid JSON message is logged but does not crash adapter
- [ ] Adapter recovers from MQTT broker restart within 30 seconds
- [ ] All adapter integration tests pass

---

## P4 — Device Simulator

### Goal
Implement the Python simulator that mimics ESP8266 behaviour, enabling
all software testing without hardware.

### Dependencies
- P3 complete (broker must be running)

### Files / Modules
```
packages/simulator/
  main.py                (CLI entrypoint with argparse)
  device.py              (SimulatedDevice class)
  scenarios/
    __init__.py
    normal.py
    anomaly.py
    joint_degradation.py
    belt_slip.py
  config.py
  requirements.txt       (paho-mqtt, numpy)
  tests/
    test_simulator.py
```

### Required Behaviour
- `python main.py --devices 1 --scenario normal` publishes to MQTT every 1 second
- Payloads match HARDWARE_SOFTWARE_CONTRACT.md §4 schema exactly
- Scenarios produce measurably different readings:
  - normal: vib_rms in [0.1, 0.5] g
  - anomaly: vib_rms > 2.5 g for 30+ readings after anomaly_after seconds
  - belt_slip: belt_speed < 0.5 m/s for 60 readings
  - joint_degradation: progressive vib_rms increase at joint_interval

### Tests
```
packages/simulator/tests/test_simulator.py (TESTING.md §6)
```

### Acceptance Criteria
- [ ] `python main.py --devices 2 --scenario normal` runs without error
- [ ] Messages appear in backend DB (visible via `GET /devices/ESP_SIM001/telemetry`)
- [ ] Anomaly scenario produces alerts (visible in `GET /alerts`)
- [ ] All simulator unit tests pass
- [ ] Schema validation confirms all payloads are CONTRACT-compliant

---

## P5 — Telemetry Ingestion

### Goal
Complete the full telemetry pipeline from simulator/device -> broker -> adapter ->
DB -> Redis cache -> API response. Verify end-to-end data integrity.

### Dependencies
- P3 + P4 complete

### Files / Modules
```
packages/device_adapter/
  redis_publisher.py     (publish telemetry events to Redis)
  device_state_tracker.py (track last_seen, detect offline)

packages/backend/app/
  services/telemetry_service.py  (complete implementation)
  background/
    offline_detector.py  (background task: mark device OFFLINE after 90s)
    data_pruner.py       (background task: prune telemetry > 7 days)
```

### Required Behaviour
- Telemetry flows from simulator -> MQTT -> adapter -> SQLite + Redis within 2 seconds
- `GET /devices/ESP_SIM001/telemetry/latest` returns most recent reading (from Redis)
- `GET /devices/ESP_SIM001/telemetry?from_ms=X&to_ms=Y` returns paginated DB results
- Device goes OFFLINE in DB + Redis if no heartbeat for 90 seconds
- Telemetry > 7 days is pruned automatically

### Tests
```
packages/backend/tests/integration/test_telemetry_api.py (TESTING.md §4)
```

### Acceptance Criteria
- [ ] Simulator -> dashboard telemetry latency < 2 seconds (manual measurement)
- [ ] Latest endpoint serves from Redis (confirm via Redis CLI `HGET`)
- [ ] Device marked OFFLINE 90-100 seconds after simulator stopped
- [ ] All telemetry integration tests pass
- [ ] Data pruner runs without error on DB with seeded old data

---

## P6 — Alert / Decision Engine

### Goal
Implement the complete threshold-based alert engine with state machine, deduplication,
emergency stop command issuance, and alert management API.

### Dependencies
- P5 complete

### Files / Modules
```
packages/backend/app/
  alert_engine/
    __init__.py
    engine.py            (AlertEngine class: evaluate thresholds, state machine)
    rules.py             (Threshold rule definitions per alert type)
    state_machine.py     (NORMAL -> WARNING -> CRITICAL -> SHUTDOWN transitions)
    deduplicator.py      (Suppress repeated identical alerts)
    command_issuer.py    (Publish EMERGENCY_STOP to MQTT when SHUTDOWN triggered)
  services/
    alert_service.py     (CRUD + acknowledge + resolve)
```

### Required Behaviour
- When simulator sends vibration_rms > 2.5 g for one reading: VIBRATION_CRITICAL alert created
- Second identical alert is NOT created (deduplication)
- SHUTDOWN state triggers EMERGENCY_STOP command published to MQTT topic
- Operator can acknowledge and resolve alerts via API
- Alert state machine transitions follow INTEGRATION.md §5 exactly

### Tests
```
packages/backend/tests/unit/test_alert_state_machine.py  (TESTING.md §3.1)
packages/backend/tests/integration/test_alert_api.py     (TESTING.md §4)
```

### Acceptance Criteria
- [ ] Anomaly scenario produces VIBRATION_CRITICAL alert within 5 seconds
- [ ] SHUTDOWN state publishes EMERGENCY_STOP MQTT message (verify via MQTT log)
- [ ] Deduplication: only 1 active alert of same type per device at a time
- [ ] Acknowledge and Resolve API calls work correctly
- [ ] All alert unit + integration tests pass

---

## P7 — AI / Analytics Service

### Goal
Implement the AI service with Isolation Forest anomaly detection, health score,
and joint degradation index.

### Dependencies
- P5 complete (telemetry data must be flowing)

### Files / Modules
```
packages/ai_service/
  main.py              (scheduler loop)
  feature_extractor.py
  anomaly_detector.py  (IsolationForest wrapper)
  health_scorer.py
  joint_analyzer.py
  model_store.py       (joblib save/load)
  data_client.py       (Redis + SQLite reads)
  result_writer.py     (write to ai_predictions, anomaly_events; update Redis)
  trainer.py           (baseline training on normal data)
  requirements.txt     (scikit-learn, pandas, numpy, joblib, redis, sqlalchemy)
  models/              (.gitkeep; pkl files excluded by .gitignore)
  tests/
    test_feature_extractor.py
    test_health_scorer.py
    test_anomaly_detector.py
```

### Required Behaviour
- Service starts and trains baseline model on 10 minutes of normal simulator data
- Every 60 seconds: compute anomaly_score, health_score per device
- Anomaly score > 0.6: create AI_ANOMALY alert via alert engine
- Joint risk index > 0.7: create JOINT_RISK_HIGH alert
- `GET /devices/:id/analytics/health` returns populated JSON
- Model serialised to disk; survives service restart

### Tests
```
packages/ai_service/tests/ (TESTING.md §3.5)
```

### Acceptance Criteria
- [ ] Service starts and logs "Model trained on baseline data"
- [ ] `GET /analytics/health` returns health_score in [0, 100]
- [ ] Running anomaly scenario causes anomaly_score to rise within 120 seconds
- [ ] AI_ANOMALY alert appears in alert feed
- [ ] All AI unit tests pass

---

## P8 — Frontend Dashboard

### Goal
Implement the complete React dashboard with all pages, components, and API
integration (static data, no WebSocket yet).

### Dependencies
- P2 complete (API must work)
- P6 complete (alerts must exist)

### Files / Modules
```
packages/frontend/src/
  api/
    axios_client.ts       (Axios instance with JWT interceptor)
    devices_api.ts
    telemetry_api.ts
    alerts_api.ts
    commands_api.ts
    analytics_api.ts
    auth_api.ts
  store/
    auth_store.ts         (Zustand: JWT token, user)
    device_store.ts       (Zustand: device list, selected device)
    alert_store.ts        (Zustand: active alerts)
  pages/
    LoginPage.tsx
    DashboardPage.tsx
    DeviceListPage.tsx
    DeviceDetailPage.tsx
    AlertsPage.tsx
    HistoryPage.tsx
    SettingsPage.tsx
    NotFoundPage.tsx
  components/
    layout/
      Navbar.tsx
      Sidebar.tsx
      StatusBar.tsx
    device/
      DeviceSummaryCard.tsx
      DeviceStateBadge.tsx
      HealthScoreGauge.tsx
      SensorValueCard.tsx
    charts/
      SensorLineChart.tsx     (Recharts wrapper with threshold lines)
      HealthScoreChart.tsx
    alerts/
      AlertsTable.tsx
      ActiveAlertsPanel.tsx
      AlertSeverityBadge.tsx
    ai/
      AIInsightsPanel.tsx
      AnomalyScoreGauge.tsx
      JointRiskIndicator.tsx
    commands/
      EmergencyStopButton.tsx (with confirmation modal)
    common/
      ConfirmModal.tsx
      LoadingSpinner.tsx
      ErrorBoundary.tsx
```

### Required Behaviour
- Login page authenticates and stores JWT in Zustand + localStorage
- Dashboard shows simulated device card with health score and state badge
- Device detail shows all 4 sensor panels and charts (polled every 5s via REST as placeholder)
- Emergency Stop button shows modal and calls command API
- Alerts page shows all alerts with acknowledge/resolve actions
- All API errors show user-friendly toast messages

### Tests
```
packages/frontend/src/__tests__/ (TESTING.md §7)
```

### Acceptance Criteria
- [ ] Login flow works end-to-end
- [ ] Dashboard shows device card populated from API
- [ ] Device detail page shows all sensor values and charts
- [ ] Emergency stop modal flow works
- [ ] Alerts can be acknowledged and resolved via UI
- [ ] All frontend unit tests pass
- [ ] No console errors in browser during normal operation

---

## P9 — Real-time WebSocket Updates

### Goal
Replace the polling-based chart updates with WebSocket push, so the dashboard
updates within 1 second of new telemetry arriving.

### Dependencies
- P6 complete (alerts published to Redis)
- P8 complete (frontend charts exist)

### Files / Modules
```
packages/backend/app/
  websocket/
    __init__.py
    gateway.py           (FastAPI WebSocket endpoint, Redis subscriber)
    connection_manager.py (manage connected clients)

packages/device_adapter/
  redis_publisher.py     (already created in P5 — verify it publishes)

packages/frontend/src/
  ws/
    websocket_client.ts  (connect, reconnect, event dispatch)
    useWebSocket.ts      (React hook)
  hooks/
    useRealtimeTelemetry.ts  (subscribe to TELEMETRY events)
    useRealtimeAlerts.ts     (subscribe to ALERT events)
    useDeviceState.ts        (subscribe to DEVICE_STATE events)
```

### Required Behaviour
- WebSocket connects on dashboard load (after login)
- Sensor charts update within 1 second of simulator publishing new reading
- Alert toast appears within 1 second of alert creation
- Device state badge updates immediately on state change
- WebSocket reconnects automatically after server restart (< 5 seconds)
- JWT validated on WS connection; invalid token = close with 4001

### Tests
```
e2e/realtime.spec.ts (TESTING.md §8)
```

### Acceptance Criteria
- [ ] Chart updates without page refresh
- [ ] Latency from simulator publish to chart update < 2 seconds
- [ ] Alert toast appears < 2 seconds after anomaly scenario starts
- [ ] WS reconnects after 5-second broker restart
- [ ] E2E realtime test passes

---

### P10 — Real ESP8266 Integration

### Goal
Connect the real ESP8266 hardware to the software system. Write firmware that
produces telemetry on the exact MQTT topic/JSON schema defined in
HARDWARE_SOFTWARE_CONTRACT.md Zone B. The software stack above the Device Adapter
must require ZERO modifications.

### Pre-condition Gate ⚠️
**P10 CANNOT START until ALL of the following are complete:**
- [ ] `docs/HARDWARE_SPEC.md` status = COMPLETE and approved by CTO
- [ ] All TODO items in HARDWARE_SPEC.md §H.1 through §H.7 are filled
- [ ] Baseline measurements (§H.8) are available for threshold calibration
- [ ] Physical hardware is assembled, powered, and bench-tested

Attempting firmware without confirmed hardware specifications produces assumed code
that cannot be merged. Hardware team confirmation is a hard prerequisite.

### Dependencies
- P3 complete (MQTT topics and contract stable)
- P5 complete (telemetry pipeline tested with simulator)
- HARDWARE_SPEC.md = COMPLETE and approved

### Files / Modules
```
packages/firmware/
  src/
    main.ino             <- Main loop: sensor read, threshold check, MQTT publish
    config.h             <- WiFi creds, MQTT host, device_id, thresholds (all from HARDWARE_SPEC.md)
    sensors/
      vibration.h        <- Driver for confirmed vibration sensor (model from HARDWARE_SPEC.md H.2)
      temperature.h      <- Driver for confirmed temperature sensor
      belt_speed.h       <- Driver for confirmed speed measurement method
      motor_current.h    <- Driver for confirmed current sensor
    mqtt/
      mqtt_client.h      <- PubSubClient wrapper; reconnect with exponential backoff
    emergency_stop/
      relay.h            <- Relay control (pin, logic from HARDWARE_SPEC.md H.6)
  platformio.ini         <- Board, libraries, upload port (filled from HARDWARE_SPEC.md H.1)
  README.md              <- Wiring diagram reference; links to HARDWARE_SPEC.md
```

**Required Arduino Libraries:**
> All library selections are deferred to P10 and will be recorded in HARDWARE_SPEC.md.
> Libraries will be selected based on confirmed sensor models and interfaces.
> platformio.ini `lib_deps` will be filled during P10, not before.

**config.h** (template only — values from HARDWARE_SPEC.md):
```cpp
// All values MUST come from HARDWARE_SPEC.md — no hardcoding
#define WIFI_SSID        "YOUR_SSID"        // from HARDWARE_SPEC.md H.7
#define WIFI_PASSWORD    "YOUR_PASSWORD"    // from HARDWARE_SPEC.md H.7
#define MQTT_HOST        "192.168.x.x"      // from HARDWARE_SPEC.md H.7
#define MQTT_PORT        1883
// Thresholds from HARDWARE_SPEC.md H.8 baseline calibration:
#define VIB_WARN_RMS     1.5f               // REPLACE with H.8 value
#define VIB_CRIT_RMS     2.5f               // REPLACE with H.8 value
#define TEMP_WARN_C      65.0f              // REPLACE with H.8 value
#define TEMP_CRIT_C      75.0f              // REPLACE with H.8 value
#define SPEED_MIN_MS     0.5f               // REPLACE with H.8 value
#define CURRENT_CRIT_A   28.0f              // REPLACE with H.8 value
```

### Required Behaviour
- Firmware produces telemetry on `conveyor/{device_id}/telemetry` matching Zone B schema exactly
- Simulator and firmware are indistinguishable to the Device Adapter
- Local relay triggers within < 100 ms of threshold breach
- Device responds to `cmd/emergency_stop` and `cmd/config_update`
- Heartbeat published every 30 seconds
- Device reconnects to Wi-Fi and MQTT automatically after drop

### Tests
Manual test checklist from TESTING.md §9 — 100% completion required before P11

### Acceptance Criteria
- [ ] `docs/HARDWARE_SPEC.md` is COMPLETE before any firmware file is created
- [ ] Firmware compiles without errors in platformio / Arduino IDE
- [ ] Device appears ONLINE in dashboard within 15 seconds of power-on
- [ ] All 4 sensing capabilities report non-zero realistic values
- [ ] Shaking / heating the sensors produces threshold alerts in the dashboard
- [ ] Emergency Stop from dashboard UI triggers relay (audible / LED confirmation)
- [ ] Resume command from dashboard closes relay
- [ ] Device recovers from Wi-Fi disconnect and resumes telemetry within 30 seconds
- [ ] Manual hardware test checklist (TESTING.md §9) 100% complete
- [ ] Simulator scenario and real hardware produce equivalent alerts for equivalent inputs

---

## P11 — Testing

### Goal
Execute the full test suite, fix all failures, and reach target coverage.

### Dependencies
- All P0–P10 complete

### Required Behaviour
- Backend unit tests: 100% pass, > 80% line coverage
- Backend integration tests: 100% pass
- Frontend unit tests: 100% pass
- E2E tests: 100% pass (with simulator)
- Load test: p95 REST < 200ms, WS event delivery < 1s under 10 concurrent devices

### Acceptance Criteria
- [ ] `pytest packages/backend/tests/ --cov` exits 0, coverage report generated
- [ ] `npm run test` exits 0
- [ ] `npx playwright test` exits 0
- [ ] Load test shows no errors at 10 devices / 5 users

---

## P12 — Demo / Deployment Hardening

### Goal
Make the system demo-ready: reliable startup, clear README, seeded data,
and a polished demo script.

### Dependencies
- P11 complete

### Files / Modules
```
scripts/
  start_all.sh          (finalised: starts all services in order with health checks)
  stop_all.sh
  demo_script.sh        (automate: start services, run simulator, inject anomaly)
  seed_db.py            (finalised: realistic demo data)
README.md               (complete setup and demo instructions)
docs/DEMO_GUIDE.md      (step-by-step judge walkthrough)
```

### Required Behaviour
- `bash scripts/start_all.sh` starts all services and opens dashboard URL in browser
- Demo script injects anomaly after 60s and guides judge through the alert flow
- README covers: prerequisites, installation, run, demo
- All UNKNOWN items resolved or explicitly documented as out-of-scope

### Acceptance Criteria
- [ ] `bash scripts/start_all.sh` works on a fresh machine (with prerequisites installed)
- [ ] Demo completed end-to-end in < 10 minutes by a non-developer
- [ ] All documentation consistent with implemented behaviour
- [ ] No hardcoded credentials in source code
- [ ] README complete and accurate
