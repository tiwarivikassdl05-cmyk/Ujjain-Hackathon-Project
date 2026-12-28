import pytest
import time
from unittest.mock import patch
from app.models.device import Device
from app.config import settings

@pytest.mark.asyncio
async def test_offline_timeout(db_session):
    from tests.conftest import TestingSessionLocal
    
    with patch("app.services.status_monitor.SessionLocal", side_effect=TestingSessionLocal):
        from app.services.status_monitor import monitor_device_status
        import asyncio
        
        # Add a stale online device
        d_stale = Device(
            device_id="STALE_D1",
            name="Stale",
            registered_at=time.time(),
            online=1,
            state="RUNNING",
            last_seen_at=time.time() - settings.device_offline_timeout_s - 10
        )
        
        # Add a fresh online device
        d_fresh = Device(
            device_id="FRESH_D1",
            name="Fresh",
            registered_at=time.time(),
            online=1,
            state="RUNNING",
            last_seen_at=time.time()
        )
        
        db_session.add(d_stale)
        db_session.add(d_fresh)
        db_session.commit()
        
        # Run one iteration of the monitor
        task = asyncio.create_task(monitor_device_status())
        await asyncio.sleep(0.1)
        task.cancel()
        
        # Verify in a new session to avoid closed session issues
        verify_session = TestingSessionLocal()
        s = verify_session.query(Device).filter(Device.device_id == "STALE_D1").first()
        f = verify_session.query(Device).filter(Device.device_id == "FRESH_D1").first()
        
        assert s.online == 0
        assert s.state == "OFFLINE"
        
        assert f.online == 1
        assert f.state == "RUNNING"
        
        verify_session.close()
