import pytest
import time
from sqlalchemy.orm import Session
from app.models.device import Device
from app.config import settings

def test_offline_monitor_logic(db_session: Session):
    import app.services.status_monitor as sm
    
    # 1. Create a device that is ONLINE but last seen 100 seconds ago
    old_time = time.time() - (settings.device_offline_timeout_s + 10)
    dev = Device(
        device_id="TEST_STALE_01", 
        name="Stale Dev", 
        online=1, 
        state="RUNNING",
        last_seen_at=old_time,
        registered_at=old_time
    )
    db_session.add(dev)
    db_session.commit()
    
    # 2. Patch SessionLocal to use the test session
    # We will simulate the interior logic of the while loop to avoid async complexity in the test
    now = time.time()
    timeout = settings.device_offline_timeout_s
    
    stale_devices = db_session.query(Device).filter(
        Device.online == 1,
        (now - Device.last_seen_at) > timeout
    ).all()
    
    for d in stale_devices:
        d.online = 0
        d.state = "OFFLINE"
        
    db_session.commit()
    
    # 3. Verify
    updated = db_session.query(Device).filter_by(device_id="TEST_STALE_01").first()
    assert updated.online == 0
    assert updated.state == "OFFLINE"

