#!/bin/bash
# MineGuard AI (SIH26007) - Stop Local Development Stack
echo "Stopping MineGuard AI processes..."

for pidfile in /tmp/mineguard_cv.pid /tmp/mineguard_backend.pid /tmp/mineguard_frontend.pid; do
    if [ -f "$pidfile" ]; then
        kill "$(cat "$pidfile")" 2>/dev/null || true
        rm -f "$pidfile"
    fi
done

pkill -f "packages.cv_pipeline.main" 2>/dev/null || true
pkill -f "uvicorn app.main:app" 2>/dev/null || true
pkill -f "vite" 2>/dev/null || true

echo "All MineGuard AI processes stopped."
