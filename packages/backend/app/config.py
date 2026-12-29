"""
MineGuard AI (SIH26007) — Application Configuration
Reads all settings from environment variables / .env file.
No secrets are hardcoded here.
"""
import os
from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=os.path.abspath(os.path.join(os.path.dirname(__file__), "../../../.env")),
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    # Application
    app_name: str = "MineGuard AI"
    app_version: str = "0.1.0"
    debug: bool = False
    environment: str = "development"

    # Database
    database_url: str = "sqlite:///./conveyorguard.db"

    @field_validator("database_url", mode="after")
    @classmethod
    def resolve_sqlite_path(cls, v: str) -> str:
        """Ensure relative sqlite paths resolve to the project root, regardless of CWD."""
        if v.startswith("sqlite:///./"):
            # __file__ is SIH-ConveyorGuard/packages/backend/app/config.py
            project_root = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", ".."))
            db_name = v.replace("sqlite:///./", "")
            return f"sqlite:///{os.path.join(project_root, db_name)}"
        return v

    # Redis
    redis_host: str = "localhost"
    redis_port: int = 6379
    redis_db: int = 0

    # MQTT broker (software-side config; device credentials in HARDWARE_SPEC.md)
    mqtt_host: str = "localhost"
    mqtt_port: int = 1883
    mqtt_client_id: str = "mineguard-backend"
    embedded_mqtt_consumer: bool = True
    mqtt_username: str = ""
    mqtt_password: str = ""
    vehicle_id: str = "device001"
    demo_mode: bool = False

    # JWT
    jwt_secret_key: str = "CHANGE_ME_IN_PRODUCTION_THIS_IS_NOT_SAFE"
    jwt_algorithm: str = "HS256"
    jwt_expire_hours: int = 24

    # CORS
    cors_origins: list[str] = ["http://localhost:5173", "http://localhost:3000"]

    # AI service thresholds — configurable operating points (demo-calibrated; not validated)
    # See AI_SPEC.md §5 for calibration notes.
    if_anomaly_threshold: float = 0.55
    if_high_risk_threshold: float = 0.75
    if_critical_threshold: float = 0.90

    # AI health-score weights (must sum to 1.0; validated at startup)
    ai_w_vib: float = 0.30
    ai_w_temp: float = 0.20
    ai_w_speed: float = 0.15
    ai_w_current: float = 0.15
    ai_w_anomaly: float = 0.15
    ai_w_trend: float = 0.05

    # Device offline timeout (seconds without heartbeat → OFFLINE)
    device_offline_timeout_s: int = 90


settings = Settings()
