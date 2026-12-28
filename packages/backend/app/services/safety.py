"""Single source of truth for the vehicle's risk state. Fail-safe by design."""
import threading
import time

ORDER = {"SAFE": 0, "CAUTION": 1, "DANGER": 2}
STALE_S = 3.0          # a sensor silent this long is treated as failed
CLEAR_HOLD_S = 3.0     # must stay calmer this long before stepping down
DANGER_CM = 30         # tabletop-scale thresholds, tune on the rig
CAUTION_CM = 80


class SafetyState:
    def __init__(self, clock=time.monotonic):
        self._clock = clock
        self._lock = threading.Lock()
        self._cv = None        # (time, pipeline_status, visibility_state, objects)
        self._range = None     # (time, distance_cm or None, sensor_ok)
        self.state = "CAUTION"
        self.reasons = ["STARTING"]
        self._calm_since = None
        self.estop = False

    def update_cv(self, status, visibility, objects):
        with self._lock:
            self._cv = (self._clock(), status, visibility, objects or [])

    def update_range(self, distance_cm, sensor_ok=True):
        with self._lock:
            self._range = (self._clock(), distance_cm, sensor_ok)

    def _raw(self, now):
        found = [("SAFE", None)]
        if self.estop:
            found.append(("DANGER", "EMERGENCY_STOP"))

        if self._cv is None or now - self._cv[0] > STALE_S:
            found.append(("CAUTION", "CAMERA_NO_DATA"))
        else:
            _, status, visibility, objects = self._cv
            if status not in ("LIVE", "HEALTHY", "SIMULATED"):
                found.append(("CAUTION", "CAMERA_FAULT"))
            if status == "SIMULATED":
                found.append(("SAFE", "SIMULATED_CAMERA"))
            if visibility in ("LOW", "REDUCED"):
                found.append(("CAUTION", f"{visibility}_VISIBILITY"))
            for o in objects:
                kind = o["class"].upper()
                if o["proximity"] == "CLOSE":
                    found.append(("DANGER", f"CLOSE_{kind}"))
                elif o["proximity"] == "MEDIUM":
                    found.append(("CAUTION", f"MEDIUM_{kind}"))

        if self._range is None or now - self._range[0] > STALE_S or not self._range[2]:
            found.append(("CAUTION", "RANGE_SENSOR_NO_DATA"))
        elif self._range[1] is not None:       # None = nothing within range
            if self._range[1] <= DANGER_CM:
                found.append(("DANGER", "OBSTACLE_VERY_CLOSE"))
            elif self._range[1] <= CAUTION_CM:
                found.append(("CAUTION", "OBSTACLE_AHEAD"))

        level = max(found, key=lambda f: ORDER[f[0]])[0]
        return level, sorted({r for _, r in found if r})

    def evaluate(self):
        """Escalate at once, step down only after CLEAR_HOLD_S of calmer readings."""
        with self._lock:
            now = self._clock()
            level, reasons = self._raw(now)
            if ORDER[level] >= ORDER[self.state]:
                self.state, self.reasons, self._calm_since = level, reasons, None
            else:
                if self._calm_since is None:
                    self._calm_since = now
                if now - self._calm_since >= CLEAR_HOLD_S:
                    self.state, self.reasons, self._calm_since = level, reasons, None
            return self.state, list(self.reasons)


safety = SafetyState()
