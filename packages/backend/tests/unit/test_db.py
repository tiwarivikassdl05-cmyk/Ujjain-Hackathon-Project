import time
from app.models.user import User

def test_database_initialization_and_session(db_session):
    new_user = User(
        username="testuser",
        password_hash="fakehash",
        role="operator",
        created_at=time.time(),
    )
    db_session.add(new_user)
    db_session.commit()

    fetched_user = db_session.query(User).filter(User.username == "testuser").first()
    assert fetched_user is not None
    assert fetched_user.username == "testuser"
