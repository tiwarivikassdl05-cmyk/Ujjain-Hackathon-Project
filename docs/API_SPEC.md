# MineGuard AI — API Specification

> **Project:** MineGuard AI (SIH-ConveyorGuard)
> **Problem Statement:** SIH26007 — Safe and Efficient Operation of Mine Vehicles in Fog and Low Visibility Conditions
> **Document Version:** 2.0.0 (Updated 2026-09-04)
> **Base URL:** `http://localhost:8000/api/v1`
> **Auth:** JWT Bearer token (issued by `/api/v1/auth/login`)

---

## 1. Authentication

All endpoints (except `/api/v1/auth/login`, `/api/v1/system/health`, and `/docs`) require a valid JWT Bearer token passed in the `Authorization` header:
```http
Authorization: Bearer <access_token>
```

### POST /auth/login
Obtain a JWT access token.

**Request:**
```json
{
  "username": "admin",
  "password": "changeme"
}
```

**Response 200 OK:**
```json
{
  "access_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "token_type": "bearer",
  "expires_in": 86400
}
```

**Response 401 Unauthorized:**
```json
{ "detail": "Invalid credentials" }
```

---

### POST /auth/logout
Invalidate the current token (server-side token blacklist).

**Headers:** `Authorization: Bearer <token>`

**Response 200 OK:**
```json
{ "message": "Logged out" }
```

---

## 2. Device Management

Devices represent mine vehicle camera units or monitored stations (e.g. `CAM_MINE_01`).

### GET /devices
List all registered devices and their current operational states.

**Headers:** `Authorization: Bearer <token>`

**Response 200 OK:**
```json
{
  "devices": [
    {
      "device_id": "CAM_MINE_01",
      "name": "Haul Truck 04 Front Cam",
      "location": "Pit Section B",
      "state": "RUNNING",
      "firmware_version": "2.0.0",
      "last_seen_at": 1725432000.0,
      "online": 1,
      "health_score": 95.0,
      "registered_at": 1725400000.0
    }
  ],
  "total": 1
}
```

---

### POST /devices
Register a new vehicle camera device.

**Request:**
```json
{
  "device_id": "CAM_MINE_01",
  "name": "Haul Truck 04 Front Cam",
  "location": "Pit Section B"
}
```

**Response 201 Created:**
```json
{
  "device_id": "CAM_MINE_01",
  "name": "Haul Truck 04 Front Cam",
  "location": "Pit Section B",
  "state": "OFFLINE",
  "online": 0,
  "registered_at": 1725400000.0
}
```

---

### GET /devices/{device_id}
Get full metadata and configuration for a single device.

**Response 200 OK:**
```json
{
  "device_id": "CAM_MINE_01",
  "name": "Haul Truck 04 Front Cam",
  "location": "Pit Section B",
  "state": "RUNNING",
  "firmware_version": "2.0.0",
  "last_seen_at": 1725432000.0,
  "online": 1,
  "health_score": 95.0,
  "registered_at": 1725400000.0,
  "config": {
    "telemetry_interval_ms": 1000,
    "vibration_threshold_rms": 2.5,
    "temperature_threshold_c": 75.0,
    "speed_min_ms": 0.5,
    "speed_max_ms": 5.0,
    "current_threshold_a": 28.0
  }
}
```

**Response 404 Not Found:**
```json
{ "detail": "Device not found" }
```

---

### PUT /devices/{device_id}/config
Update device configuration parameters.

**Request:**
```json
{
  "telemetry_interval_ms": 1000
}
```

**Response 200 OK:**
```json
{ "message": "Config update sent", "command_id": "cmd_mock_1725432000" }
```

---

### DELETE /devices/{device_id}
Deregister a device from the database.

**Response 200 OK:**
```json
{ "message": "Device deregistered" }
```

---

## 3. Computer Vision (CV) Telemetry Endpoints (SIH26007 Primary)

These endpoints represent the primary data contract for the MineGuard AI vision subsystem.

### POST /devices/{device_id}/telemetry/cv-telemetry
Ingest structured computer vision telemetry from edge cameras, video pipelines, or simulators.

**Headers:** `Authorization: Bearer <token>`
**URL Parameter:** `device_id` (must match payload `device_id`)

**Request Schema (Version 2.0):**
```json
{
  "schema_version": "2.0",
  "device_id": "CAM_MINE_01",
  "timestamp_ms": 1725432000000,
  "sequence_no": 1042,
  "pipeline_status": "HEALTHY",
  "error_detail": null,
  "vision": {
    "visibility_score": 0.45,
    "visibility_state": "REDUCED",
    "objects": [
      {
        "class": "vehicle",
        "confidence": 0.92,
        "bbox": [100, 150, 420, 380],
        "proximity": "MEDIUM"
      },
      {
        "class": "person",
        "confidence": 0.88,
        "bbox": [320, 200, 380, 450],
        "proximity": "CLOSE"
      }
    ]
  },
  "risk_state": "DANGER",
  "reason_codes": [
    "REDUCED_VISIBILITY",
    "CLOSE_PERSON",
    "MEDIUM_VEHICLE"
  ]
}
```

#### Field Specifications

| Field | Type | Description |
|---|---|---|
| `schema_version` | string | Must be `"2.0"`. |
| `device_id` | string | Device identifier (must match registered device and URL parameter). |
| `timestamp_ms` | integer | Unix timestamp in milliseconds ($> 0$). |
| `sequence_no` | integer | Strictly positive integer ($> 0$). Monotonically increasing per device. |
| `pipeline_status` | string | `"HEALTHY"`, `"DEGRADED"`, or `"OFFLINE"`. |
| `error_detail` | string / null | Error message when status is DEGRADED or OFFLINE. |
| `vision` | object / null | Vision payload; `null` if pipeline status is OFFLINE or DEGRADED. |
| `vision.visibility_score` | float | Heuristic image contrast/edge score from `0.0` (zero visibility) to `1.0` (high structure). |
| `vision.visibility_state` | string | `"CLEAR"` ($\ge 0.6$), `"REDUCED"` ($0.3\text{--}0.6$), or `"LOW"` ($< 0.3$). |
| `vision.objects` | array | Array of detected obstacles (max 50). |
| `vision.objects[].class` | string | Strictly `"vehicle"` or `"person"`. |
| `vision.objects[].confidence`| float | Detection confidence in `[0.0, 1.0]`. |
| `vision.objects[].bbox` | array | Exactly 4 integers `[x1, y1, x2, y2]` where $x_1 \le x_2$ and $y_1 \le y_2$. |
| `vision.objects[].proximity` | string | Frame-relative geometry: `"FAR"` ($<15\%$), `"MEDIUM"` ($15\text{--}40\%$), or `"CLOSE"` ($>40\%$). |
| `risk_state` | string | Overall safety assessment: `"SAFE"`, `"CAUTION"`, or `"DANGER"`. |
| `reason_codes` | array | Explanation codes (e.g. `"LOW_VISIBILITY"`, `"CLOSE_VEHICLE"`, `"CLOSE_PERSON"`). |

#### Ingestion Validation Rules:
1. **Device Match:** If `payload.device_id != url.device_id`, returns `400 Bad Request`.
2. **Fail-Safe Safety Rule:** A payload with status `"DEGRADED"` or `"OFFLINE"` MUST NOT emit a `"SAFE"` risk state. Attempting to do so returns `400 Bad Request`.
3. **Sequence Monotonicity:** `sequence_no` must be strictly greater than the latest persisted reading for that device. Out-of-order or duplicate sequences return `409 Conflict`.
4. **Database Defense:** A database-level unique constraint `(device_id, sequence_no)` blocks concurrent duplicates, returning `409 Conflict`.

**Response 202 Accepted:**
```json
{
  "message": "CV telemetry persisted",
  "persisted_id": 142,
  "processed_status": "HEALTHY"
}
```

---

### GET /devices/{device_id}/cv/latest
Fetch the latest persisted computer vision telemetry record for a device.

**Headers:** `Authorization: Bearer <token>`

**Response 200 OK:**
```json
{
  "device_id": "CAM_MINE_01",
  "timestamp_ms": 1725432000000,
  "sequence_no": 1042,
  "pipeline_status": "HEALTHY",
  "visibility_score": 0.45,
  "visibility_state": "REDUCED",
  "risk_state": "DANGER",
  "reason_codes": [
    "REDUCED_VISIBILITY",
    "CLOSE_PERSON",
    "MEDIUM_VEHICLE"
  ],
  "objects": [
    {
      "class": "vehicle",
      "confidence": 0.92,
      "bbox": [100, 150, 420, 380],
      "proximity": "MEDIUM"
    },
    {
      "class": "person",
      "confidence": 0.88,
      "bbox": [320, 200, 380, 450],
      "proximity": "CLOSE"
    }
  ]
}
```

**Response 404 Not Found:**
- If device does not exist: `{ "detail": "Device not found" }`
- If device exists but has no CV telemetry: `{ "detail": "No CV telemetry found" }`

> **Polling Behavior:** The React web dashboard polls this endpoint every 2 seconds (`setInterval(fetchData, 2000)`). If telemetry age (`Date.now() - timestamp_ms`) exceeds 10 seconds, the dashboard flags the device as `OFFLINE (STALE)`.

---

## 4. Alerts API

CV telemetry ingestion triggers automated safety alert evaluation in the backend:
- `SAFE` $\rightarrow$ automatically resolves active alerts for the device.
- `CAUTION` $\rightarrow$ creates or maintains a `WARNING` severity alert.
- `DANGER` $\rightarrow$ creates or escalates to a `CRITICAL` severity alert.
- Repeated frames of identical severity are deduplicated and do not spawn duplicate active alerts.

### GET /alerts
List alerts with optional query parameters.

**Query Parameters:**
| Param | Type | Default | Description |
|---|---|---|---|
| `device_id` | string | all | Filter by specific device ID |
| `severity` | string | all | Filter by `WARNING` or `CRITICAL` |
| `status` | string | all | Filter by `ACTIVE`, `ACKNOWLEDGED`, `RESOLVED` |
| `from_ms` | int64 | now - 24h | Start time in epoch ms |
| `limit` | int | 100 | Maximum records to return |

**Response 200 OK:**
```json
{
  "alerts": [
    {
      "alert_id": "ALT_CV_1725432000000_a1b2c3",
      "device_id": "CAM_MINE_01",
      "severity": "CRITICAL",
      "type": "DANGER",
      "message": "CV AI detected DANGER state. Reasons: REDUCED_VISIBILITY, CLOSE_PERSON",
      "status": "ACTIVE",
      "created_at_ms": 1725432000000,
      "acknowledged_at_ms": null,
      "acknowledged_by": null
    }
  ],
  "total": 1
}
```

---

### POST /alerts/{alert_id}/acknowledge
Acknowledge an active alert.

**Request:**
```json
{ "note": "Driver alerted via radio. Speed reduced." }
```

**Response 200 OK:**
```json
{ "alert_id": "ALT_CV_1725432000000_a1b2c3", "status": "ACKNOWLEDGED" }
```

---

### POST /alerts/{alert_id}/resolve
Resolve an alert manually.

**Request:**
```json
{ "resolution_note": "Fog cleared and vehicle exited zone." }
```

**Response 200 OK:**
```json
{ "alert_id": "ALT_CV_1725432000000_a1b2c3", "status": "RESOLVED" }
```

---

## 5. System Health & Documentation

### GET /system/health
Backend health check endpoint (no auth required).

**Response 200 OK:**
```json
{
  "status": "healthy",
  "db": "ok",
  "redis": "ok",
  "mqtt_broker": "ok",
  "devices_online": 2,
  "timestamp_ms": 1725432000000
}
```

---

### GET /docs
Interactive OpenAPI/Swagger documentation generated natively by FastAPI.

---

## 6. Retained Legacy Endpoints (SIH26008 Conveyor Compatibility)

The following endpoints were implemented during the initial SIH26008 baseline and remain present in the backend code for non-breaking backward compatibility. They are **deprecated** for SIH26007 MineGuard operations:

### [LEGACY] POST /devices/{device_id}/telemetry
Mechanical sensor ingestion (vibration RMS, temperature, belt speed, motor current).

### [LEGACY] GET /devices/{device_id}/telemetry
Historical query for mechanical sensor time series.

### [LEGACY] GET /devices/{device_id}/telemetry/latest
Latest mechanical sensor reading.

### [LEGACY] POST /devices/{device_id}/commands/emergency_stop
Conveyor motor circuit break command. *(Not used in MineGuard AI; no automatic vehicle braking is claimed or supported).*

### [LEGACY] POST /devices/{device_id}/commands/resume
Conveyor motor resume command.

### [LEGACY] GET /devices/{device_id}/analytics/*
Conveyor anomaly detection and LSTM trend forecasting endpoints.

### [LEGACY] WS /ws/live
WebSocket gateway broadcasting legacy conveyor telemetry events (`vib_rms`, `temperature`, etc.). The MineGuard AI frontend currently relies on HTTP REST polling (`GET /cv/latest`) rather than WebSocket streaming.

---

## 7. Error Response Format

All API errors return standard structured JSON:
```json
{
  "detail": "Human-readable error message",
  "error_code": "API_ERROR",
  "timestamp_ms": 1725432000000
}
```

### Common HTTP Status Codes
| Code | Meaning | Example Scenario |
|---|---|---|
| `200` | OK | Successful fetch of device or latest CV reading. |
| `201` | Created | Device registered successfully. |
| `202` | Accepted | CV telemetry accepted and queued/persisted. |
| `400` | Bad Request | Device ID mismatch or failed pipeline emitting `SAFE`. |
| `401` | Unauthorized | Missing or expired JWT Bearer token. |
| `404` | Not Found | Device ID not found or no telemetry available. |
| `409` | Conflict | Duplicate or out-of-order sequence number. |
| `422` | Unprocessable Entity | Pydantic validation failure (e.g. invalid bbox or class). |
| `500` | Internal Server Error | Unhandled database or system exception. |
