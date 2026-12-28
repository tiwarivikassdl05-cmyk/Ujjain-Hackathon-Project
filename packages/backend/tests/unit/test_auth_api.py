from app.models.user import User
from app.auth import get_password_hash
import time

def test_login(client, db_session):
    # Create test user
    user = User(
        username="operator1",
        password_hash=get_password_hash("secret123"),
        role="operator",
        created_at=time.time(),
        is_active=1
    )
    db_session.add(user)
    db_session.commit()

    res = client.post("/api/v1/auth/login", json={"username": "operator1", "password": "secret123"})
    assert res.status_code == 200
    data = res.json()
    assert "access_token" in data
    
    # Invalid login
    res2 = client.post("/api/v1/auth/login", json={"username": "operator1", "password": "wrong"})
    assert res2.status_code == 401
