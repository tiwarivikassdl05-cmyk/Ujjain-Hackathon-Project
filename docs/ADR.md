> [!WARNING]
> **PROJECT MIGRATION IN PROGRESS**
> This document was originally drafted for **SIH26008 ConveyorGuard**. 
> The project has been officially re-targeted to **SIH26007 MineGuard AI** (Safe and Efficient Operation of Mine Vehicles in Fog and Low Visibility Conditions).
> Much of the domain-specific conveyor belt terminology (vibration, belt slip, joint rupture) in this document is **DEPRECATED** and pending a rewrite. 
> Core infrastructure concepts (FastAPI, React, MQTT, Auth) remain valid.

# ConveyorGuard — Architecture Decision Records (ADR)

> **Project:** SIH-ConveyorGuard | SIH26008
> **Document Version:** 1.0.0
> **Status:** AUTHORITATIVE

All significant architectural decisions are recorded here with context, options considered,
decision made, and consequences. These records are immutable once approved.

---

## ADR-001: Communication Protocol Between ESP8266 and Backend

**Status:** Accepted
**Date:** 2026-09-04

### Context
The ESP8266 runs firmware and must send sensor data to a server. The connection must be
lightweight, reliable under intermittent Wi-Fi, and bidirectional (device must receive commands).

### Options Considered
1. **HTTP REST (polling)** — Simple, stateless. But polling creates latency and wasted bandwidth.
2. **MQTT 3.1.1** — Lightweight pub/sub, designed for constrained IoT devices, supports QoS.
3. **WebSocket** — Bidirectional but higher overhead; ESP8266 library support is limited.

### Decision
**MQTT 3.1.1 with Mosquitto broker.**

### Rationale
- Native ESP8266 PubSubClient library is mature and well-documented.
- QoS 1 (at-least-once delivery) guarantees no data loss on reconnect.
- Pub/sub decouples device from backend; adapter can be swapped independently.
- Mosquitto runs locally; no external dependency for prototype.

### Consequences
- Requires a running Mosquitto process (added to startup sequence).
- Device must implement reconnect logic on Wi-Fi drop.
- MQTT topics become part of the hardware/software contract.

---

## ADR-002: Primary Database — SQLite

**Status:** Accepted
**Date:** 2026-09-04

### Context
The prototype must persist telemetry, alerts, device metadata, and AI predictions.

### Options Considered
1. **PostgreSQL** — Production-grade, requires server installation.
2. **SQLite** — File-based, zero-infra, perfect for prototype.
3. **InfluxDB** — Purpose-built for time-series; more complex setup.
4. **MongoDB** — Document DB, flexible schema; requires separate server.

### Decision
**SQLite with SQLAlchemy ORM + Alembic migrations.**

### Rationale
- Zero installation — SQLite ships with Python.
- SQLAlchemy provides ORM abstraction; can swap to PostgreSQL post-prototype by changing URL.
- Alembic provides schema migrations, maintaining schema-as-code.
- Sufficient for prototype workloads (< 5 devices, demo scale).

### Consequences
- Not suitable for concurrent high-write workloads at production scale.
- Migration to PostgreSQL is straightforward due to SQLAlchemy abstraction.
- WAL mode must be enabled for concurrent reads during demo.

---

## ADR-003: Backend Framework — FastAPI

**Status:** Accepted
**Date:** 2026-09-04

### Context
Need a Python REST API framework that is fast to develop, well-documented, and
integrates easily with SQLAlchemy and Pydantic.

### Options Considered
1. **Flask** — Minimal, flexible. No built-in async, no schema validation.
2. **Django REST Framework** — Full-featured, heavier, slower to scaffold.
3. **FastAPI** — Async, Pydantic schema validation, auto-generated docs, modern.

### Decision
**FastAPI with Uvicorn ASGI server.**

### Rationale
- Built-in OpenAPI docs at `/docs` — invaluable for demo and integration.
- Pydantic models serve as both request validation and documentation.
- Native async support is required for WebSocket gateway.
- Rapid development — type hints drive schema and docs simultaneously.

### Consequences
- Python 3.10+ required.
- WebSocket server must co-exist with REST — handled by FastAPI natively.

---

## ADR-004: Frontend Framework — React + Vite

**Status:** Accepted
**Date:** 2026-09-04

### Context
Need a responsive, real-time web dashboard with sensor charts and alert management.

### Options Considered
1. **Vanilla JS + Chart.js** — No framework; harder to maintain state.
2. **React + Vite** — Component-based, fast HMR, excellent charting ecosystem.
3. **Next.js** — SSR adds complexity unnecessary for a local dashboard.
4. **Vue 3** — Comparable to React; React has wider team familiarity.

### Decision
**React 18 + Vite + Recharts + TailwindCSS.**

### Rationale
- Vite provides instant HMR for rapid UI iteration.
- Recharts is lightweight and real-time-friendly.
- TailwindCSS eliminates custom CSS overhead.
- React hooks + context provide clean state management at demo scale.

### Consequences
- Node.js required on dev machine.
- Bundle size must be monitored to keep dashboard responsive.

---

## ADR-005: AI/ML Library — scikit-learn + pandas

**Status:** Accepted
**Date:** 2026-09-04

### Context
Need to implement anomaly detection and predictive failure scoring on sensor time-series data.
Must be achievable with limited real-world training data (major SIH26008 challenge).

### Options Considered
1. **TensorFlow/Keras LSTM** — High accuracy; requires significant data and training time.
2. **PyTorch** — Flexible; steep learning curve, complex setup.
3. **scikit-learn + pandas** — Lightweight, well-documented, works on small datasets.
4. **Prophet (Facebook)** — Good for trend forecasting; single-variate focus.

### Decision
**scikit-learn (Isolation Forest, PCA) + pandas + numpy for feature engineering.**
**Optional: simple LSTM via Keras for Phase 7 if training data becomes available.**

### Rationale
- Isolation Forest is unsupervised — works without labeled failure data.
- scikit-learn has zero GPU requirement, runs on demo laptop.
- Pandas provides rolling window feature extraction natively.
- Synthetic data generation is feasible for training baseline models.

### Consequences
- Accuracy will be limited without real historical data (U-001 / U-006).
- LSTM upgrade path is preserved for post-SIH production use.

---

## ADR-006: Real-time Push — Redis pub/sub + WebSocket

**Status:** Accepted
**Date:** 2026-09-04

### Context
The dashboard must show sensor readings with < 1 second refresh without polling.

### Options Considered
1. **HTTP long-polling** — Simple but inefficient; high server load.
2. **Server-Sent Events (SSE)** — Unidirectional; sufficient for dashboards.
3. **WebSocket + Redis pub/sub** — Bidirectional, scalable event bus.

### Decision
**Redis pub/sub as internal event bus; WebSocket as client delivery mechanism.**

### Rationale
- Redis decouples the device adapter from WebSocket gateway — no threading issues.
- FastAPI supports WebSocket natively.
- Redis pub/sub is low-latency (< 1 ms internally).
- Redis also serves as latest-state cache (HSET per device) — avoids DB queries on reconnect.

### Consequences
- Redis must be running (single `redis-server` process).
- WebSocket authentication must be enforced (token in query param on connect).

---

## ADR-007: Authentication — JWT HS256

**Status:** Accepted
**Date:** 2026-09-04

### Context
Dashboard and API must be protected. Devices communicate via MQTT (separate auth).

### Options Considered
1. **No auth** — Unacceptable even for prototype.
2. **API keys** — Simple but no user concept.
3. **JWT HS256** — Standard, stateless, easy to implement with FastAPI.
4. **OAuth2** — Overkill for a local prototype.

### Decision
**JWT HS256 with 24-hour expiry, issued via `/auth/login` endpoint.**

### Rationale
- FastAPI has a built-in OAuth2PasswordBearer pattern.
- Stateless: no session store required.
- Sufficient for hackathon demo scope.

### Consequences
- JWT secret must be in environment variable (not hardcoded).
- Token refresh not implemented in Phase 0 (acceptable for prototype).

---

## ADR-008: Device Simulator — Python MQTT Publisher

**Status:** Accepted
**Date:** 2026-09-04

### Context
Real ESP8266 hardware may not be available from Day 1. Software must be testable independently.

### Options Considered
1. **Manual curl commands** — Not repeatable or realistic.
2. **Postman scripts** — Better but no realistic time-series simulation.
3. **Python MQTT publisher** — Scriptable, realistic, configurable scenarios.

### Decision
**Python simulator package (`packages/simulator/`) with scenario-based playbooks.**

### Rationale
- Mimics exact MQTT topic/payload format of real firmware.
- Supports NORMAL, ANOMALY, JOINT_DEGRADATION, BELT_SLIP scenarios.
- Can run multiple virtual devices simultaneously.
- Enables automated integration testing without hardware.

### Consequences
- Simulator must be kept in sync with the hardware/software contract (breaking change process).

---

## ADR-009: Monorepo Structure

**Status:** Accepted
**Date:** 2026-09-04

### Context
Multiple packages (firmware, backend, frontend, simulator, AI) must co-exist in a single repo
for a hackathon project where a small team works across all layers.

### Options Considered
1. **Separate repositories** — Complex git workflow for a small team.
2. **Flat structure** — Easy to start but becomes unmanageable.
3. **Monorepo with `packages/`** — Clear ownership, single clone.

### Decision
**Monorepo with `packages/` directory:**
```
packages/
  firmware/        <- Arduino/C++ for ESP8266
  backend/         <- FastAPI Python app
  frontend/        <- React/Vite app
  simulator/       <- Python device simulator
  ai_service/      <- scikit-learn analytics
  device_adapter/  <- MQTT subscriber/bridge
docs/              <- All architecture documents
scripts/           <- Dev tooling and startup scripts
```

### Consequences
- Each package has its own dependency manifest (requirements.txt / package.json).
- A root `scripts/start_all.sh` starts all services for demo.

---

## ADR-010: Hardware Abstraction via Device Adapter Pattern

**Status:** Accepted
**Date:** 2026-09-04

### Context
The SIH26008 prototype includes real hardware (ESP8266 + sensors) that is not yet
fully specified. The hardware BOM, sensor models, GPIO pins, and thresholds are all
UNKNOWN at architecture time. The software system must be buildable and testable
before hardware specifications are finalised, and must be able to switch between
the real device and a Python simulator with zero software changes above the adapter.

### Options Considered
1. **Direct coupling** — Backend services directly handle MQTT; all code is aware
   of sensor names and hardware specifics. Simple but brittle.
2. **Device Adapter pattern** — A single service sits between the MQTT broker and
   the rest of the software. It is the only component that knows about the protocol,
   topic scheme, and physical data format.
3. **Hardware Abstraction Layer (HAL) in firmware only** — Abstraction only on
   the device side, not the software side. Software still couples to sensor details.

### Decision
**Device Adapter Pattern (Option 2).**

The Device Adapter is the exclusive hardware boundary in the software system:
- It is the ONLY component that subscribes to MQTT topics.
- It is the ONLY component that publishes MQTT commands.
- All services above it (backend, AI, dashboard) receive normalised Python objects.
- The JSON contract (HARDWARE_SOFTWARE_CONTRACT.md Zone B) is the ONLY interface
  between the adapter and the rest of the software.

### Hardware Policy Consequence
No sensor model, GPIO pin, pull-up value, ADC scaling factor, or hardware-specific
threshold value appears ANYWHERE in the software stack above the Device Adapter.
Firmware-specific knowledge lives ONLY in:
- `packages/firmware/` (ESP8266 C++/Arduino)
- `docs/HARDWARE_SPEC.md` (hardware team fills this in)
- `docs/HARDWARE_SOFTWARE_CONTRACT.md` Zone A (UNKNOWN placeholders)

### Simulator Consequence
The Python simulator (`packages/simulator/`) publishes to the exact same MQTT topics
and JSON schema as the real firmware. From the Device Adapter's perspective, the
simulator and real hardware are indistinguishable. This enables:
- Full end-to-end software testing with no hardware present (P0–P9)
- Real hardware integration (P10) with ZERO software changes above the adapter

### Rationale
- Hardware specifications are UNKNOWN at design time — must not block software.
- Team members working on backend/AI/frontend must not be blocked by hardware delays.
- Simulator-first development is required for the hackathon timeline.
- Post-hackathon: swapping to different hardware (e.g. ESP32, Raspberry Pi) requires
  only updating the firmware and adapter, not the entire stack.

### Consequences
- The Device Adapter is a critical single point of failure — it must have robust
  reconnect logic and error handling (designed in P3).
- The JSON schema in Zone B of the contract must be agreed before P3 starts —
  it cannot change without a versioned schema bump.
- Hardware team and software team must sync on Zone B schema before P10 begins.
