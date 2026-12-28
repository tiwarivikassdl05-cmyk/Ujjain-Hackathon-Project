def test_register_and_get_device(client, auth_headers):
    # Register
    res = client.post("/api/v1/devices", json={"device_id": "TEST_D1", "name": "Test Device", "location": "Test Loc"}, headers=auth_headers)
    assert res.status_code == 201
    assert res.json()["device_id"] == "TEST_D1"

    # Register again should conflict
    res2 = client.post("/api/v1/devices", json={"device_id": "TEST_D1", "name": "Test Device", "location": "Test Loc"}, headers=auth_headers)
    assert res2.status_code == 409
    
    # Check error format
    assert "error_code" in res2.json()

    # Get device
    res3 = client.get("/api/v1/devices/TEST_D1", headers=auth_headers)
    assert res3.status_code == 200
    data = res3.json()
    assert data["name"] == "Test Device"
    assert data["state"] == "OFFLINE"

    # List devices
    res4 = client.get("/api/v1/devices", headers=auth_headers)
    assert res4.status_code == 200
    assert len(res4.json()["devices"]) >= 1

def test_get_nonexistent_device(client, auth_headers):
    res = client.get("/api/v1/devices/MISSING", headers=auth_headers)
    assert res.status_code == 404
