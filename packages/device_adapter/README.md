# Risk Publisher

This module bridges **CV telemetry** to the **ESP8266 risk command**.

**Data flow**
```
CV pipeline -- publishes --> mineguard/{device_id}/cv-telemetry
           |
           | (risk_publisher subscribes)
           v
Risk Publisher -- extracts risk_state --> publishes --> mineguard/{device_id}/cmd/risk
           |
           v
ESP8266 firmware -- subscribes --> mineguard/{device_id}/cmd/risk
```

The publisher validates the payload, ensures the `device_id` in the topic matches the one in the JSON, and only forwards the three allowed risk states (`SAFE`, `CAUTION`, `DANGER`). All messages are sent with **QoS 1**.
