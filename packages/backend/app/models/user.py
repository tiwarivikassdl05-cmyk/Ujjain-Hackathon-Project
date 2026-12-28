from sqlalchemy import Column, Integer, String, Float
from app.db import Base

class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    username = Column(String, unique=True, nullable=False, index=True)
    password_hash = Column(String, nullable=False)
    role = Column(String, nullable=False, default="operator")  # 'admin', 'operator', 'viewer'
    full_name = Column(String, nullable=True)
    email = Column(String, unique=True, nullable=True, index=True)
    is_active = Column(Integer, nullable=False, default=1)
    created_at = Column(Float, nullable=False)  # Unix epoch seconds
    last_login_at = Column(Float, nullable=True)
