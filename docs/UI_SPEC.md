> [!WARNING]
> **PROJECT MIGRATION IN PROGRESS**
> This document was originally drafted for **SIH26008 ConveyorGuard**. 
> The project has been officially re-targeted to **SIH26007 MineGuard AI** (Safe and Efficient Operation of Mine Vehicles in Fog and Low Visibility Conditions).
> Much of the domain-specific conveyor belt terminology (vibration, belt slip, joint rupture) in this document is **DEPRECATED** and pending a rewrite. 
> Core infrastructure concepts (FastAPI, React, MQTT, Auth) remain valid.

# ConveyorGuard — Frontend / Dashboard UI Specification

> **Project:** SIH-ConveyorGuard | SIH26008
> **Document Version:** 1.0.0
> **Stack:** React 18 + Vite + TailwindCSS + Recharts + React Router v6

---

## 1. Tech Stack

| Component       | Library / Version  | Purpose                          |
|-----------------|--------------------|----------------------------------|
| Build tool      | Vite 5             | Fast dev server, HMR             |
| UI framework    | React 18           | Component-based UI               |
| Styling         | TailwindCSS 3      | Utility-first CSS                |
| Routing         | React Router 6     | SPA page routing                 |
| Charts          | Recharts 2         | Sensor time-series charts        |
| State mgmt      | Zustand            | Lightweight global state         |
| HTTP client     | Axios              | REST API calls                   |
| WebSocket       | Native browser WS  | Real-time telemetry              |
| Date/time       | date-fns           | Timestamp formatting             |
| Icons           | Lucide React       | Icon set                         |
| Notifications   | react-hot-toast    | Toast alerts                     |

---

## 2. Page Routes

| Route                         | Component           | Auth Required |
|-------------------------------|---------------------|---------------|
| /login                        | LoginPage           | No            |
| /                             | DashboardPage       | Yes           |
| /devices                      | DeviceListPage      | Yes           |
| /devices/:deviceId            | DeviceDetailPage    | Yes           |
| /devices/:deviceId/history    | HistoryPage         | Yes           |
| /alerts                       | AlertsPage          | Yes           |
| /settings                     | SettingsPage        | Yes (admin)   |
| *                             | NotFoundPage        | No            |

---

## 3. Layout

```
+--------------------------------------------------+
|  NAVBAR                                          |
|  [ConveyorGuard Logo]  [Devices] [Alerts] [User] |
+-------------------+------------------------------+
|                   |                              |
|   SIDEBAR         |    MAIN CONTENT AREA         |
|   Device List     |    (Route-based)             |
|   (quick status)  |                              |
|                   |                              |
+-------------------+------------------------------+
|  STATUS BAR: MQTT OK | DB OK | 2 Devices Online  |
+--------------------------------------------------+
```

---

## 4. DashboardPage (`/`)

**Purpose:** High-level overview of all devices.

### Components:
1. **DeviceSummaryGrid** — Card grid, one card per device
   - Device name + location
   - State badge (RUNNING/WARNING/CRITICAL/SHUTDOWN/OFFLINE)
   - Health score gauge (0-100)
   - Last seen timestamp
   - "View Details" link

2. **ActiveAlertsPanel** — Right column
   - Last 10 ACTIVE or ACKNOWLEDGED alerts (newest first)
   - Severity colour coding: YELLOW=WARNING, RED=CRITICAL, PURPLE=SHUTDOWN
   - Quick acknowledge button per alert

3. **SystemHealthBar** — Top banner
   - Count of: Total devices / Online / Devices in warning / Devices in critical

---

## 5. DeviceDetailPage (`/devices/:deviceId`)

**Purpose:** Real-time deep-dive into a single device.

### Sub-sections:

#### 5.1 Device Header
- Device name, ID, location, firmware version
- State badge
- Health score (large, colour-coded gauge)
- Emergency Stop button (RED, prominent, requires confirmation modal)
- Online/offline indicator with last-seen time

#### 5.2 Live Sensor Panels (4 cards)
Each shows current value + mini sparkline (last 60 seconds):
1. **Vibration** — RMS value + accel X/Y/Z mini bars
2. **Temperature** — Current °C + trend arrow (↑ ↓ →)
3. **Belt Speed** — Current m/s + nominal comparison
4. **Motor Current** — Current A + % of rated load

#### 5.3 Real-Time Charts (Recharts LineChart)
Time window selector: 1 min / 5 min / 15 min / 1 hour

- Chart 1: Vibration RMS over time (with WARNING/CRITICAL threshold lines)
- Chart 2: Temperature over time (with threshold lines)
- Chart 3: Belt Speed over time (with min/max threshold bands)
- Chart 4: Motor Current over time (with threshold lines)

All charts update in real-time via WebSocket (append new data point, trim left).

#### 5.4 AI Insights Panel
- Health Score trend (line chart, last 1 hour)
- Anomaly Score indicator (0-1 gauge)
- Joint Risk Index (0-1 gauge, with risk label: LOW/MEDIUM/HIGH/CRITICAL)
- Predicted failure time (if available; e.g. "Potential issue in ~3 hours")
- Contributing factors list

#### 5.5 Device Alerts Table
- Table of alerts for this device (last 50)
- Columns: Time | Severity | Type | Message | Status | Actions
- Actions: Acknowledge | Resolve (inline)

#### 5.6 Configuration Panel (collapsible, admin only)
- Editable threshold fields (pre-filled with current config)
- Save & Push button → calls PATCH /devices/:id/config

---

## 6. AlertsPage (`/alerts`)

**Purpose:** Cross-device alert management.

### Components:
1. **Filter Bar** — Device, Severity, Status, Date range
2. **AlertsTable** — Sortable, paginated
   - Columns: Time | Device | Severity | Type | Message | Status | Actions
   - Bulk acknowledge action
3. **Alert Statistics** — 24h summary (counts by severity)

---

## 7. HistoryPage (`/devices/:deviceId/history`)

**Purpose:** Historical sensor data exploration.

### Components:
1. **DateRange Picker** — Select from/to window
2. **Field Selector** — Checkboxes for which sensors to show
3. **Historical Chart** — Recharts with full selected window
4. **Download CSV button** — Calls GET /devices/:id/telemetry with appropriate range

---

## 8. SettingsPage (`/settings`) — Admin Only

1. **User Management** — List users, add user, change role
2. **System Config** — MQTT broker host/port display (read-only, set via env)
3. **AI Model Status** — Model version, last training date, retrain button

---

## 9. Emergency Stop Flow

```
Operator clicks [EMERGENCY STOP]
       |
       v
Confirmation Modal:
  "Are you sure? This will stop the conveyor belt."
  [Cancel]  [CONFIRM STOP]
       |
       v
POST /devices/:id/commands/emergency_stop
       |
       v
Toast notification: "Emergency stop command sent"
Device state card updates to SHUTDOWN (via WebSocket)
Red banner displayed on device detail page
Resume button appears (replaces Stop button)
```

---

## 10. WebSocket Real-Time Update Behaviour

On component mount for DeviceDetailPage:
1. Connect to `ws://localhost:8000/ws/live?token={jwt}`
2. On `TELEMETRY` event for this device_id:
   - Append data point to all 4 charts (trim to window)
   - Update sensor value cards
3. On `ALERT` event:
   - Show toast notification (severity-coloured)
   - Refresh alerts table
4. On `DEVICE_STATE` event:
   - Update state badge
   - If new_state == SHUTDOWN: show red emergency banner

---

## 11. Colour System

| State / Severity | Background  | Text    | Border  |
|------------------|-------------|---------|---------|
| RUNNING / NORMAL | green-100   | green-800| green-500|
| WARNING          | yellow-100  | yellow-800|yellow-500|
| CRITICAL         | red-100     | red-800 | red-500  |
| SHUTDOWN         | purple-100  | purple-800|purple-500|
| OFFLINE          | gray-100    | gray-600 | gray-400 |
| AI anomaly       | orange-100  | orange-800|orange-500|

---

## 12. Responsive Design

- Desktop-first (1280px+): full sidebar + multi-column grid
- Tablet (768-1279px): collapsible sidebar, 2-col grid
- Mobile (< 768px): UNKNOWN — REQUIRES CONFIRMATION if mobile support is required for demo

---

## 13. Build & Dev Commands

```bash
# Development
cd packages/frontend
npm install
npm run dev        # Vite dev server on :5173

# Production build
npm run build      # Output to dist/

# Environment variables (packages/frontend/.env)
VITE_API_BASE_URL=http://localhost:8000
VITE_WS_URL=ws://localhost:8000/ws/live
```
