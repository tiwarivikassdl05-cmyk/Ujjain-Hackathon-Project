# MineGuard ESP8266 Firmware

## Overview

This firmware implements the **operator warning** side of the MineGuard AI pipeline:
- Connects to Wi‑Fi and an MQTT broker.
- Subscribes to `mineguard/{DEVICE_ID}/cmd/risk`.
- Parses the `risk_state` field (`SAFE`, `CAUTION`, `DANGER`).
- Drives three LEDs (green/yellow/red) and a buzzer to indicate the risk level.
- Includes fail‑safe behavior: if the MQTT connection is lost the red LED stays on and the buzzer is silent.

## Hardware Requirements

- NodeMCU (ESP8266) development board.
- Three LEDs + current‑limiting resistors (220 Ω recommended).
- One piezo buzzer.
- Breadboard / jumper wires.
- Power via USB (3.3 V regulator on the board).

## Pin Mapping (must match `docs/HARDWARE_SPEC.md`)

| Function   | ESP8266 Pin | GPIO # |
|------------|--------------|--------|
| Green LED  | D5           | 14 |
| Yellow LED | D6           | 12 |
| Red LED    | D7           | 13 |
| Buzzer     | D8           | 15 |

## Software Requirements

- Arduino IDE **or** PlatformIO.
- ESP8266 board support installed.
- Arduino libraries:
  - `ESP8266WiFi`
  - `PubSubClient`
  - `ArduinoJson`

## Configuration

Edit `packages/firmware/src/config.h` to set the following constants (avoid committing real secrets):
- `WIFI_SSID` / `WIFI_PASSWORD`
- `MQTT_HOST` / `MQTT_PORT`
- `DEVICE_ID`
- GPIO pin numbers (if you change the wiring).

## Building & Flashing

### Arduino IDE
1. Install the **ESP8266** board package (Tools → Board → Boards Manager → "esp8266 by ESP8266 Community").
2. Select **NodeMCU 1.0 (ESP-12E Module)**.
3. Open `packages/firmware/src/main.ino`.
4. Verify → Upload.

### PlatformIO (recommended for CI)
```bash
cd packages/firmware
pio run -t upload
```
Make sure `platformio.ini` is configured for the correct board (e.g., `board = nodemcuv2`).

## Runtime Behavior

- On power‑up the device attempts to connect to Wi‑Fi, then the MQTT broker.
- When connected it subscribes to `mineguard/<DEVICE_ID>/cmd/risk`.
- Received payloads must be JSON, e.g. `{"risk_state":"CAUTION"}`.
- LED/buzzer actions:
  - **SAFE** – green LED on.
  - **CAUTION** – yellow LED on.
  - **DANGER** – red LED on + periodic buzzer beep.
  - **Fault** (lost MQTT) – red LED on, buzzer silent.
- Serial output provides diagnostic logs for debugging.

## Testing Without Hardware

Use the optional helper script `scripts/publish_risk.py` to publish test messages to the command topic.
```bash
python scripts/publish_risk.py SAFE
python scripts/publish_risk.py CAUTION
python scripts/publish_risk.py DANGER
```
Ensure the MQTT broker is running and the `DEVICE_ID` matches the firmware configuration.

---

*This firmware is intentionally minimal, focusing only on the risk‑state alerting required for the SIH26007 demo. It does not implement any safety‑critical shutdown logic.*
