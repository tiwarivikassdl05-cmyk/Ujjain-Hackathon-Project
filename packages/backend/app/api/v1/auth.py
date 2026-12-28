import time
from fastapi import APIRouter, HTTPException, status, Depends
from sqlalchemy.orm import Session
from sqlalchemy.exc import SQLAlchemyError
from app.db import get_db
from app.models.user import User
from app.schemas.auth import LoginRequest, TokenResponse
from app.auth import verify_password, create_access_token

router = APIRouter(prefix="/auth", tags=["Auth"])
_failed: dict = {}

@router.post("/login", response_model=TokenResponse)
def login(req: LoginRequest, db: Session = Depends(get_db)):
    now = time.time()
    recent = [t for t in _failed.get(req.username, []) if now - t < 60]
    if len(recent) >= 5:
        raise HTTPException(status_code=429, detail="Too many attempts, wait a minute")
    _failed[req.username] = recent + [now]
    user = db.query(User).filter(User.username == req.username).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid username or password")
        
    if not verify_password(req.password, user.password_hash):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid username or password")
        
    if not user.is_active:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User is inactive")
        
    _failed.pop(req.username, None)
    # Update last login
    user.last_login_at = time.time()
    try:
        db.commit()
    except SQLAlchemyError:
        db.rollback()
        raise HTTPException(status_code=500, detail="Database error during login")
    
    # Create token including user_id
    token = create_access_token({"sub": user.username, "role": user.role, "user_id": user.id})
    
    return TokenResponse(access_token=token)

@router.post("/logout")
def logout():
    # Client drops token. No server-side state in P1.
    return {"message": "Logged out successfully"}
