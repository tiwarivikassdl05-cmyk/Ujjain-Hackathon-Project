#!/bin/bash
# ConveyorGuard - Stop Local Development Stack
echo "Stopping ConveyorGuard processes..."

if [ -f /tmp/conveyorguard_backend.pid ]; then
    kill $(cat /tmp/conveyorguard_backend.pid) 2>/dev/null || true
    rm /tmp/conveyorguard_backend.pid
fi

if [ -f /tmp/conveyorguard_frontend.pid ]; then
    kill $(cat /tmp/conveyorguard_frontend.pid) 2>/dev/null || true
    rm /tmp/conveyorguard_frontend.pid
fi

pkill -f "uvicorn app.main:app" 2>/dev/null || true
pkill -f "vite" 2>/dev/null || true

echo "All ConveyorGuard processes stopped."
