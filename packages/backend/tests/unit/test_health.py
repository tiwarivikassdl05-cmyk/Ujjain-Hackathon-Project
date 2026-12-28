def test_health_endpoint_returns_200(client):
    response = client.get("/health")
    assert response.status_code == 200


def test_health_response_has_status_field(client):
    response = client.get("/health")
    data = response.json()
    assert data["status"] == "healthy"
    assert data["db"] == "ok"
    assert "timestamp_ms" in data
    assert "redis" not in data
    assert "mqtt_broker" not in data
    assert "devices_online" not in data


def test_api_v1_health_matches_root_health(client):
    response = client.get("/api/v1/health")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "healthy"
    assert data["db"] == "ok"
    assert "timestamp_ms" in data
    assert "redis" not in data
    assert "mqtt_broker" not in data
    assert "devices_online" not in data
