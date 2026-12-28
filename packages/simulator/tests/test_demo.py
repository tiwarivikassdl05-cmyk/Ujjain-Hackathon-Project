import os
import sys
import json
from unittest.mock import patch, MagicMock

sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), '../..')))
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), '../../backend')))

from packages.simulator.main import main
from app.schemas.telemetry import CVTelemetrySchema

def test_demo_lifecycle_exactly():
    """Explicitly verifies the demo lifecycle is exactly SAFE -> CAUTION -> DANGER -> SAFE using actual simulator execution."""
    test_args = ["simulator", "--demo"]
    
    with patch.object(sys, 'argv', test_args), \
         patch('packages.simulator.main.time.sleep', return_value=None), \
         patch('packages.simulator.main.mqtt.Client') as mock_mqtt:
        
        mock_client = MagicMock()
        mock_mqtt.return_value = mock_client
        
        # Execute the actual demo flow
        main()
        
        # Extract published calls
        published_messages = mock_client.publish.call_args_list
        
        # Filter telemetry messages (ignoring heartbeats)
        telemetry_calls = [call for call in published_messages if call[0][0].endswith("cv-telemetry")]
        
        assert len(telemetry_calls) == 4, f"Expected exactly 4 stages in demo lifecycle, got {len(telemetry_calls)}"
        
        expected_topic = "mineguard/DEMO_MINEGUARD_01/cv-telemetry"
        payloads = []
        
        for call in telemetry_calls:
            topic, payload_str = call[0][0], call[0][1]
            
            # Verify correct topic
            assert topic == expected_topic
            
            # Parse and strictly validate against Schema 2.0
            payload_dict = json.loads(payload_str)
            schema = CVTelemetrySchema(**payload_dict)
            payloads.append(schema)
            
            # Verify device ID is correct
            assert schema.device_id == "DEMO_MINEGUARD_01"
            assert schema.pipeline_status == "HEALTHY"
            
        # Verify sequence monotonically increases
        for i in range(1, len(payloads)):
            assert payloads[i].sequence_no > payloads[i-1].sequence_no
            
        # Verify exact lifecycle state transition
        expected_states = ["SAFE", "CAUTION", "DANGER", "SAFE"]
        actual_states = [p.risk_state for p in payloads]
        
        assert actual_states == expected_states, f"Lifecycle must exactly match {expected_states}, got {actual_states}"
