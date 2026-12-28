"""
Database Seeding Script for Development / Demo
Creates initial admin user and demo device (ESP_DEMO01).
"""
import sys
import os
import time
from dotenv import load_dotenv
load_dotenv()

# Add packages/backend to python path
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "packages", "backend")))

from app.db import SessionLocal, engine, Base
from app.models.user import User
from app.models.device import Device
from app.auth import get_password_hash


def seed():
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        admin_username = os.getenv('MINEGUARD_USERNAME', 'admin')
        admin_password = os.environ['MINEGUARD_PASSWORD']
        existing = db.query(User).filter(User.username == admin_username).first()
        if not existing:
            admin = User(
                username=admin_username,
                password_hash=get_password_hash(admin_password),
                role='admin',
                full_name='System Administrator',
                email='admin@conveyorguard.local',
                is_active=1,
                created_at=time.time(),
            )
            db.add(admin)
            print(f"Created admin user {admin_username}")
        else:
            print("Admin user already exists")

        # Check or create demo device
        device = db.query(Device).filter(Device.device_id == "ESP_DEMO01").first()
        if not device:
            device = Device(
                device_id="ESP_DEMO01",
                name="Demo Conveyor Belt Segment 1",
                location="Iron Ore Sinter Plant - Conveyor Line A",
                state="OFFLINE",
                firmware_version="1.0.0",
                online=0,
                health_score=100.0,
                registered_at=time.time(),
                cfg_telemetry_interval_ms=1000,
                cfg_vibration_warn_rms=1.5,
                cfg_vibration_crit_rms=2.5,
                cfg_temperature_warn_c=65.0,
                cfg_temperature_crit_c=75.0,
                cfg_speed_min_ms=0.5,
                cfg_speed_max_ms=5.0,
                cfg_current_warn_a=22.0,
                cfg_current_crit_a=28.0,
            )
            db.add(device)
            print("Created demo device ESP_DEMO01")
        else:
            print("Device ESP_DEMO01 already exists")

        if not db.query(Device).filter(Device.device_id == "device001").first():
            db.add(Device(device_id="device001", name="Dumper 01", location="Haul road A", state="OFFLINE", online=0, health_score=100.0, registered_at=time.time()))

        db.commit()
        print("Database seeded successfully.")
    except Exception as e:
        db.rollback()
        print(f"Error seeding database: {e}")
        raise
    finally:
        db.close()


if __name__ == "__main__":
    seed()
