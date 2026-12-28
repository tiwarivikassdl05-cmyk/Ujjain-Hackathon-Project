# MineGuard AI (SIH26007) — Windows Setup & Test Checklist

Branch: **`ui-corbel-style`** (branched from `ui-redesign`, which branched from `hackathon`; **not merged into `hackathon`**)  
Prepared from macOS (`arm64`) with Python 3.12.16, Node 22, bundled local `Urbanist` fonts, and `yolov8n.pt` included.

> **Do not commit or share** `.env`, `config/passwd`, `packages/firmware/src/main/config.local.h`, `*.db`, `*.db-shm`, `*.db-wal`, or `design-refs/`. None of those files are inside `MineGuard-windows.zip`.

Also read [DEMO_SCRIPT.md](DEMO_SCRIPT.md) before rehearsing with judges.

---

## 1. Prerequisites on Windows

1. **Python 3.12** (check "Add python.exe to PATH")
2. **Node.js 20+ / npm**
3. **Eclipse Mosquitto** (default install: `C:\Program Files\mosquitto\`, add to `PATH`)
4. **Arduino IDE** or **arduino-cli** (with `esp8266:esp8266` board core, `PubSubClient` 2.8+, `ArduinoJson` 6.x)
5. **USB driver** for your NodeMCU (CP2102 or CH340, depending on the board)

---

## 2. Extract and check Git branch

Extract `MineGuard-windows.zip` into a folder (e.g. `C:\MineGuard-AI`), then open PowerShell inside that folder:

```powershell
git status
git branch
```

Confirm you are on **`ui-corbel-style`**.

---

## 3. Create Python 3.12 `.venv` and install dependencies

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install --upgrade pip
.\.venv\Scripts\pip.exe install -r packages\backend\requirements.txt -r packages\ai_service\requirements.txt -r packages\cv_pipeline\requirements.txt
```

`yolov8n.pt` (6.2 MB) is already in the repo root.

---

## 4. Install frontend dependencies and verify build/tests

```powershell
cd packages\frontend
npm ci
npm run build
npm test
cd ..\..
```

All fonts (`Urbanist`, `IBM Plex Sans`, `JetBrains Mono`) are bundled locally — no internet access is required while the demo runs.

---

## 5. Set up Mosquitto passwords and ACL

Run in PowerShell from the repo root (type each password directly into `mosquitto_passwd`; do not paste them into chat or commit `config\passwd`):

```powershell
mosquitto_passwd -c config\passwd backend
mosquitto_passwd config\passwd camera
mosquitto_passwd config\passwd vehicle
```

Start Mosquitto using the repo config (in its own PowerShell window):

```powershell
mosquitto -c config\mosquitto.conf -v
```

Verify **anonymous publishing is refused** (in a second PowerShell window):

```powershell
mosquitto_pub -h localhost -p 1883 -t mineguard/device001/range -m x
```

Expected: refused (`Connection Refused: not authorised.`).

Allow **TCP port 1883** inbound on your **Private** network in Windows Defender Firewall so the ESP8266 can reach the broker.

---

## 6. Create root `.env` and initialize database

Generate a secret key:

```powershell
.\.venv\Scripts\python.exe -c "import secrets; print(secrets.token_hex(32))"
```

Create `.env` in the repo root (never commit it):

```ini
JWT_SECRET_KEY=<paste generated 64-char hex>
DATABASE_URL=sqlite:///./conveyorguard.db
MQTT_HOST=localhost
MQTT_PORT=1883
MQTT_USERNAME=backend
MQTT_PASSWORD=<backend password from step 5>
CAMERA_MQTT_USERNAME=camera
CAMERA_MQTT_PASSWORD=<camera password from step 5>
MINEGUARD_USERNAME=admin
MINEGUARD_PASSWORD=<strong admin password>
```

Initialize and seed a clean database:

```powershell
Remove-Item conveyorguard.db -ErrorAction SilentlyContinue
Push-Location packages\backend
..\..\.venv\Scripts\python.exe -m alembic upgrade head
Pop-Location
.\.venv\Scripts\python.exe scripts\seed_db.py
```

*(Note: `scripts/start_all.sh` on macOS/Linux/WSL was fixed to detect legacy un-versioned DBs and run `alembic stamp head` without wiping existing rows.)*

---

## 7. Run automated backend & CV tests

```powershell
$env:JWT_SECRET_KEY="test-secret-0123456789012345678901234567"
.\.venv\Scripts\python.exe -m pytest packages\cv_pipeline\tests -q
Push-Location packages\backend
..\..\.venv\Scripts\python.exe -m pytest -q
Pop-Location
```

---

## 8. Compile and flash ESP8266 firmware (`main.ino`)

Copy `packages\firmware\src\main\config.local.h.example` to `packages\firmware\src\main\config.local.h` (git-ignored) and fill in:

```cpp
#define WIFI_SSID "<hotspot/router SSID>"
#define WIFI_PASSWORD "<hotspot/router password>"
#define MQTT_HOST "<Windows laptop IPv4 from ipconfig>"
#define MQTT_PORT 1883
#define DEVICE_ID "device001"
#define MQTT_USER "vehicle"
#define MQTT_PASS "<vehicle password from step 5>"
```

Compile and upload with `arduino-cli`:

```powershell
arduino-cli config init --overwrite
arduino-cli config add board_manager.additional_urls https://arduino.esp8266.com/stable/package_esp8266com_index.json
arduino-cli core update-index
arduino-cli core install esp8266:esp8266
arduino-cli lib install "PubSubClient" "ArduinoJson@6.21.5"
arduino-cli compile --fqbn esp8266:esp8266:nodemcuv2 packages\firmware\src\main
arduino-cli upload -p COMx --fqbn esp8266:esp8266:nodemcuv2 packages\firmware\src\main
```

Fix only compile errors without weakening any safety rule.

---

## 9. Start the full stack

Ensure Mosquitto is running with `config\mosquitto.conf`, then run:

```powershell
.\start.ps1
```

Or run manually in separate PowerShell windows:
- **Backend (1 worker only):** `cd packages\backend && ..\..\.venv\Scripts\python.exe -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --workers 1`
- **Camera node:** `.\.venv\Scripts\python.exe -m packages.cv_pipeline.main`
- **Frontend:** `cd packages\frontend && npm run dev`

---

## 10. Windows Test Checklist (mark PASS only after seeing real output)

| # | Check | Command / Action | Status | Notes / Real Output |
|---|---|---|---|---|
| 1 | Mosquitto starts with auth + ACL | `mosquitto -c config\mosquitto.conf -v` | `NOT TESTED` | |
| 2 | Anonymous publish refused | `mosquitto_pub -h localhost -p 1883 -t mineguard/device001/range -m x` | `NOT TESTED` | |
| 3 | ACL enforces per-role topics | Verify `camera` only writes `cv-telemetry`, `vehicle` only writes `range` & reads `cmd/#` | `NOT TESTED` | |
| 4 | Emergency Stop on `cmd/stop` | Click **Emergency Stop** → confirm `mosquitto_sub -t mineguard/device001/cmd/stop` receives `{"active": true}` retained & HTTP `200` | `NOT TESTED` | |
| 5 | Resume on `cmd/stop` | Click **Resume** → confirm `{"active": false}` retained, HTTP `200`, returns to `SAFE` after `3.0 s` | `NOT TESTED` | |
| 6 | Live webcam + YOLOv8n | `python -m packages.cv_pipeline.main` → open `http://localhost:8001/video_feed` with person in frame | `NOT TESTED` | |
| 7 | ESP8266 compile | `arduino-cli compile --fqbn esp8266:esp8266:nodemcuv2 packages\firmware\src\main` | `NOT TESTED` | |
| 8 | ESP8266 flash + Wi-Fi/MQTT connect | `arduino-cli upload -p COMx ...` + Serial Monitor `115200` | `NOT TESTED` | |
| 9 | HC-SR04 range sensor | Hand at `20 cm`, `50 cm`, `> 80 cm` → check `range` payload & dashboard discrete zone | `NOT TESTED` | |
| 10 | Green / Yellow / Red LEDs | Verify `D2` (Green), `D6` (Yellow), `D7` (Red) match `SAFE` / `CAUTION` / `DANGER` / `FAULT` | `NOT TESTED` | |
| 11 | Buzzer (`D5`) | Sounds on `DANGER` (`≤ 30 cm`, close object, E-Stop) and **silent** on `FAULT` (server down) | `NOT TESTED` | |
| 12 | Full 7-step acceptance demo | Clear → person → tracing paper fog → fog + `≤ 30 cm` → E-Stop → kill backend (`FAULT` / `NO DATA`) → offline `≤ 30 cm` buzzer | `NOT TESTED` | |

---

## 11. Status Verified on macOS (`ui-corbel-style`)

### Verified Passing (Real Output)
- **Frontend tests (`vitest run`):** `7 passed (7)`, `25 passed (25)` (includes `SafetyBanner` exact hex/dark-text checks, `StatusBar`, `DeviceDetailPage` monotonic staleness timer & clock-skew tests, `LandingPage`, `DashboardControls`, `DashboardPage`, `App`).
- **Frontend build (`tsc && vite build`):** passed (`✓ built in 1.68s`); local `Urbanist`, `IBM Plex Sans`, and `JetBrains Mono` `.woff2` files bundled; zero external CDN font links.
- **CV tests (`pytest packages/cv_pipeline/`):** `6 passed`.
- **Backend tests (`pytest`):** `77 passed, 9 skipped`.
- **Safe DB migration (`scripts/start_all.sh`):** verified fresh DB (`7acb0a1161b6`), legacy un-versioned seeded DB (`alembic stamp head`, sentinel row preserved), and versioned re-run.
- **Real-backend UI audit** (live `uvicorn --workers 1` + Vite proxy `:5173`): checked `/overview`, `/login`, `/`, `/devices/device001`, `/alerts`, real `/health`, `/safety/state`, E-Stop/Resume `503` fail-safe latch without Mosquitto, and `NO DATA` / `Backend: OFFLINE` after killing backend.
- **Camera node replay (`test_benchmark.mp4`):** served MJPEG at `http://127.0.0.1:8001/video_feed` with YOLOv8n inference.

### Still NOT TESTED on macOS
- Mosquitto broker, `config/passwd`, `config/acl`, and anonymous publish refusal (not installed on this Mac).
- Live MQTT `cv-telemetry`, `range`, `cmd/risk`, and retained `cmd/stop` delivery (`200` path for E-Stop/Resume).
- Live webcam (`0`) capture (`OpenCV: not authorized to capture video (status 0)`).
- ESP8266 `main.ino` compile (`esp8266:esp8266@3.1.2` ships `x86_64` tools, no Rosetta 2 on this Mac).
- ESP8266 flashing, Wi-Fi/MQTT link, HC-SR04 wiring, LEDs, buzzer, and physical 7-step bench demo.
