# MineGuard AI (SIH26007) — Windows Setup & Handoff

Branch: `hackathon`  
Prepared from macOS (`arm64`) with Python 3.12.16, Node 22, and `yolov8n.pt` included.

> **Do not commit** `.env`, `config/passwd`, `packages/firmware/src/main/config.local.h`, or `*.db`. None of those files are inside `MineGuard-windows.zip`.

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

Confirm you are on `hackathon`.

---

## 3. Create Python 3.12 `.venv` and install dependencies

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install --upgrade pip
.\.venv\Scripts\pip.exe install -r packages\backend\requirements.txt -r packages\ai_service\requirements.txt -r packages\cv_pipeline\requirements.txt
```

Note: `yolov8n.pt` (6.2 MB) is already in the repo root; if missing, running the camera node once while online downloads it automatically.

---

## 4. Install frontend dependencies and verify build/tests

```powershell
cd packages\frontend
npm ci
npm run build
npm test
cd ..\..
```

---

## 5. Set up Mosquitto passwords and verify anonymous publish is refused

Run in PowerShell from the repo root (you will type each password directly into `mosquitto_passwd`; do not paste them into chat or commit `config\passwd`):

```powershell
mosquitto_passwd -c config\passwd backend
mosquitto_passwd config\passwd camera
mosquitto_passwd config\passwd vehicle
```

Start Mosquitto using the repo config (in its own PowerShell window):

```powershell
mosquitto -c config\mosquitto.conf -v
```

In a second PowerShell window, **verify anonymous publishing is refused**:

```powershell
mosquitto_pub -h localhost -p 1883 -t mineguard/device001/range -m x
```

Expected: refused (`Connection Refused: not authorised.`).

Also allow **TCP port 1883** inbound on your **Private** network in Windows Defender Firewall so the ESP8266 can connect over the phone hotspot/router.

---

## 6. Create root `.env` and seed a fresh database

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
MQTT_PASSWORD=<backend password you set in step 5>
CAMERA_MQTT_USERNAME=camera
CAMERA_MQTT_PASSWORD=<camera password you set in step 5>
MINEGUARD_USERNAME=admin
MINEGUARD_PASSWORD=<strong admin password>
```

Initialize and seed the database (delete any old `conveyorguard.db` first if switching between `alembic` and `seed_db.py` — running `alembic upgrade head` **before** `seed_db.py` avoids `table users already exists`):

```powershell
Remove-Item conveyorguard.db -ErrorAction SilentlyContinue
Push-Location packages\backend
..\..\.venv\Scripts\python.exe -m alembic upgrade head
Pop-Location
.\.venv\Scripts\python.exe scripts\seed_db.py
```

---

## 7. Run all automated tests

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
#define MQTT_PASS "<vehicle password you set in step 5>"
```

Compile with `arduino-cli` (no Rosetta issue on Windows x64):

```powershell
arduino-cli config init --overwrite
arduino-cli config add board_manager.additional_urls https://arduino.esp8266.com/stable/package_esp8266com_index.json
arduino-cli core update-index
arduino-cli core install esp8266:esp8266
arduino-cli lib install "PubSubClient" "ArduinoJson@6.21.5"
arduino-cli compile --fqbn esp8266:esp8266:nodemcuv2 packages\firmware\src\main
```

Fix only any compile errors without weakening safety rules. Then flash (`-p COMx` with your NodeMCU port from Device Manager):

```powershell
arduino-cli upload -p COMx --fqbn esp8266:esp8266:nodemcuv2 packages\firmware\src\main
```

---

## 9. Start the full stack

Ensure Mosquitto is running with `config\mosquitto.conf`, then run:

```powershell
.\start.ps1
```

Or run manually in separate windows:
- Backend (1 worker only!): `cd packages\backend && ..\..\.venv\Scripts\python.exe -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --workers 1`
- Camera node: `.\.venv\Scripts\python.exe -m packages.cv_pipeline.main`
- Frontend: `cd packages\frontend && npm run dev`

---

## 10. Status from Mac (what is tested vs. NOT TESTED)

### Tested & Passing on Mac
- `sync_alerts` resolves open `ALT_CV_*` alerts with `resolved_at` before adding a `CRITICAL` alert (`c89d726`).
- Python 3.12.16 `.venv` created with all `backend`, `ai_service`, and `cv_pipeline` requirements (`86` packages) + `yolov8n.pt` (6.2 MB, 80 classes).
- CV tests: **6 passed** (`test_cv_engine.py` + `test_detect_and_payload.py`).
- Backend tests: **77 passed, 9 skipped** (including `test_safety.py`, `test_health.py`, `test_config.py`, `test_commands.py`, `test_cv_danger_when_warning_exists`).
- Frontend build (`tsc && vite build`): **passed** (`dist/` built cleanly).
- Frontend tests (`vitest run`): **3 files, 7 tests passed** (including `SafetyBanner` `NO DATA` and `HazardRadar` `NO DATA` tests).
- Alembic migrations (`0001_initial_schema` -> `6b71f40b00be` -> `7acb0a1161b6`) + `scripts/seed_db.py` passed on a clean DB.
- Live backend `/health`, `/api/v1/health`, `/api/v1/auth/login`, `/api/v1/safety/state` (direct `:8000` and proxied via Vite `:5173`) returned `200`.
- Live camera node served MJPEG with JPEG header at `http://127.0.0.1:8001/video_feed` using `packages/cv_pipeline/test_benchmark.mp4` (`yolov8n.pt` inference ran cleanly).
- Vite proxy returned HTTP `500` in `0.013s` after killing the backend (so `SafetyBanner`, which polls every 1 s with 2 s timeout, flips to `NO DATA` within 3 s).
- Fail-safe E-Stop escalation confirmed: even when MQTT publish returned `503` (no broker), `GET /api/v1/safety/state` escalated to `DANGER` (`EMERGENCY_STOP`) and `/resume` did not clear it.

### NOT TESTED on Mac (verify tomorrow on Windows)
- **Mosquitto broker & authentication (`config/mosquitto.conf`, `config/acl`, `config/passwd`):** `brew` and `mosquitto` were not installed on this Mac. Anonymous publish refusal is **NOT TESTED**.
- **Emergency stop & resume over MQTT:** returned `503` without a running broker; end-to-end delivery to vehicle over `cmd/stop` is **NOT TESTED**.
- **Live Mac webcam capture:** macOS denied camera authorization (`OpenCV: not authorized to capture video (status 0)`), so webcam `0` with a live person was **NOT TESTED**. Only `test_benchmark.mp4` was tested (`objs=[]`).
- **Live visual browser check of the React dashboard** (login UI, banner transition to `NO DATA` on backend kill, clicking Emergency Stop / Resume buttons): **NOT TESTED**.
- **Firmware compile (`arduino-cli compile` for `esp8266:esp8266:nodemcuv2`):** failed on Apple Silicon without Rosetta 2 (`bad CPU type in executable` because `esp8266:esp8266@3.1.2` ships `x86_64` `python3` and `xtensa-lx106-elf-g++`). **NOT COMPILED.**
- **ESP8266 flashing, HC-SR04 wiring, LEDs, buzzer, and 7-step hardware acceptance demo:** **NOT TESTED.**
- **`scripts/start_all.sh` on pre-existing un-migrated DB:** fails on `alembic upgrade head` with `table users already exists` if `seed_db.py` created the DB first. Workaround: delete `conveyorguard.db` before running `alembic upgrade head` then `seed_db.py`.
