#!/bin/bash
# MineGuard AI (SIH26007) - Local Development Stack Launcher
set -e

PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$PROJECT_ROOT"

echo "=== Starting MineGuard AI (SIH26007) ==="

# Check virtualenv
if [ -d ".venv" ]; then
    PYTHON="$PROJECT_ROOT/.venv/bin/python"
else
    PYTHON="python3"
fi

# Run Database Migrations safely (never delete or wipe existing data!)
echo "[1/5] Preparing database migrations..."
DB_STATUS="$("$PYTHON" -c '
import os, sqlite3
db = os.path.join(os.getcwd(), "conveyorguard.db")
if not os.path.exists(db):
    print("fresh")
else:
    conn = sqlite3.connect(db)
    tables = {r[0] for r in conn.execute("SELECT name FROM sqlite_master WHERE type=\"table\"").fetchall()}
    conn.close()
    if "alembic_version" in tables:
        print("versioned")
    elif "users" in tables and "cv_telemetry_readings" in tables:
        print("legacy_stamp_head")
    elif "users" in tables:
        print("legacy_unknown")
    else:
        print("fresh")
')"
echo "    DB state: $DB_STATUS"

cd "$PROJECT_ROOT/packages/backend"
if [ "$DB_STATUS" = "legacy_stamp_head" ]; then
    echo "    Stamping existing un-versioned schema at head (preserving all data)..."
    "$PYTHON" -m alembic stamp head
elif [ "$DB_STATUS" = "legacy_unknown" ]; then
    echo "    ERROR: Existing DB has partial tables without alembic_version. Back up conveyorguard.db and inspect manually (refusing to wipe data)."
    exit 1
fi
"$PYTHON" -m alembic upgrade head
cd "$PROJECT_ROOT"

# Seed admin user and device001 (reads MINEGUARD_USERNAME / MINEGUARD_PASSWORD from .env)
echo "[2/5] Seeding database..."
"$PYTHON" scripts/seed_db.py

# Start Camera Node (YOLOv8n -> MQTT cv-telemetry + MJPEG :8001)
echo "[3/5] Starting camera node..."
"$PYTHON" -m packages.cv_pipeline.main &
CV_PID=$!
echo $CV_PID > /tmp/mineguard_cv.pid

# Start Backend (single worker; embedded MQTT consumer + 1 s safety loop)
echo "[4/5] Starting FastAPI backend on :8000..."
(cd "$PROJECT_ROOT/packages/backend" && "$PYTHON" -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --workers 1) &
BACKEND_PID=$!
echo $BACKEND_PID > /tmp/mineguard_backend.pid

# Start Frontend
echo "[5/5] Starting React / Vite frontend on :5173..."
(cd "$PROJECT_ROOT/packages/frontend" && npm run dev) &
FRONTEND_PID=$!
echo $FRONTEND_PID > /tmp/mineguard_frontend.pid

echo "=== MineGuard AI (SIH26007) started ==="
echo "Overview: http://localhost:5173/overview"
echo "Dashboard: http://localhost:5173"
echo "Backend:  http://localhost:8000 (Swagger: http://localhost:8000/docs)"
echo "Camera:   http://localhost:8001/video_feed"
echo "Sign in with MINEGUARD_USERNAME and MINEGUARD_PASSWORD from .env"
