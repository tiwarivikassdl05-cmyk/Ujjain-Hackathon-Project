import pytest
from packages.simulator.scenarios.scenarios import get_scenario_payload
from packages.simulator.main import SCENARIOS

def test_simulator_scenarios():
    for scenario in SCENARIOS:
        payload = get_scenario_payload("TEST_SIM", scenario)
        assert payload["device_id"] == "TEST_SIM"
        assert payload["schema_version"] == "2.0"
        assert "pipeline_status" in payload
        assert "risk_state" in payload
        assert "vision" in payload
        
        if scenario == "CLEAR_SAFE":
            assert payload["risk_state"] == "SAFE"
            assert payload["pipeline_status"] == "HEALTHY"
        elif scenario == "PERSON_CLOSE":
            assert payload["risk_state"] == "DANGER"
        elif scenario == "LOW_VISIBILITY":
            assert payload["risk_state"] in ["CAUTION", "DANGER"]
            assert payload["vision"]["visibility_state"] == "LOW"

def test_simulator_invalid_scenario():
    with pytest.raises(ValueError):
        get_scenario_payload("TEST_SIM", "NONEXISTENT")

def test_simulator_sequence_numbers():
    # Sequence should monotonically increase for a specific device
    payload1 = get_scenario_payload("SEQ_SIM", "CLEAR_SAFE")
    payload2 = get_scenario_payload("SEQ_SIM", "CLEAR_SAFE")
    payload3 = get_scenario_payload("SEQ_SIM", "CLEAR_SAFE")
    
    assert payload1["sequence_no"] > 0
    assert payload2["sequence_no"] == payload1["sequence_no"] + 1
    assert payload3["sequence_no"] == payload2["sequence_no"] + 1
    
    # Another device should have its own sequence
    payload_other = get_scenario_payload("OTHER_SIM", "CLEAR_SAFE")
    assert payload_other["sequence_no"] > 0
