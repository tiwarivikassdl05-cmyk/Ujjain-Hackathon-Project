> [!WARNING]
> **PROJECT MIGRATION IN PROGRESS**
> This document was originally drafted for **SIH26008 ConveyorGuard**. 
> The project has been officially re-targeted to **SIH26007 MineGuard AI** (Safe and Efficient Operation of Mine Vehicles in Fog and Low Visibility Conditions).
> Much of the domain-specific conveyor belt terminology (vibration, belt slip, joint rupture) in this document is **DEPRECATED** and pending a rewrite. 
> Core infrastructure concepts (FastAPI, React, MQTT, Auth) remain valid.

# ConveyorGuard — Hardware Specification

> **Project:** SIH-ConveyorGuard | SIH26008
> **Document Version:** 0.1.0-DRAFT
> **Status:** INCOMPLETE — TO BE FILLED BY HARDWARE TEAM
>
> This document is the required companion to HARDWARE_SOFTWARE_CONTRACT.md Zone A.
> All items marked UNKNOWN or TODO must be confirmed before Phase P10 (ESP8266 Integration)
> can begin. No firmware pin assignments or sensor drivers will be written until
> this document is marked COMPLETE and approved by the CTO.

---

## COMPLETION STATUS

> **Reclassified 2026-09-04.** Items classified by when they block work:
> - **P10 BLOCKING** = must be confirmed before any firmware file is written (P10 gate)
> - **IMPORTANT FOR MVP** = needed before the demo for quality/accuracy; does NOT block P0-P9 software
> - **POST-MVP** = nice-to-have; does not affect demo quality or judge evaluation

| Section                      | Classification      | Status | Owner                         |
|------------------------------|---------------------|--------|-------------------------------|
| H.1 MCU Board variant        | **P10 BLOCKING**    | TODO   | Hardware team                 |
| H.2 Sensor BOM (all sensors) | **P10 BLOCKING**    | TODO   | Hardware team                 |
| H.3 Pin Assignment Table     | **P10 BLOCKING**    | TODO   | Hardware team                 |
| H.4 Wiring Diagram           | IMPORTANT FOR MVP   | TODO   | Hardware team                 |
| H.5 Power Supply             | IMPORTANT FOR MVP   | TODO   | Hardware team                 |
| H.6 Emergency Stop Circuit   | **P10 BLOCKING**    | TODO   | Hardware team                 |
| H.7 Network Config (SSID/IP) | **P10 BLOCKING**    | TODO   | Hardware team                 |
| H.8 Baseline Measurements    | IMPORTANT FOR MVP   | TODO   | Hardware team (post-assembly) |
| H.9 Environmental Ratings    | POST-MVP            | TODO   | Hardware team                 |

### What Does NOT Block Software Development (P0 through P9)

ALL items in H.1-H.9 are hardware-only concerns.
The Python simulator replaces the real ESP8266 for every software phase.
**Nothing in HARDWARE_SPEC.md blocks starting P0 today.**

Additionally, domain unknowns S-001 (belt length), S-002 (nominal speed), S-003 (motor rating)
do not block P0-P9. The AI service runs with joint features DISABLED by default.
When these values are confirmed, setting environment variables activates joint analysis
with zero code changes.

### What Blocks P10 (Firmware / Real Hardware Integration)

These five items must be COMPLETE and CTO-approved before any firmware file is written:
1. **H.1** — Board variant → needed for `platformio.ini` board configuration
2. **H.2** — All sensor models + interfaces → needed for driver library selection
3. **H.3** — All GPIO pin assignments → needed for `config.h`
4. **H.6** — Relay type (NO/NC), coil voltage, GPIO pin → needed for emergency stop logic
5. **H.7** — Wi-Fi SSID + MQTT broker IP → needed for `config.h`

### What Is Needed For Demo Quality (Does Not Block P10 Start)

These improve demo reliability and AI accuracy but can be done in parallel with P10:
- **H.4** Wiring diagram → reproducibility; judge Q&A readiness
- **H.5** Power supply design → demo stability
- **H.8** Baseline measurements → real threshold calibration; AI model quality
- **S-001/S-002/S-003** → activates joint frequency analysis and load-factor features

---

## H.1 Microcontroller Board

| Field                  | Confirmed Value | Notes                 |
|------------------------|-----------------|-----------------------|
| MCU family             | ESP8266         | Confirmed by team     |
| Specific board variant | TODO            | e.g. NodeMCU v2, v3  |
| Flash size             | TODO            | e.g. 4 MB            |
| RAM                    | TODO            | e.g. 80 KB           |
| Operating voltage      | TODO            | 3.3V or 5V tolerant? |
| Number of GPIO pins    | TODO            |                       |
| Number of ADC pins     | TODO            | ESP8266 has 1 by default |
| Arduino IDE board name | TODO            | For platformio.ini    |

---

## H.2 Sensor Bill of Materials (BOM)

Fill one row per sensor. Add rows for any additional sensors not listed.

### Vibration Sensor
| Field             | Confirmed Value | Notes                    |
|-------------------|-----------------|--------------------------|
| Sensor model      | TODO            | e.g. MPU-6050, ADXL345   |
| Measurement axes  | TODO            | e.g. 3-axis accelerometer|
| Communication     | TODO            | e.g. I2C, SPI, analog    |
| Operating voltage | TODO            |                          |
| Mounting location | TODO            | e.g. conveyor frame, idler |
| Quantity          | TODO            | per belt segment          |

### Temperature Sensor
| Field             | Confirmed Value | Notes                    |
|-------------------|-----------------|--------------------------|
| Sensor model      | TODO            | e.g. DS18B20, NTC, RTD   |
| Measurement range | TODO            | e.g. -10 to 125°C        |
| Communication     | TODO            | e.g. 1-Wire, I2C, analog |
| Operating voltage | TODO            |                          |
| Mounting location | TODO            | e.g. motor bearing, pulley |
| Quantity          | TODO            |                          |

### Belt Speed Sensor
| Field             | Confirmed Value | Notes                    |
|-------------------|-----------------|--------------------------|
| Sensor model      | TODO            | e.g. Hall effect, IR, encoder |
| Measurement method| TODO            | e.g. pulses per rev, pulse counting |
| Communication     | TODO            | e.g. digital interrupt   |
| Operating voltage | TODO            |                          |
| Mounting location | TODO            | e.g. drive pulley        |
| Pulley circumference (m) | TODO   | Required for m/s calc    |
| Pulses per revolution | TODO      | Required for m/s calc    |

### Motor Current Sensor
| Field             | Confirmed Value | Notes                    |
|-------------------|-----------------|--------------------------|
| Sensor model      | TODO            | e.g. ACS712, INA219, CT  |
| Measurement range | TODO            | e.g. 0-30A               |
| Communication     | TODO            | e.g. analog, I2C         |
| Operating voltage | TODO            |                          |
| Motor rated current (A) | TODO   | Required for load factor  |

### Additional Sensors (if any)
| Capability        | Sensor Model | Measurement | Interface | Notes |
|-------------------|--------------|-------------|-----------|-------|
| TODO              | TODO         | TODO        | TODO      | TODO  |

### External ADC (if required)
| Field             | Confirmed Value | Notes                    |
|-------------------|-----------------|--------------------------|
| ADC model         | TODO            | e.g. ADS1115, MCP3208    |
| Number of channels| TODO            |                          |
| Communication     | TODO            |                          |
| Required?         | TODO            | Only if > 1 analog sensor|

---

## H.3 Pin Assignment Table

> To be filled AFTER sensor selection is confirmed.
> Do NOT fill this section with guesses.

| ESP8266 Pin | GPIO # | Connected To | Direction | Notes |
|-------------|--------|--------------|-----------|-------|
| D5 (GPIO14) | 14 | Green LED | Output | Indicator SAFE |
| D6 (GPIO12) | 12 | Yellow LED | Output | Indicator CAUTION |
| D7 (GPIO13) | 13 | Red LED | Output | Indicator DANGER / Fault |
| D2 (GPIO4) | 4 | Buzzer | Output | Audible alarm for DANGER (safe pin) |
|-------------|--------|------------------------|-----------|----------------|
| TODO        | TODO   | TODO (sensor/relay)    | TODO      | TODO           |

---

## H.4 Wiring Diagram

> Attach or link to a wiring schematic or Fritzing diagram here.
> Must show all components, power rails, pull-up/pull-down resistors, and decoupling caps.

**Diagram:** TODO — attach `hardware/wiring_diagram.png` or Fritzing `.fzz` file

---

## H.5 Power Supply

| Field                      | Confirmed Value | Notes                 |
|----------------------------|-----------------|-----------------------|
| Input voltage              | TODO            | e.g. 5V USB, 12V DC  |
| ESP8266 supply             | TODO            | 3.3V regulated?       |
| Sensor supply voltage(s)   | TODO            |                       |
| Current budget (total, mA) | TODO            |                       |
| Power source in demo       | TODO            | USB / battery / mains |

---

## H.6 Emergency Stop Circuit

| Field                      | Confirmed Value | Notes                       |
|----------------------------|-----------------|-----------------------------|
| Relay module model         | TODO            |                             |
| Relay type                 | TODO            | NO (normally open) / NC?    |
| Relay coil voltage         | TODO            | 3.3V / 5V?                  |
| Relay GPIO pin             | TODO            | Which ESP8266 pin drives it  |
| Motor circuit rating       | TODO            | Voltage / current to break  |
| Flyback diode present?     | TODO            | Required for inductive loads|
| Manual reset switch?       | TODO            | Physical reset in addition to remote? |
| PLC integration required?  | TODO            | Interface type if yes        |

---

## H.7 Network Configuration

| Field                      | Confirmed Value | Notes                       |
|----------------------------|-----------------|-----------------------------|
| Wi-Fi SSID                 | TODO            | For firmware config.h       |
| Wi-Fi password             | TODO            | NOT stored in git; env only |
| Wi-Fi frequency band       | TODO            | 2.4 GHz (ESP8266 only)      |
| MQTT broker host/IP        | TODO            | Laptop IP on LAN?           |
| MQTT port                  | 1883            | Plain TCP (confirmed)       |
| MQTT authentication        | TODO            | Anonymous for prototype?    |
| Expected Wi-Fi range       | TODO            | Metres from router to device|

---

## H.8 Baseline Measurements (Post-Assembly Calibration)

> To be filled after hardware is assembled and running on real conveyor.
> These values replace the software placeholders in Zone A §A.4.

| Sensor        | Baseline Mean | Baseline Std Dev | Measured At  |
|---------------|---------------|------------------|--------------|
| Vibration RMS | TODO g        | TODO g           | Normal load  |
| Temperature   | TODO °C       | TODO °C          | Ambient      |
| Belt speed    | TODO m/s      | TODO m/s         | Nominal load |
| Motor current | TODO A        | TODO A           | Normal load  |

| Threshold     | Confirmed Warning | Confirmed Critical | Rationale    |
|---------------|-------------------|--------------------|--------------|
| Vibration RMS | TODO g            | TODO g             | TODO         |
| Temperature   | TODO °C           | TODO °C            | TODO         |
| Belt speed low| TODO m/s          | TODO m/s           | TODO         |
| Motor current | TODO A            | TODO A             | TODO         |

**Belt geometry** (required for joint interval calculation):
| Field                  | Confirmed Value | Notes                        |
|------------------------|-----------------|------------------------------|
| Total belt length (m)  | TODO            | Required for AI joint analysis|
| Belt width (mm)        | TODO            |                              |
| Nominal belt speed m/s | TODO            |                              |
| Number of joints/splices | TODO          |                              |
| Joint type             | TODO            | Mechanical / vulcanised      |

---

## H.9 Environmental Ratings

| Field                  | Confirmed Value | Notes                        |
|------------------------|-----------------|------------------------------|
| Required IP rating     | TODO            | e.g. IP65 for dusty environ. |
| Operating temp range   | TODO            | e.g. 0–60°C ambient          |
| Vibration tolerance    | TODO            | Of enclosure/mounting        |
| Demo environment       | TODO            | Lab / mine site / simulated  |

---

## Approval

| Role            | Name | Signature | Date |
|-----------------|------|-----------|------|
| Hardware Lead   | TODO | TODO      | TODO |
| CTO / Architect | TODO | TODO      | TODO |

Once all TODO items are resolved and this document is approved, Phase P10
(Real ESP8266 Integration) may begin.
