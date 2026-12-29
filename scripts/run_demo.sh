#!/bin/bash
set -e
cd "$(dirname "$0")/.."
ROOT="$PWD"
export DEMO_MODE=true EMBEDDED_MQTT_CONSUMER=false
export DATABASE_URL="sqlite:///$ROOT/demo.db" PYTHONPATH="$ROOT:$ROOT/packages/backend"
.venv/bin/python scripts/seed_db.py
(cd packages/backend && "$ROOT/.venv/bin/python" -m uvicorn app.main:app --port 8000) &
BACK=$!
trap "kill $BACK" EXIT
cd packages/frontend && npm run dev -- --host 127.0.0.1
