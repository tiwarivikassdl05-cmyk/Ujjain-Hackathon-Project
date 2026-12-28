from typing import Dict, Any
import numpy as np
from sklearn.ensemble import IsolationForest

class AnomalyDetector:
    def __init__(self):
        self.feature_names = [
            "vibration_rms",
            "temperature_c",
            "belt_speed_ms",
            "motor_current_a",
            "vibration_trend",
            "temperature_trend",
            "speed_deviation",
            "current_spike"
        ]
        # Initialize IsolationForest
        self.model = IsolationForest(n_estimators=100, contamination=0.1, random_state=42)
        self._fit_synthetic_baseline()

    def _fit_synthetic_baseline(self):
        """
        Creates a synthetic baseline representing "NORMAL" operating conditions.
        PROTOTYPE ONLY: This provides a safe, deterministic anchor for the Anomaly
        Score. It does NOT represent scientifically validated industrial calibration.
        """
        np.random.seed(42)
        normal_data = []
        for _ in range(500):
            vib = np.random.normal(0.1, 0.02)
            temp = np.random.normal(35.0, 1.0)
            speed = np.random.normal(2.5, 0.1)
            current = np.random.normal(15.0, 0.5)
            vib_trend = np.random.normal(0, 0.001)
            temp_trend = np.random.normal(0, 0.01)
            speed_dev = np.random.normal(0, 0.05)
            curr_spike = np.random.normal(0, 0.2)
            normal_data.append([vib, temp, speed, current, vib_trend, temp_trend, speed_dev, curr_spike])
        
        self.X_baseline = np.array(normal_data)
        self.model.fit(self.X_baseline)
        
        # Calculate empirical baseline statistics for explainability
        self.baseline_mean = np.mean(self.X_baseline, axis=0)
        self.baseline_std = np.std(self.X_baseline, axis=0)
        self.baseline_std = np.where(self.baseline_std == 0, 1e-6, self.baseline_std)
        
        baseline_scores = self.model.score_samples(self.X_baseline)
        self.min_baseline_score = np.min(baseline_scores)
        self.max_baseline_score = np.max(baseline_scores)

    def diagnose_anomaly(self, feature_vector: Dict[str, float]) -> Dict[str, Any]:
        """
        Calculates explainable anomaly diagnostics including statistical score,
        empirical confidence, and specific deviating features with z-scores.
        """
        features = [
            feature_vector.get("vibration_rms", 0.1) or 0.1,
            feature_vector.get("temperature_c", 35.0) or 35.0,
            feature_vector.get("belt_speed_ms", 2.5) or 2.5,
            feature_vector.get("motor_current_a", 15.0) or 15.0,
            feature_vector.get("vibration_trend", 0.0) or 0.0,
            feature_vector.get("temperature_trend", 0.0) or 0.0,
            feature_vector.get("speed_deviation", 0.0) or 0.0,
            feature_vector.get("current_spike", 0.0) or 0.0
        ]
        
        # Guard against NaN/Inf
        features = np.nan_to_num(features, nan=0.0, posinf=0.0, neginf=0.0)
        
        X = np.array([features])
        raw_score = self.model.score_samples(X)[0]
        
        if raw_score >= self.max_baseline_score:
            norm_score = 0.0
        else:
            range_span = self.max_baseline_score - self.min_baseline_score
            if range_span == 0:
                norm_score = 0.0
            else:
                dist = self.max_baseline_score - raw_score
                norm_score = dist / (range_span * 2.0)
                norm_score = norm_score ** 0.5
                norm_score = min(max(float(norm_score), 0.0), 1.0)
                
        # Statistical feature deviation analysis (z-score against empirical baseline)
        z_scores = (features - self.baseline_mean) / self.baseline_std
        deviating_features = []
        for i, name in enumerate(self.feature_names):
            val = float(features[i])
            z = float(z_scores[i])
            if abs(z) >= 1.8:  # Significant deviation from normal baseline (|z| >= 1.8)
                direction = "HIGH" if z > 0 else "LOW"
                if "trend" in name:
                    direction = "RISING" if z > 0 else "FALLING"
                severity = "CRITICAL" if abs(z) >= 3.0 else "WARNING"
                deviating_features.append({
                    "feature": name,
                    "observed_value": round(val, 4),
                    "baseline_mean": round(float(self.baseline_mean[i]), 4),
                    "z_score": round(z, 2),
                    "direction": direction,
                    "severity": severity
                })
                
        # Calculate data-grounded confidence level based on statistical distance from boundary
        threshold = 0.55
        margin = abs(norm_score - threshold)
        confidence = 0.70 + min(0.28, (margin / 0.45) * 0.28)
        if norm_score >= 0.85:
            confidence = min(0.99, confidence + 0.03)

        return {
            "anomaly_score": round(float(norm_score), 4),
            "is_anomaly": bool(norm_score >= 0.55),
            "confidence": round(float(confidence), 4),
            "raw_score": round(float(raw_score), 4),
            "deviating_features": deviating_features,
            "deviation_count": len(deviating_features)
        }

    def score_anomaly(self, feature_vector: Dict[str, float]) -> float:
        """
        Returns an anomaly SCORE in [0.0, 1.0].
        NOTE: This is a distance-based score, NOT a statistical probability.
        0.0 = completely normal, 1.0 = maximum anomaly distance.
        """
        return self.diagnose_anomaly(feature_vector)["anomaly_score"]

anomaly_detector = AnomalyDetector()

def score_anomaly(feature_vector: Dict[str, float]) -> float:
    return anomaly_detector.score_anomaly(feature_vector)

def diagnose_anomaly(feature_vector: Dict[str, float]) -> Dict[str, Any]:
    return anomaly_detector.diagnose_anomaly(feature_vector)
