import os

class AIConfig:
    # Operating points (demo-calibrated, configurable)
    IF_ANOMALY_THRESHOLD = float(os.getenv("IF_ANOMALY_THRESHOLD", "0.55"))
    IF_HIGH_RISK_THRESHOLD = float(os.getenv("IF_HIGH_RISK_THRESHOLD", "0.75"))
    IF_CRITICAL_THRESHOLD = float(os.getenv("IF_CRITICAL_THRESHOLD", "0.90"))

    # Composite Health Score Weights (sum = 1.0)
    W_VIB = float(os.getenv("AI_W_VIB", "0.30"))
    W_TEMP = float(os.getenv("AI_W_TEMP", "0.20"))
    W_SPEED = float(os.getenv("AI_W_SPEED", "0.15"))
    W_CURRENT = float(os.getenv("AI_W_CURRENT", "0.15"))
    W_ANOMALY = float(os.getenv("AI_W_ANOMALY", "0.15"))
    W_TREND = float(os.getenv("AI_W_TREND", "0.05"))

    # Belt geometry (UNKNOWN until hardware team confirms in HARDWARE_SPEC.md)
    BELT_LENGTH_M = float(os.getenv("BELT_LENGTH_M", "0.0"))  # 0.0 means joint analysis disabled
    NOMINAL_SPEED_MS = float(os.getenv("NOMINAL_SPEED_MS", "0.0"))

ai_config = AIConfig()
