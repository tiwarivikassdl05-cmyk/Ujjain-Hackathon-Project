#!/bin/bash
set -e

# Make location-independent
PROJECT_ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
VENV_PYTHON="$PROJECT_ROOT/.venv/bin/python"
MAIN_SCRIPT="$PROJECT_ROOT/packages/simulator/main.py"

DEVICE="ESP_DEMO01"
echo "Starting End-to-End MineGuard AI Demonstration"
echo "------------------------------------------------------"
echo "Device: $DEVICE"
echo "Check the frontend dashboard to see these live updates."
echo "Project Root: $PROJECT_ROOT"
echo ""

echo "[1/3] Phase 1: CLEAR_SAFE operation (10 seconds)"
$VENV_PYTHON $MAIN_SCRIPT --device $DEVICE --scenario CLEAR_SAFE --continuous &
PID=$!
sleep 10
kill $PID || true

echo ""
echo "[2/3] Phase 2: VEHICLE_MEDIUM condition (10 seconds)"
echo "Expect CV risk to rise to CAUTION, and a WARNING alert to generate."
$VENV_PYTHON $MAIN_SCRIPT --device $DEVICE --scenario VEHICLE_MEDIUM --continuous &
PID=$!
sleep 10
kill $PID || true

echo ""
echo "[3/3] Phase 3: VEHICLE_CLOSE (5 seconds)"
echo "High risk detected! Expect DANGER risk state and CRITICAL state escalation."
$VENV_PYTHON $MAIN_SCRIPT --device $DEVICE --scenario VEHICLE_CLOSE --continuous &
PID=$!
sleep 5
kill $PID || true

echo ""
echo "Demo complete."
