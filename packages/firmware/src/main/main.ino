// Firmware for MineGuard ESP8266 – operator warning prototype
// ---------------------------------------------------------------
// This file (packages/firmware/src/main.ino) implements the required
// MQTT subscriber and LED/buzzer actuator behaviour, as well as
// publishing DHT11 temperature telemetry to the backend.
// ---------------------------------------------------------------

#include <ESP8266WiFi.h>
#include <PubSubClient.h>
#include <ArduinoJson.h>


// ----- CONFIGURATION (edit config.h) -----
#include "config.h"

// ----- GLOBALS -----
WiFiClient espClient;
PubSubClient client(espClient);

// DHT Sensor


#define VIBRATION_PIN 5

// LED / buzzer pins (NodeMCU D pins)
const uint8_t GREEN_PIN   = LED_GREEN_PIN;
const uint8_t YELLOW_PIN  = LED_YELLOW_PIN;
const uint8_t RED_PIN     = LED_RED_PIN;


enum RiskState { RISK_SAFE, RISK_CAUTION, RISK_DANGER, RISK_CRITICAL, RISK_FAULT };
RiskState currentRisk = RISK_FAULT; // start in fault until first command

// Non-blocking timing
unsigned long lastTelemetryTime = 0;
unsigned long sequenceNo = 1;

// ---------------------------------------------------------------
// Helper functions
// ---------------------------------------------------------------
void setActuators(RiskState state) {
  switch (state) {
    case RISK_SAFE:
      digitalWrite(GREEN_PIN, HIGH);
      digitalWrite(YELLOW_PIN, LOW);
      digitalWrite(RED_PIN, LOW);
      digitalWrite(BUZZER_PIN, LOW);
      break;
    case RISK_CAUTION:
      digitalWrite(GREEN_PIN, LOW);
      digitalWrite(YELLOW_PIN, HIGH);
      digitalWrite(RED_PIN, LOW);
      digitalWrite(BUZZER_PIN, LOW);
      break;
    case RISK_DANGER:
    case RISK_CRITICAL:
      digitalWrite(GREEN_PIN, LOW);
      digitalWrite(YELLOW_PIN, LOW);
      digitalWrite(RED_PIN, HIGH);
      digitalWrite(BUZZER_PIN, HIGH);
      break;
    case RISK_FAULT:
      digitalWrite(GREEN_PIN, LOW);
      digitalWrite(YELLOW_PIN, LOW);
      digitalWrite(RED_PIN, HIGH);
      digitalWrite(BUZZER_PIN, LOW);
      break;
  }
  currentRisk = state;
}

void callback(char* topic, byte* payload, unsigned int length) {
  Serial.print("[MQTT] Message arrived on ");
  Serial.println(topic);
  char msg[256];
  if (length >= sizeof(msg)) length = sizeof(msg) - 1;
  memcpy(msg, payload, length);
  msg[length] = '\0';

  StaticJsonDocument<200> doc;
  DeserializationError error = deserializeJson(doc, msg);
  if (error) {
    Serial.print("[MQTT] JSON parse error: ");
    Serial.println(error.c_str());
    return;
  }
  const char* risk = doc["risk_state"];
  if (!risk) return;

  Serial.print("[MQTT] risk_state=" ); Serial.println(risk);

  if (strcmp(risk, "SAFE") == 0) {
    setActuators(RISK_SAFE);
  } else if (strcmp(risk, "CAUTION") == 0) {
    setActuators(RISK_CAUTION);
  } else if (strcmp(risk, "DANGER") == 0) {
    setActuators(RISK_DANGER);
  } else if (strcmp(risk, "CRITICAL") == 0) {
    setActuators(RISK_CRITICAL);
  } else if (strcmp(risk, "FAULT") == 0) {
    setActuators(RISK_FAULT);
  } else {
    Serial.println("[MQTT] Unknown risk_state");
  }
}

void reconnectMQTT() {
  while (!client.connected()) {
    Serial.print("[MQTT] Attempting connection to ");
    Serial.print(MQTT_HOST);
    Serial.print(":"); Serial.println(MQTT_PORT);
    String clientId = String("esp8266_") + DEVICE_ID;
    if (client.connect(clientId.c_str())) {
      Serial.println("[MQTT] connected");
      String topic = String("mineguard/") + DEVICE_ID + "/cmd/risk";
      client.subscribe(topic.c_str());
      Serial.print("[MQTT] subscribed to "); Serial.println(topic);
      setActuators(RISK_SAFE);
    } else {
      Serial.print("[MQTT] failed, rc="); Serial.print(client.state());
      Serial.println(" try again in 5 seconds");
      setActuators(RISK_FAULT);
      delay(5000);
    }
  }
}

void publishTelemetry() {
  // Read temperature as Celsius (LM35 analog sensor on A0)
  int raw = analogRead(A0); // 0-1023
  float voltage = raw * (3.3 / 1023.0);
  float temperatureC = voltage * 100.0; // LM35: 10 mV/°C => 100 °C/V
  float t = temperatureC;
  // Serial diagnostic (once per telemetry cycle)
  Serial.print("[DIAG] LM35 raw=");
  Serial.print(raw);
  Serial.print(" voltage=");
  Serial.print(voltage, 3);
  Serial.print(" V tempC=");
  Serial.println(temperatureC, 2);

  int vibrationState = digitalRead(VIBRATION_PIN);
  if (vibrationState == HIGH) {
    Serial.println("[DIAG] Vibration=DETECTED");
  } else {
    Serial.println("[DIAG] Vibration=NONE");
  }

  // Create JSON Document for telemetry
  // Needs adequate size for nested structures
  DynamicJsonDocument doc(512);

  doc["schema_version"] = "1.0";
  doc["device_id"] = DEVICE_ID;
  doc["timestamp_ms"] = millis(); // Placeholder for actual RTC/epoch time
  doc["sequence_no"] = sequenceNo++;

  JsonObject sensors = doc.createNestedObject("sensors");

  // REAL Measurement
  JsonObject temp = sensors.createNestedObject("temperature");
  temp["value"] = t;
  temp["unit"] = "C";

  // PLACEHOLDER Measurements (required by schema)
  JsonObject vib = sensors.createNestedObject("vibration");
  vib["accel_x"] = 0.0;
  vib["accel_y"] = 0.0;
  vib["accel_z"] = 0.0;
  vib["rms"] = (vibrationState == HIGH) ? 1.0 : 0.0;
  vib["unit"] = "g";

  JsonObject speed = sensors.createNestedObject("belt_speed");
  speed["value"] = 0.0;
  speed["unit"] = "m/s";

  JsonObject current = sensors.createNestedObject("motor_current");
  current["value"] = 0.0;
  current["unit"] = "A";

  // Diagnostics
  JsonObject local_alert = doc.createNestedObject("local_alert");
  local_alert["active"] = false;
  local_alert["reason"] = nullptr;

  doc["relay_state"] = "CLOSED";

  // Actual ESP8266 Diagnostics
  doc["wifi_rssi"] = WiFi.RSSI();
  doc["free_heap_bytes"] = ESP.getFreeHeap();

  String payload;
  serializeJson(doc, payload);

  String pubTopic = String("conveyor/") + DEVICE_ID + "/telemetry";
  if (client.publish(pubTopic.c_str(), payload.c_str())) {
    Serial.print("[MQTT] Published telemetry: ");
    Serial.println(payload);
  } else {
    Serial.println("[MQTT] Publish failed");
  }
}
void setup() {
  Serial.begin(115200);
  Serial.println("[BOOT] MineGuard ESP8266 starting");



  // Initialise pins
  pinMode(GREEN_PIN, OUTPUT);
  pinMode(YELLOW_PIN, OUTPUT);
  pinMode(RED_PIN, OUTPUT);
  pinMode(BUZZER_PIN, OUTPUT);
  pinMode(VIBRATION_PIN, INPUT);
  setActuators(RISK_FAULT);

  // Connect Wi-Fi
  Serial.print("[WiFi] Connecting to "); Serial.println(WIFI_SSID);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print('.');
  }
  Serial.println();
  Serial.print("[WiFi] Connected, IP: "); Serial.println(WiFi.localIP());

  // Setup MQTT client
  client.setServer(MQTT_HOST, MQTT_PORT);
  client.setCallback(callback);
}

void loop() {
  if (!client.connected()) {
    reconnectMQTT();
  }
  client.loop();
  
  unsigned long now = millis();

  // 2. Handle telemetry publishing
  if (now - lastTelemetryTime >= TELEMETRY_INTERVAL) {
    publishTelemetry();
    lastTelemetryTime = now;
  }
}
