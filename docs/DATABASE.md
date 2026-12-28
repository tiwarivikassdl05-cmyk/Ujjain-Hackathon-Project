# MineGuard AI / SIH-ConveyorGuard — Database Schema

> **Project:** MineGuard AI (SIH26007 — Safe and Efficient Operation of Mine Vehicles in Fog and Low Visibility Conditions)
> **Repository:** SIH-ConveyorGuard
> **Document Version:** 2.0.0
> **Engine:** SQLite (prototype) — SQLAlchemy ORM + Alembic migrations
> **Active Database File:** `conveyorguard.db` (project root)
> **Upgrade Path:** Change `DATABASE_URL` env var to a PostgreSQL connection string (e.g., in production)

---

## 1. Entity Relationship Overview

```
users
  |
  +-- (issued by) --> alerts.acknowledged_by
  |
  +-- (issued by) --> commands.issued_by [LEGACY]

devices
  |
  +-- 1:N --> cv_telemetry_readings          [ACTIVE - SIH26007]
  +-- 1:N --> alerts                         [ACTIVE - SIH26007 & LEGACY]
  +-- 1:N --> telemetry_readings             [LEGACY / RETAINED - SIH26008]
  +-- 1:N --> device_status_history          [LEGACY / RETAINED]
  +-- 1:N --> commands                       [LEGACY / RETAINED]
  +-- 1:N --> ai_predictions                 [LEGACY / RETAINED]
  +-- 1:N --> anomaly_events                 [LEGACY / RETAINED]
```

### Table Classification

| Table Name | Status | Role in SIH26007 |
|:---|:---|:---|
| `cv_telemetry_readings` | **ACTIVE** | Stores incoming computer-vision telemetry frames, visibility metrics, risk states, detected objects, and reason codes |
| `devices` | **ACTIVE** | Vehicle / sensor unit registry, online status, metadata, and embedded configuration |
| `alerts` | **ACTIVE** | Safety alerts generated from CV risk states (`CAUTION` $\rightarrow$ `WARNING`, `DANGER` $\rightarrow$ `CRITICAL`) and legacy rules |
| `users` | **ACTIVE** | User authentication, RBAC (`admin`, `operator`, `viewer`), JWT identity |
| `telemetry_readings` | *LEGACY / RETAINED* | Raw vibration/temperature/speed/current readings from SIH26008 conveyor sensors |
| `device_status_history` | *LEGACY / RETAINED* | State transition audit log from conveyor device lifecycle |
| `commands` | *LEGACY / RETAINED* | Actuator commands (`EMERGENCY_STOP`, `RESUME`) |
| `ai_predictions` | *LEGACY / RETAINED* | Machine learning health and anomaly scores for conveyor hardware |
| `anomaly_events` | *LEGACY / RETAINED* | Statistical anomaly events from conveyor vibration/temperature |

---

## 2. Table: `cv_telemetry_readings` [ACTIVE - SIH26007]

Stores edge computer-vision perception results received via HTTP (`POST /api/v1/devices/{device_id}/telemetry/cv-telemetry`) or MQTT (`mineguard/{device_id}/cv-telemetry`).

```sql
CREATE TABLE cv_telemetry_readings (
    id                INTEGER PRIMARY KEY AUTOINCREMENT,
    device_id         TEXT NOT NULL REFERENCES devices(device_id),
    timestamp_ms      INTEGER NOT NULL,      -- Edge device capture clock (Unix ms)
    ingested_at       REAL NOT NULL,         -- Backend server receipt clock (Unix epoch seconds)
    sequence_no       INTEGER NOT NULL,      -- Monotonically increasing frame sequence counter
    schema_version    TEXT NOT NULL,         -- Payload version, e.g. "2.0"
    pipeline_status   TEXT NOT NULL,         -- HEALTHY, DEGRADED, OFFLINE
    visibility_score  REAL,                  -- 0.0 to 1.0 (contrast + Canny edge density)
    visibility_state  TEXT,                  -- CLEAR, REDUCED, LOW
    risk_state        TEXT NOT NULL,         -- SAFE, CAUTION, DANGER
    reason_codes      JSON,                  -- Array of string triggers, e.g. ["LOW_VISIBILITY", "PROXIMITY_CLOSE_VEHICLE"]
    objects_json      JSON,                  -- Array of detected object bounding boxes and classifications
    error_detail      TEXT                   -- Error message when pipeline_status != HEALTHY
);

CREATE INDEX idx_cv_telemetry_device_ts ON cv_telemetry_readings(device_id, timestamp_ms);
CREATE INDEX idx_cv_telemetry_device_seq ON cv_telemetry_readings(device_id, sequence_no);
CREATE UNIQUE INDEX uix_cv_telemetry_device_seq ON cv_telemetry_readings(device_id, sequence_no);
```

### Constraints & Ingestion Guarantees
- **Sequence Uniqueness:** The unique index `uix_cv_telemetry_device_seq` enforces `(device_id, sequence_no)` uniqueness. Ingestion rejects duplicate sequence numbers (`HTTP 409 Conflict`).
- **Monotonic Progression:** Ingestion verifies that `sequence_no` is strictly greater than the device's latest stored sequence (`HTTP 400 Bad Request` if sequence is non-monotonic).
- **JSON Fields:**
  - `reason_codes`: JSON array of strings: `["LOW_VISIBILITY"]`, `["PROXIMITY_CLOSE_PERSON"]`, `["PROXIMITY_CLOSE_VEHICLE"]`, etc.
  - `objects_json`: JSON array of detected object records:
    ```json
    [
      {
        "class": "vehicle",
        "confidence": 0.88,
        "bbox": [120, 200, 310, 480],
        "proximity": "MEDIUM"
      }
    ]
    ```

---

## 3. Table: `devices` [ACTIVE]

Registry of vehicles and sensor units.

```sql
CREATE TABLE devices (
    id                          INTEGER PRIMARY KEY AUTOINCREMENT,
    device_id                   TEXT NOT NULL UNIQUE,  -- e.g. MINE_HAUL_01
    name                        TEXT NOT NULL,
    location                    TEXT,
    state                       TEXT NOT NULL DEFAULT 'OFFLINE',  -- ONLINE, OFFLINE, DEGRADED
    firmware_version            TEXT,
    last_seen_at                REAL,                  -- Unix epoch seconds
    online                      INTEGER NOT NULL DEFAULT 0,  -- bool (0/1)
    health_score                REAL,                  -- 0-100 computed metric
    registered_at               REAL NOT NULL,
    -- Embedded legacy conveyor thresholds (retained in DB schema)
    cfg_telemetry_interval_ms   INTEGER NOT NULL DEFAULT 1000,
    cfg_vibration_warn_rms      REAL NOT NULL DEFAULT 1.5,
    cfg_vibration_crit_rms      REAL NOT NULL DEFAULT 2.5,
    cfg_temperature_warn_c      REAL NOT NULL DEFAULT 65.0,
    cfg_temperature_crit_c      REAL NOT NULL DEFAULT 75.0,
    cfg_speed_min_ms            REAL NOT NULL DEFAULT 0.5,
    cfg_speed_max_ms            REAL NOT NULL DEFAULT 5.0,
    cfg_current_warn_a          REAL NOT NULL DEFAULT 22.0,
    cfg_current_crit_a          REAL NOT NULL DEFAULT 28.0
);

CREATE UNIQUE INDEX idx_devices_device_id ON devices(device_id);
CREATE INDEX idx_devices_state ON devices(state);
```

---

## 4. Table: `alerts` [ACTIVE]

Alerts generated either automatically by the CV Risk Engine or by legacy conveyor threshold rules.

```sql
CREATE TABLE alerts (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    alert_id            TEXT NOT NULL UNIQUE,    -- e.g. ALT_uuid4
    device_id           TEXT NOT NULL REFERENCES devices(device_id),
    severity            TEXT NOT NULL,           -- WARNING / CRITICAL / SHUTDOWN
    type                TEXT NOT NULL,           -- COLLISION_RISK, VIBRATION_WARNING, etc.
    message             TEXT NOT NULL,
    sensor_snapshot     TEXT,                    -- JSON string snapshot at alert time
    status              TEXT NOT NULL DEFAULT 'ACTIVE',  -- ACTIVE / ACKNOWLEDGED / RESOLVED
    created_at          REAL NOT NULL,           -- Unix epoch seconds
    acknowledged_at     REAL,
    acknowledged_by     INTEGER REFERENCES users(id),
    acknowledged_note   TEXT,
    resolved_at         REAL
);

CREATE INDEX idx_alerts_device_status ON alerts(device_id, status);
CREATE INDEX idx_alerts_severity ON alerts(severity, status);
CREATE INDEX idx_alerts_created ON alerts(created_at DESC);
CREATE UNIQUE INDEX idx_alerts_alert_id ON alerts(alert_id);
```

### Active SIH26007 CV Risk Alerts

| Type | Trigger Condition | Generated Severity | Dedup / Lifecycle Behavior |
|:---|:---|:---|:---|
| `COLLISION_RISK` | Incoming `risk_state == 'CAUTION'` | `WARNING` | Reuses existing active `COLLISION_RISK` alert (updates message and `sensor_snapshot`). Creates new alert only if none is active. |
| `COLLISION_RISK` | Incoming `risk_state == 'DANGER'` | `CRITICAL` | Escalates an existing `WARNING` alert to `CRITICAL` or creates a new `CRITICAL` alert if none is active. |
| *(Auto-Resolve)* | Incoming `risk_state == 'SAFE'` | N/A | Resolves any active `COLLISION_RISK` alert for the device (`status = 'RESOLVED'`, `resolved_at = now`). |

---

## 5. Table: `users` [ACTIVE]

User accounts, role-based access control, and bcrypt password hashes.

```sql
CREATE TABLE users (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    username      TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,                         -- bcrypt
    role          TEXT NOT NULL DEFAULT 'operator',      -- 'admin', 'operator', 'viewer'
    full_name     TEXT,
    email         TEXT UNIQUE,
    is_active     INTEGER NOT NULL DEFAULT 1,
    created_at    REAL NOT NULL,                         -- Unix epoch seconds
    last_login_at REAL
);

CREATE UNIQUE INDEX idx_users_username ON users(username);
CREATE UNIQUE INDEX idx_users_email ON users(email);
```

---

## 6. Retained Legacy Tables [LEGACY - SIH26008]

These tables remain in SQLite for backwards compatibility with the conveyor hardware prototype and AI maintenance models.

### 6.1 `telemetry_readings`
Stores time-series physical vibration, temperature, belt speed, and motor current.
```sql
CREATE TABLE telemetry_readings (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    device_id       TEXT NOT NULL REFERENCES devices(device_id),
    timestamp_ms    INTEGER NOT NULL,
    ingested_at     REAL NOT NULL,
    sequence_no     INTEGER,
    vib_accel_x     REAL,
    vib_accel_y     REAL,
    vib_accel_z     REAL,
    vib_rms         REAL,
    temperature_c   REAL,
    belt_speed_ms   REAL,
    motor_current_a REAL,
    local_alert     INTEGER NOT NULL DEFAULT 0,
    relay_state     TEXT,
    wifi_rssi       INTEGER,
    free_heap_bytes INTEGER
);
CREATE INDEX idx_telemetry_device_ts ON telemetry_readings(device_id, timestamp_ms);
```

### 6.2 `device_status_history`
Tracks conveyor device lifecycle state transitions.
```sql
CREATE TABLE device_status_history (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    device_id    TEXT NOT NULL REFERENCES devices(device_id),
    old_state    TEXT,
    new_state    TEXT NOT NULL,
    reason       TEXT,
    firmware_ver TEXT,
    recorded_at  REAL NOT NULL
);
CREATE INDEX idx_status_device ON device_status_history(device_id, recorded_at DESC);
```

### 6.3 `commands`
Audit trail of device commands (`EMERGENCY_STOP`, `CONFIG_UPDATE`, `RESUME`).
```sql
CREATE TABLE commands (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    command_id   TEXT NOT NULL UNIQUE,
    device_id    TEXT NOT NULL REFERENCES devices(device_id),
    command      TEXT NOT NULL,
    issued_by    INTEGER REFERENCES users(id),
    reason       TEXT,
    payload      TEXT,
    status       TEXT NOT NULL DEFAULT 'SENT',
    issued_at    REAL NOT NULL,
    delivered_at REAL
);
CREATE INDEX idx_commands_device ON commands(device_id, issued_at DESC);
```

### 6.4 `ai_predictions` & `anomaly_events`
Conveyor predictive maintenance output (Isolation Forest anomaly score, RUL/failure prediction, belt splice joint degradation).
```sql
CREATE TABLE ai_predictions (
    id                   INTEGER PRIMARY KEY AUTOINCREMENT,
    device_id            TEXT NOT NULL REFERENCES devices(device_id),
    computed_at          REAL NOT NULL,
    health_score         REAL,
    anomaly_score        REAL,
    joint_risk_index     REAL,
    predicted_failure_at REAL,
    risk_level           TEXT,
    model_version        TEXT,
    feature_snapshot     TEXT
);

CREATE TABLE anomaly_events (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    device_id       TEXT NOT NULL REFERENCES devices(device_id),
    detected_at     REAL NOT NULL,
    anomaly_score   REAL NOT NULL,
    sensor_values   TEXT,
    pattern_type    TEXT,
    alert_id        TEXT REFERENCES alerts(alert_id)
);
```

---

## 7. Migrations & Schema Evolution (Alembic)

Database schema migrations are managed via Alembic under `packages/backend/migrations/versions/`.

### Migration History

```
0001_initial_schema (Base)
        |
6b71f40b00be (Add CVTelemetryReading table & indexes)
        |
7acb0a1161b6 (Add unique constraint uix_cv_telemetry_device_seq on device_id + sequence_no) [HEAD]
```

### Migration Execution

From `packages/backend/`:
```bash
# Upgrade database to latest migration head (7acb0a1161b6)
alembic upgrade head

# Verify current revision
alembic current
```

SQLite WAL (Write-Ahead Logging) mode is activated on startup in `app/db.py` to allow concurrent readers without locking writer transactions.
