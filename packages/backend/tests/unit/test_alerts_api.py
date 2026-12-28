import time
from app.models.alert import Alert
from app.models.user import User

def test_alerts_list_and_ack(client, db_session, auth_headers):
    # Register device
    client.post("/api/v1/devices", json={"device_id": "ALT_D1", "name": "A1"}, headers=auth_headers)
    
    # Insert raw alert to db
    alert = Alert(
        alert_id="ALT_001",
        device_id="ALT_D1",
        severity="WARNING",
        type="TEST",
        message="Test alert",
        status="ACTIVE",
        created_at=time.time()
    )
    db_session.add(alert)
    db_session.commit()
    
    res = client.get("/api/v1/alerts", headers=auth_headers)
    assert res.status_code == 200
    assert res.json()["total"] == 1
    
    res2 = client.post("/api/v1/alerts/ALT_001/acknowledge", json={"note": "Got it"}, headers=auth_headers)
    assert res2.status_code == 200
    assert res2.json()["status"] == "ACKNOWLEDGED"
    
    # Verify audit trail (acknowledged_by recorded correctly)
    db_alert = db_session.query(Alert).filter(Alert.alert_id == "ALT_001").first()
    assert db_alert.acknowledged_by is not None
    user = db_session.query(User).filter(User.username == "testadmin").first()
    assert db_alert.acknowledged_by == user.id
    
    res3 = client.post("/api/v1/alerts/ALT_001/resolve", headers=auth_headers)
    assert res3.status_code == 200
    assert res3.json()["status"] == "RESOLVED"
