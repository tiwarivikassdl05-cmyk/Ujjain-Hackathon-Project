import re, shutil, sys
R = sys.argv[1]; import os; K = os.path.dirname(os.path.abspath(__file__)) + '/'; B = R + '/packages/backend/'
def sub(path, old, new):
    p = R + '/' + path; s = open(p).read()
    assert old in s, (path, old)
    open(p, 'w').write(s.replace(old, new, 1))
for src, dst in [('safety.py','app/services/safety.py'),('safety_loop.py','app/services/safety_loop.py'),('safety_api.py','app/api/v1/safety.py'),('test_safety.py','tests/unit/test_safety.py')]:
    shutil.copy(K+src, B+dst)
EDITS = [
('packages/ai_service/pipeline/tier2_anomaly.py', 'from typing import Dict\n', 'from typing import Dict, Any\n'),
('packages/backend/app/config.py', 'env_file=".env",', 'env_file=os.path.abspath(os.path.join(os.path.dirname(__file__), "../../../.env")),'),
('packages/backend/app/config.py', 'embedded_mqtt_consumer: bool = False', 'embedded_mqtt_consumer: bool = True\n    mqtt_username: str = ""\n    mqtt_password: str = ""\n    vehicle_id: str = "device001"'),
('packages/backend/app/api/router.py', 'commands, analytics', 'commands, analytics, safety'),
('packages/backend/app/main.py', 'from app.services.status_monitor import monitor_device_status', 'from app.services.status_monitor import monitor_device_status\nfrom app.services.safety_loop import run_safety_loop'),
('packages/backend/app/main.py', '    yield\n', '    safety_task = asyncio.create_task(run_safety_loop())\n\n    yield\n\n    safety_task.cancel()\n'),
('packages/device_adapter/consumer.py', 'from app.models.device import Device\n', 'from app.models.device import Device\nfrom app.services.safety import safety\n'),
('packages/device_adapter/consumer.py', 'self.client.on_message = self.on_message\n', 'self.client.on_message = self.on_message\n        if settings.mqtt_username:\n            self.client.username_pw_set(settings.mqtt_username, settings.mqtt_password)\n'),
('packages/device_adapter/consumer.py', '("mineguard/+/heartbeat", 0)', '("mineguard/+/heartbeat", 0),\n                ("mineguard/+/range", 0)'),
('packages/device_adapter/consumer.py', '            elif msg_type == "heartbeat":', '            elif msg_type == "range":\n                self.handle_range(db, device_id, payload)\n            elif msg_type == "heartbeat":'),
('packages/device_adapter/consumer.py', '    def handle_cv_telemetry', '''    def handle_range(self, db, topic_device_id, payload):
        if topic_device_id != settings.vehicle_id:
            return
        cm = int(payload["distance_cm"])
        safety.update_range(None if cm < 0 else cm, bool(payload.get("sensor_ok", True)))
        db_device = db.query(Device).filter(Device.device_id == topic_device_id).first()
        if db_device:
            db_device.last_seen_at = time.time()
            db_device.online = 1

    def handle_cv_telemetry'''),
('packages/device_adapter/consumer.py', '        ingest_cv_telemetry_payload(db, schema)', '''        if topic_device_id == settings.vehicle_id:
            vision = schema.vision
            safety.update_cv(
                schema.pipeline_status.value,
                vision.visibility_state.value if vision else None,
                [{"class": o.class_name.value, "proximity": o.proximity.value} for o in vision.objects] if vision else [],
            )
        ingest_cv_telemetry_payload(db, schema)'''),
('packages/backend/app/services/telemetry.py', 'if payload.pipeline_status == "HEALTHY" else', 'if payload.pipeline_status in ("HEALTHY", "LIVE", "SIMULATED") else'),
]
for e in EDITS: sub(*e)

# --- one publisher and one alert owner: the safety loop ---
sub('packages/backend/app/services/telemetry.py', '        evaluate_cv_risk(db, payload.device_id, new_reading)\n', '        pass  # alerts and hardware commands are owned by services/safety_loop.py\n')
p = R+'/packages/backend/app/services/risk_engine.py'; s = open(p).read()
i = s.index('def update_hardware_state')
open(p,'w').write(s[:i] + 'def update_hardware_state(db: Session, device_id: str):\n    """Disabled: only services/safety_loop.py commands the hardware."""\n')

# --- emergency stop that reaches the vehicle ---
C = 'packages/backend/app/api/v1/commands.py'
sub(C, 'from app.config import settings', 'from app.config import settings\nfrom app.services.safety import safety\nfrom app.services.safety_loop import mqtt_auth')
p = R+'/'+C; s = open(p).read()
s = s.replace('topic = f"conveyor/{device_id}/cmd/emergency_stop"\n        publish.single(topic, payload=json.dumps(payload), hostname=settings.mqtt_host, port=settings.mqtt_port, qos=1)',
 'safety.estop = True\n        publish.single(f"mineguard/{device_id}/cmd/stop", payload=json.dumps({"active": True}), hostname=settings.mqtt_host, port=settings.mqtt_port, qos=1, retain=True, auth=mqtt_auth())')
s = s.replace('topic = f"conveyor/{device_id}/cmd/resume"\n        publish.single(topic, payload=json.dumps(payload), hostname=settings.mqtt_host, port=settings.mqtt_port, qos=1)',
 'publish.single(f"mineguard/{device_id}/cmd/stop", payload=json.dumps({"active": False}), hostname=settings.mqtt_host, port=settings.mqtt_port, qos=1, retain=True, auth=mqtt_auth())\n        safety.estop = False')
s = s.replace('def resume_device(device_id: str, db: Session = Depends(get_db), current_user: dict = Depends(get_current_user))',
 'def resume_device(device_id: str, db: Session = Depends(get_db), current_user: dict = Depends(require_admin))')
s = s.replace('from app.auth import get_current_user', 'from app.auth import get_current_user, require_admin')
assert 'conveyor/' not in s
open(p,'w').write(s)

# --- security ---
p = R+'/packages/backend/app/auth.py'
open(p,'a').write('''

def require_admin(user: dict = Depends(get_current_user)):
    if user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Admin only")
    return user
''')
D = 'packages/backend/app/api/v1/devices.py'
sub(D, 'from app.auth import get_current_user', 'from app.auth import get_current_user, require_admin')
p = R+'/'+D; s = open(p).read()
for fn in ('def register_device', 'def update_device_config', 'def deregister_device'):
    a = s.index(fn); b = s.index('\n', a)
    s = s[:a] + s[a:b].replace('Depends(get_current_user)', 'Depends(require_admin)') + s[b:]
open(p,'w').write(s)
A = 'packages/backend/app/api/v1/auth.py'
sub(A, 'def login(req: LoginRequest, db: Session = Depends(get_db)):\n', '''def login(req: LoginRequest, db: Session = Depends(get_db)):
    now = time.time()
    recent = [t for t in _failed.get(req.username, []) if now - t < 60]
    if len(recent) >= 5:
        raise HTTPException(status_code=429, detail="Too many attempts, wait a minute")
    _failed[req.username] = recent + [now]
''')
sub(A, 'router = APIRouter(prefix="/auth", tags=["Auth"])', 'router = APIRouter(prefix="/auth", tags=["Auth"])\n_failed: dict = {}')
sub(A, '    # Update last login\n', '    _failed.pop(req.username, None)\n    # Update last login\n')
sub('packages/backend/app/main.py', 'async def lifespan(app: FastAPI):\n', 'async def lifespan(app: FastAPI):\n    if settings.jwt_secret_key.startswith(("CHANGE_ME", "dev_insecure")) or len(settings.jwt_secret_key) < 32:\n        raise RuntimeError("Set a random JWT_SECRET_KEY (32+ characters) in .env")\n')
sub('scripts/seed_db.py', "os.getenv('MINEGUARD_PASSWORD', 'changeme')", "os.environ['MINEGUARD_PASSWORD']")
sub('scripts/seed_db.py', 'import time\n', 'import time\nfrom dotenv import load_dotenv\nload_dotenv()\n')
sub('scripts/seed_db.py', 'print(f"Created default admin user ({admin_username} / {admin_password})")', 'print(f"Created admin user {admin_username}")')
sub('scripts/seed_db.py', '        db.commit()\n        print("Database seeded', '        if not db.query(Device).filter(Device.device_id == "device001").first():\n            db.add(Device(device_id="device001", name="Dumper 01", location="Haul road A", state="OFFLINE", online=0, health_score=100.0, registered_at=time.time()))\n\n        db.commit()\n        print("Database seeded')
sub('packages/backend/app/api/router.py', 'api_v1_router.include_router(analytics.router)', 'api_v1_router.include_router(analytics.router)\napi_v1_router.include_router(safety.router)')
