from app.services.safety import SafetyState


class Clock:
    t = 100.0

    def __call__(self):
        return self.t


def ready(objects=None, distance=200, visibility="CLEAR"):
    clock = Clock()
    s = SafetyState(clock)
    s.update_cv("LIVE", visibility, objects or [])
    s.update_range(distance)
    return s, clock


def feed(s, distance=200):
    s.update_cv("LIVE", "CLEAR", [])
    s.update_range(distance)


def test_no_data_is_never_safe():
    assert SafetyState(Clock()).evaluate()[0] == "CAUTION"


def test_becomes_safe_after_hold():
    s, c = ready()
    assert s.evaluate()[0] == "CAUTION"
    c.t += 3
    feed(s)
    assert s.evaluate()[0] == "SAFE"


def test_close_obstacle_is_immediate_danger_and_sticky():
    s, c = ready(distance=20)
    assert s.evaluate()[0] == "DANGER"
    feed(s)
    assert s.evaluate()[0] == "DANGER"
    c.t += 3
    feed(s)
    assert s.evaluate()[0] == "SAFE"


def test_stale_sensors_raise_caution():
    s, c = ready()
    s.evaluate(); c.t += 3; feed(s); s.evaluate()
    c.t += 4
    state, reasons = s.evaluate()
    assert state == "CAUTION" and "CAMERA_NO_DATA" in reasons


def test_fog_alone_is_caution_not_stop():
    s, _ = ready(visibility="LOW")
    assert s.evaluate()[0] == "CAUTION"
