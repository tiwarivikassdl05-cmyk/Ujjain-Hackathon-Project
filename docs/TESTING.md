> [!WARNING]
> **PROJECT MIGRATION IN PROGRESS**
> This document was originally drafted for **SIH26008 ConveyorGuard**. 
> The project has been officially re-targeted to **SIH26007 MineGuard AI** (Safe and Efficient Operation of Mine Vehicles in Fog and Low Visibility Conditions).
> Much of the domain-specific conveyor belt terminology (vibration, belt slip, joint rupture) in this document is **DEPRECATED** and pending a rewrite. 
> Core infrastructure concepts (FastAPI, React, MQTT, Auth) remain valid.

# ConveyorGuard — Testing Strategy

> **Project:** SIH-ConveyorGuard | SIH26008
> **Document Version:** 1.0.0

---

## 1. Testing Philosophy

- Every phase has its own automated tests before moving to the next.
- Tests must run **without hardware** (simulator covers hardware).
- No flaky tests: every test is deterministic and isolated.
- CI target: all unit + integration tests pass in < 5 minutes.

---

## 2. Test Pyramid

```
                    +----------+
                    |  E2E     |   (Playwright - demo flow)
                   /+----------+\
                  / |          | \
                 /  | Integr.  |  \
                /   +----------+   \
               / (pytest + testclient)\
              /   +----------+       \
             /    |  Unit    |        \
            /     +----------+         \
           (pytest / vitest / jest)
```

---

## 3. Backend Unit Tests (pytest)

**Location:** `packages/backend/tests/unit/`

### 3.1 Alert Engine Tests
```
test_alert_state_machine.py
  - test_normal_to_warning_on_vibration_threshold
  - test_warning_to_critical_escalation
  - test_critical_triggers_emergency_stop_command
  - test_alert_deduplication_suppresses_repeat
  - test_alert_acknowledges_correctly
  - test_device_offline_alert_after_90s_no_heartbeat
```

### 3.2 Telemetry Parsing Tests
```
test_telemetry_parser.py
  - test_valid_telemetry_parses_correctly
  - test_missing_required_field_raises_validation_error
  - test_schema_version_mismatch_is_flagged
  - test_sensor_values_within_expected_range
  - test_sequence_number_gap_detection
```

### 3.3 Device Management Tests
```
test_device_service.py
  - test_register_device_creates_db_record
  - test_duplicate_device_id_returns_409
  - test_device_goes_offline_after_timeout
  - test_config_update_persisted_correctly
```

### 3.4 Authentication Tests
```
test_auth.py
  - test_login_returns_valid_jwt
  - test_invalid_credentials_return_401
  - test_expired_token_returns_401
  - test_protected_endpoint_without_token_returns_401
```

### 3.5 AI Service Unit Tests
```
test_feature_extractor.py
  - test_rms_calculation_correct
  - test_fft_frequency_extraction
  - test_rolling_window_size_correct
  - test_missing_data_handled_gracefully

test_health_scorer.py
  - test_perfect_conditions_score_100
  - test_critical_vibration_lowers_score
  - test_score_clamped_to_0_100

test_anomaly_detector.py
  - test_normal_data_below_threshold
  - test_injected_spike_detected
  - test_model_serialisation_and_load
```

---

## 4. Backend Integration Tests (pytest + httpx + TestClient)

**Location:** `packages/backend/tests/integration/`

These use FastAPI's `TestClient` with an in-memory SQLite and mock Redis.

```
test_telemetry_api.py
  - test_telemetry_endpoint_returns_paginated_results
  - test_telemetry_query_with_time_range
  - test_latest_telemetry_served_from_cache

test_alert_api.py
  - test_alert_created_on_threshold_breach
  - test_acknowledge_alert_updates_status
  - test_resolve_alert_closes_it

test_command_api.py
  - test_emergency_stop_publishes_mqtt_message (mock broker)
  - test_config_update_sent_and_persisted
  - test_resume_command_clears_shutdown_state

test_device_api.py
  - test_register_device
  - test_get_device_detail
  - test_device_list_pagination
```

---

## 5. Device Adapter Integration Tests

**Location:** `packages/device_adapter/tests/`

Uses `paho-mqtt` with an in-process test broker (or mocked).

```
test_adapter_integration.py
  - test_valid_telemetry_message_ingested
  - test_invalid_json_does_not_crash_adapter
  - test_unknown_device_id_creates_auto_registration (or rejects — TBD)
  - test_heartbeat_updates_device_last_seen
  - test_emergency_stop_command_published_to_correct_topic
```

---

## 6. Simulator Tests

**Location:** `packages/simulator/tests/`

```
test_simulator.py
  - test_normal_scenario_produces_valid_json
  - test_anomaly_scenario_produces_high_rms
  - test_all_scenarios_pass_schema_validation
  - test_multiple_virtual_devices_do_not_collide
```

---

## 7. Frontend Unit Tests (Vitest + React Testing Library)

**Location:** `packages/frontend/src/__tests__/`

```
DeviceSummaryCard.test.tsx
  - renders device name and state badge
  - renders SHUTDOWN state with red styling
  - renders offline indicator when device not seen for > 90s

AlertsTable.test.tsx
  - renders alert rows with correct severity colours
  - acknowledge button calls API endpoint

SensorChart.test.tsx
  - renders with empty data without crash
  - renders threshold lines at correct positions
  - appends new data point from WebSocket event

EmergencyStopButton.test.tsx
  - shows confirmation modal before sending command
  - cancellation does not send API request
```

---

## 8. End-to-End Tests (Playwright)

**Location:** `e2e/`

Requires all services running (use `scripts/start_all.sh` + simulator in NORMAL mode).

```
e2e/login.spec.ts
  - user can log in and see dashboard

e2e/dashboard.spec.ts
  - dashboard shows simulated device in RUNNING state
  - health score visible and > 0

e2e/alert_flow.spec.ts
  - start simulator in ANOMALY mode
  - alert appears in alert feed within 5 seconds
  - operator acknowledges alert → status changes

e2e/emergency_stop.spec.ts
  - operator clicks Emergency Stop
  - confirmation modal appears
  - after confirm, device state changes to SHUTDOWN in UI
  - device receives EMERGENCY_STOP command (verify via MQTT log)

e2e/realtime.spec.ts
  - chart updates without page refresh
  - sensor values change with each simulator message
```

---

## 9. Hardware-in-the-Loop Tests (Phase 10 Only)

Manual test checklist when real ESP8266 is connected:

- [ ] ESP8266 connects to MQTT broker within 10 seconds of power-on
- [ ] Telemetry appears in dashboard within 2 seconds
- [ ] Vibrating the sensor board triggers VIBRATION_WARNING alert
- [ ] Emergency Stop command from UI opens the relay (motor circuit breaks)
- [ ] Resume command closes the relay
- [ ] Device goes OFFLINE in dashboard after Wi-Fi disconnect
- [ ] Device reconnects and resumes telemetry after Wi-Fi restore
- [ ] OTA firmware update completes without manual reset

---

## 10. Performance Tests

**Tool:** locust (Python load testing)

```
locust_tests/
  test_api_load.py
    - 10 concurrent simulated devices sending telemetry
    - 5 concurrent dashboard users via REST + WS
    - Target: p95 < 200ms REST, < 1s WS event delivery
```

---

## 11. Test Commands Summary

```bash
# Backend unit + integration tests
cd packages/backend
pytest tests/ -v --cov=app --cov-report=term-missing

# AI service tests
cd packages/ai_service
pytest tests/ -v

# Simulator tests
cd packages/simulator
pytest tests/ -v

# Frontend tests
cd packages/frontend
npm run test

# E2E tests (requires all services running)
cd e2e
npx playwright test

# Load tests
cd locust_tests
locust --headless -u 10 -r 2 --run-time 60s
```

---

## 12. Acceptance Criteria Per Phase

See ANTIGRAVITY_SPEC.md §20 for per-phase acceptance criteria.
