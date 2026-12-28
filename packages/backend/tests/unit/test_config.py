from app.config import settings

def test_configuration_loads():
    assert settings.app_name == "ConveyorGuard"
    assert isinstance(settings.jwt_expire_hours, int)
    assert settings.debug in (True, False)
