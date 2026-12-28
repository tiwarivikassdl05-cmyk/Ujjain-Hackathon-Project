# MineGuard AI (SIH26007) — 3-Minute Demo Script & Fallback Plan

> **Important framing:** Present this honestly as a **tabletop prototype demonstrating fail-safe warning logic with a light-independent range sensor**.  
> Do **not** claim it sees through 3–5 m mine fog, brakes a dumper, or predicts mechanical failures.

---

## Pre-Demo Check (2 minutes before judges arrive)

1. Mosquitto running with `config/mosquitto.conf` (authenticated + ACL).
2. Backend running (`uvicorn app.main:app --host 0.0.0.0 --port 8000 --workers 1`).
3. Camera node running (`python -m packages.cv_pipeline.main`).
4. Frontend open at `/` (logged in) on `1366×768` or higher, showing **Safety Command** (`device001`).
5. ESP8266 powered, connected to the same network, **Green LED** on, path clear.
6. Keep a terminal ready to stop/restart the backend for steps 6–7.

---

## 3-Minute Live Demo Script

### 0:00 – 0:25 · Problem & Overview (`/overview`)
- Open **`/overview`** (click **Info / Overview** in the left dock).
- Say: *"In open-cast mines, fog and dust blind optical cameras. Worse, camera-only aids can freeze on a stale green reading when a sensor or server drops out. MineGuard AI is a tabletop warning-only prototype — it does not brake a vehicle — built around deterministic fail-safe rules."*
- Point at the architecture diagram: *"Camera (`0.5 s`) and HC-SR04 (`600 ms`) publish to Mosquitto. One FastAPI 1-second loop evaluates the worst-of rule, updates SQLite alerts, and publishes `cmd/risk` and retained `cmd/stop` back through Mosquitto to the ESP8266."*

### 0:25 – 0:50 · Baseline Clear State (`SAFE`)
- Click **Dashboard** (`/`).
- Confirm: **Green `SAFE` banner**, **Green LED**, all 4 Ocean tiles showing real data (`> 80 cm`, clear visibility, `SAFE`, `ONLINE device001`).
- Say: *"Every state shows color, icon, and word. Escalation is immediate; stepping back down requires 3 continuous seconds of all-clear readings."*

### 0:50 – 1:15 · Optical Detection (`CAUTION` / `DANGER`)
- Have a teammate step into the webcam view.
- Point out the bounding box on **Hazard Radar**, the `CAMERA_RISK` tile, and the banner escalating (`CAUTION` or `DANGER` by proximity).

### 1:15 – 1:45 · Fog + Light-Independent Range Backup
- Cover the webcam with tracing paper ("fog").
- Expected: banner shifts to **amber `CAUTION` (dark text)** — *"Fog alone means slow down, not stop, so mine operations keep moving."*
- Keep the lens covered and move a hand/board to **≤ 30 cm** in front of the HC-SR04.
- Expected: immediate **red `DANGER`** banner + **Red LED + Buzzer**.
- Say: *"Even when the camera is blinded, the light-independent ultrasonic sensor immediately escalates to `DANGER`."*

### 1:45 – 2:10 · Emergency Stop & Resume (Admin)
- Click the red **`EMERGENCY STOP`** button (one click).
- Expected: retained `cmd/stop` `{"active": true}` goes out over Mosquitto; buzzer stays active until Resume.
- Click the dark **`RESUME`** button.
- Expected: retained `cmd/stop` `{"active": false}` clears the E-Stop latch; banner waits `3.0 s` before returning to `SAFE`.
- Show **`/alerts`** briefly to demonstrate real `ALT_CV_*` alert lifecycle (`Acknowledge` / `Resolve`).

### 2:10 – 2:45 · Fail-Safe Server Loss (`NO DATA` / `FAULT`)
- Stop the FastAPI backend process.
- Within **3 seconds**:
  - Dashboard flips to **grey `NO DATA`** (zero animation, `StatusBar` reads `Backend: OFFLINE | DB: Unknown`).
  - ESP8266 shows **Red LED without buzzer (`FAULT`)**.
- **With the backend still stopped**, move your hand within **≤ 30 cm** of the HC-SR04.
- Expected: **buzzer still sounds locally** on the ESP8266 because local sensing never waits on Wi-Fi or the server.

### 2:45 – 3:00 · Honest Limits & Wrap-Up
- Say: *"Known limits: thresholds are tabletop-scaled (`≤ 30 / ≤ 80 cm`), YOLOv8n (AGPL-3.0) is a general-purpose model not validated on real mine fog, and local LAN traffic is not TLS-encrypted. A production vehicle unit would replace ultrasonic with automotive radar, positioning, and V2V links, followed by field validation."*

---

## Fallback Plan (If Something Fails Live)

> **Rule:** Never pretend a simulation or replay is live hardware. Always label it clearly out loud and on screen (`SIMULATED`).

| Failure | Immediate Action | What to Tell Judges |
|---|---|---|
| **Webcam fails or permission denied** | Restart camera node with the recorded video loop: `python -m packages.cv_pipeline.main --source packages/cv_pipeline/test_benchmark.mp4` | *"Live webcam capture is unavailable here, so the camera node is replaying our recorded test video through real YOLOv8n inference. The HC-SR04 and safety loop remain live."* |
| **Mosquitto broker won't start** | Do **not** fake `cmd/stop` delivery. Show dashboard `503` fail-safe behavior: clicking E-Stop escalates `/safety/state` to `DANGER` (`EMERGENCY_STOP`) and Resume refuses to clear while broker delivery fails. | *"Our MQTT broker is down; notice the dashboard reports HTTP `503` rather than faking success, and keeps `EMERGENCY_STOP` latched fail-safe."* |
| **ESP8266 loses Wi-Fi or power** | If Wi-Fi drops, **continue demonstrating local `≤ 30 cm` buzzer + `FAULT` red LED** directly on the board — that actually proves offline safety! If the board itself fails, show the Dashboard + `/devices/device001` real API states (`NO DATA` when silent > 3 s). | *"The ESP8266 is offline from the broker, so the dashboard honestly switches to `NO DATA` / `CAUTION` (`RANGE_SENSOR_NO_DATA`) instead of staying green."* |
| **Backend crashes during Q&A** | Point straight to the grey **`NO DATA`** banner and `StatusBar` (`Backend: OFFLINE`). Use `/overview` for architecture walkthrough if needed. | *"Notice missing server connection immediately displays `NO DATA` with all animations stopped — never a stale `SAFE`."* |
