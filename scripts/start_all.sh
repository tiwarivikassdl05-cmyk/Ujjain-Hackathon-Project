#!/bin/bash
# ConveyorGuard - Local Development Stack Launcher
set -e

PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$PROJECT_ROOT"

echo "=== Starting ConveyorGuard Local Environment ==="

# Check virtualenv
if [ -d ".venv" ]; then
    PYTHON="$PROJECT_ROOT/.venv/bin/python"
else
    PYTHON="python3"
fi

# Run Database Migrations
echo "[1/4] Running DB migrations..."
cd "$PROJECT_ROOT/packages/backend"
"$PYTHON" -m alembic upgrade head
cd "$PROJECT_ROOT"

# Seed default user and demo device
echo "[2/4] Seeding database..."
"$PYTHON" scripts/seed_db.py

# Start Backend
echo "[3/4] Starting FastAPI backend on :8000..."
(cd "$PROJECT_ROOT/packages/backend" && "$PYTHON" -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload) &
BACKEND_PID=$!
echo $BACKEND_PID > /tmp/conveyorguard_backend.pid

# Start Frontend
echo "[4/4] Starting React / Vite frontend on :5173..."
(cd "$PROJECT_ROOT/packages/frontend" && npm run dev) &
FRONTEND_PID=$!
echo $FRONTEND_PID > /tmp/conveyorguard_frontend.pid

echo "=== ConveyorGuard started successfully ==="
echo "Backend:  http://localhost:8000 (Swagger: http://localhost:8000/docs)"
echo "Frontend: http://localhost:5173"
