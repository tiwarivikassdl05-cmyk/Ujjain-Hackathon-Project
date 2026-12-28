# MineGuard AI (SIH26007)

A tabletop prototype demonstrating fail-safe driver-assistance warning logic for a mine vehicle in low visibility. A range sensor that does not depend on light detects nearby obstacles; a webcam detects people and vehicles when visibility permits; a FastAPI backend fuses both streams in a 1-second safety loop; and a React dashboard displays the current state and lets operators trigger emergency stop and resume.

> **Important:** This prototype warns the driver with LEDs and a buzzer. It does **not** brake a vehicle, see through dense 3–5 m mine fog, or predict equipment failures.

## Architecture

```
Webcam -> camera node (YOLOv8n) --cv-telemetry--+
                                                v
HC-SR04 -> ESP8266 ----range------> Mosquitto -> FastAPI backend -> SQLite
             ^   |                    |          (SafetyState + 1 s loop)
             |   +-> LEDs, buzzer     |                 |
             +------cmd/risk, cmd/stop+          React dashboard
```

| Topic (under `mineguard/device001/`) | Publisher | Payload |
| --- | --- | --- |
| `cv-telemetry` | camera | schema 2.0 JSON, every 0.5 s |
| `range` | vehicle | `{"distance_cm": 42, "sensor_ok": true}` |
| `cmd/risk` | backend only | `{"risk_state": "SAFE"}` every 1 s |
| `cmd/stop` | backend only | `{"active": true}`, retained |

## Safety Rules

| Condition | State |
| --- | --- |
| Obstacle <= 30 cm, `CLOSE` person/vehicle, or emergency stop | `DANGER` |
| Obstacle <= 80 cm, `MEDIUM` object, `REDUCED`/`LOW` visibility | `CAUTION` |
| Camera or range sensor silent for 3 s, or faulty | at least `CAUTION` |
| Vehicle unit hears no server command for 3 s | `FAULT` (red LED, no buzzer); local `DANGER` still buzzes |
| All clear continuously for 3 s | `SAFE` |

Escalation is immediate; step-down waits 3 s. Fog alone produces `CAUTION` (slow down), not `DANGER`.

Only one vehicle ID is used: `device001`. Only the backend safety loop (`app/services/safety_loop.py`) publishes `cmd/risk` and owns `ALT_CV_*` alerts.

## Hardware Wiring (NodeMCU ESP8266)

| Part | NodeMCU pin |
| --- | --- |
| Green / Yellow / Red LED (220–330 Ω resistors) | D2 / D6 / D7 |
| Active buzzer | D5 |
| HC-SR04 TRIG | D8 |
| HC-SR04 ECHO | D1 via divider: `ECHO - 1kΩ - D1 - 2kΩ - GND` |
| HC-SR04 VCC | VIN (5 V) |

## Setup

### 1. Broker authentication (`config/mosquitto.conf`, `config/acl`)

Create `config/passwd` (git-ignored):

```bash
mosquitto_passwd -c config/passwd backend
mosquitto_passwd config/passwd camera
mosquitto_passwd config/passwd vehicle
```

Verify anonymous publishing is rejected:

```bash
mosquitto_pub -t mineguard/device001/range -m x
```

### 2. Environment and database

Create a root `.env` (git-ignored) with a random 32+ character `JWT_SECRET_KEY`:

```ini
JWT_SECRET_KEY=<python -c "import secrets; print(secrets.token_hex(32))">
DATABASE_URL=sqlite:///./conveyorguard.db
MQTT_HOST=localhost
MQTT_PORT=1883
MQTT_USERNAME=backend
MQTT_PASSWORD=<backend password>
CAMERA_MQTT_USERNAME=camera
CAMERA_MQTT_PASSWORD=<camera password>
MINEGUARD_USERNAME=admin
MINEGUARD_PASSWORD=<strong password>
```

Install backend dependencies, seed the database (`admin` + `device001`), and run tests:

```bash
python3 -m venv .venv
.venv/bin/pip install -r packages/backend/requirements.txt
.venv/bin/python scripts/seed_db.py
JWT_SECRET_KEY=test-secret-0123456789012345678901234567 .venv/bin/python -m pytest packages/backend/tests -q
```

Run the backend with **one worker** (it runs the embedded MQTT consumer and 1 s safety loop):

```bash
cd packages/backend
../../.venv/bin/python -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --workers 1
```

### 3. Camera node

Install camera dependencies and run once online so `yolov8n.pt` downloads:

```bash
.venv/bin/pip install -r packages/cv_pipeline/requirements.txt
.venv/bin/python -m packages.cv_pipeline.main
```

Live MJPEG stream: `http://localhost:8001/video_feed`.

**License notice:** The camera node uses [Ultralytics](https://github.com/ultralytics/ultralytics) YOLOv8n, which is licensed under **AGPL-3.0**.

### 4. Vehicle unit firmware

Copy `packages/firmware/src/main/config.local.h.example` to `config.local.h` (git-ignored), fill in Wi-Fi, broker IP, and `vehicle` MQTT credentials, then compile and flash `packages/firmware/src/main/main.ino` with Arduino IDE or PlatformIO (libraries: `PubSubClient` 2.8+, `ArduinoJson` 6). Allow TCP port `1883` through the laptop firewall on the private network.

### 5. Dashboard

```bash
cd packages/frontend
npm ci
npm run build
npm test
npm run dev
```

Or use `scripts/start_all.sh` (macOS/Linux) or `start.ps1` (Windows).

## Acceptance Demo Sequence

| Step | Action | Expected |
| --- | --- | --- |
| 1 | All running, path clear | Green LED, `SAFE` |
| 2 | Person steps into camera view | `CAUTION` or `DANGER` by size |
| 3 | Cover camera with tracing paper ("fog") | `CAUTION`: slow down |
| 4 | Keep covered, move obstacle near range sensor | `CAUTION`, then `DANGER` with buzzer |
| 5 | Press **Emergency Stop** on dashboard | Buzzer until **Resume** (admin) |
| 6 | Stop backend | Vehicle shows `FAULT` (red, no buzzer), dashboard shows `NO DATA` |
| 7 | With backend stopped, move obstacle <= 30 cm | Local buzzer still sounds |

## Known Limits

- Distance and visibility thresholds are tabletop demo values, not field-validated.
- The HC-SR04 ultrasonic sensor is a short-range stand-in; a real mine vehicle would require automotive radar, positioning, V2V links, and field validation.
- YOLOv8n is a general-purpose model not validated on real mine fog or dust.
- MQTT and HTTP traffic in this local prototype are not TLS-encrypted.
