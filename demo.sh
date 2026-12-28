#!/usr/bin/env bash
set -e
# Cleanup on SIGINT
trap 'kill $BACKEND_PID $ADAPTER_PID $SIM_PID 2>/dev/null || true' SIGINT

# Ensure Mosquitto broker is running (assumed to be installed locally)
if command -v mosquitto > /dev/null; then
  if ! pgrep -x mosquitto > /dev/null; then
    echo "Starting Mosquitto broker with config/mosquitto.conf..."
    mosquitto -d -c config/mosquitto.conf
  fi
else
  echo "Mosquitto not installed; please ensure an MQTT broker is running."
fi

# Start backend server
echo "Starting backend..."
# Kill any existing backend on port 8000 to avoid address in use
pkill -f "uvicorn.*8000" || true
PYTHONPATH=$(pwd)/packages/backend .venv/bin/uvicorn app.main:app --host 0.0.0.0 --port 8000 &
BACKEND_PID=$!
# Wait for backend to start
default_sleep=3
sleep $default_sleep
# Obtain auth token (admin credentials)
TOKEN=$(.venv/bin/python - <<'PYEOF'
import os, json, urllib.request, sys
url = 'http://localhost:8000/api/v1/auth/login'
payload = json.dumps({
    'username': os.getenv('MINEGUARD_USERNAME', 'admin'),
    'password': os.getenv('MINEGUARD_PASSWORD', 'admin123')
}).encode()
req = urllib.request.Request(url, data=payload, headers={'Content-Type': 'application/json'})
with urllib.request.urlopen(req) as resp:
    data = json.load(resp)
    print(data.get('access_token', ''))
PYEOF
)
# Register demo device if not exists
curl -s -X POST -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" -d '{"device_id":"DEMO_MINEGUARD_01","name":"Demo Device","location":"Lab"}' http://localhost:8000/api/v1/devices >/dev/null || true

# Start device adapter
echo "Starting device adapter..."
.venv/bin/python -m packages.device_adapter.adapter &
ADAPTER_PID=$!

# Start deterministic simulator demo
echo "Starting simulator demo..."
.venv/bin/python -m packages.simulator.main --demo &
SIM_PID=$!

# Open the frontend dashboard in the default browser
if command -v open > /dev/null; then
  open http://localhost:3000
elif command -v xdg-open > /dev/null; then
  xdg-open http://localhost:3000
else
  echo "Please open http://localhost:3000 in your browser"
fi

# Wait for background processes (keep script running until any exits)
wait $BACKEND_PID $ADAPTER_PID $SIM_PID
