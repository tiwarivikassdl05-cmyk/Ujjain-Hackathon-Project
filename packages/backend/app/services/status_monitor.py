import asyncio
import time
import logging
from sqlalchemy.orm import Session
from app.db import SessionLocal
from app.models.device import Device
from app.config import settings

logger = logging.getLogger("StatusMonitor")

async def monitor_device_status():
    """Background task to mark devices offline if they exceed the heartbeat timeout."""
    while True:
        try:
            db = SessionLocal()
            try:
                now = time.time()
                timeout = settings.device_offline_timeout_s
                
                # Find devices that are currently online but haven't been seen recently
                stale_devices = db.query(Device).filter(
                    Device.online == 1,
                    (now - Device.last_seen_at) > timeout
                ).all()
                
                for d in stale_devices:
                    d.online = 0
                    d.state = "OFFLINE"
                    logger.info(f"Device {d.device_id} marked OFFLINE (timeout).")
                    
                db.commit()
            except Exception as e:
                db.rollback()
                logger.error(f"Error in status monitor: {e}")
            finally:
                db.close()
        except asyncio.CancelledError:
            break
        
        await asyncio.sleep(15)  # Check every 15 seconds
