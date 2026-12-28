// MineGuard vehicle unit (ESP8266 NodeMCU)
#include <ESP8266WiFi.h>
#include <PubSubClient.h>
#include <ArduinoJson.h>
#include "config.h"   // WIFI_SSID, WIFI_PASSWORD, MQTT_HOST, MQTT_PORT, DEVICE_ID, MQTT_USER, MQTT_PASS

const uint8_t GREEN = 4, YELLOW = 12, RED = 13, BUZZER = 14;   // D2 D6 D7 D5
const uint8_t TRIG = 15, ECHO = 5;                             // D8 D1 (ECHO via voltage divider)
const long DANGER_CM = 30, CAUTION_CM = 80;
const unsigned long SERVER_TIMEOUT_MS = 3000;

enum Level { SAFE, CAUTION, DANGER, FAULT };
WiFiClient net;
PubSubClient mqtt(net);
Level serverLevel = FAULT;
bool estop = false;
unsigned long lastCmd = 0, lastRange = 0, lastReconnect = 0;
long distanceCm = -1;      // -1 = no echo
int missed = 0;

void show(Level l) {
  digitalWrite(GREEN, l == SAFE);
  digitalWrite(YELLOW, l == CAUTION);
  digitalWrite(RED, l == DANGER || l == FAULT);   // FAULT = red without buzzer
  digitalWrite(BUZZER, l == DANGER);
}

long readDistance() {
  digitalWrite(TRIG, LOW);  delayMicroseconds(2);
  digitalWrite(TRIG, HIGH); delayMicroseconds(10);
  digitalWrite(TRIG, LOW);
  unsigned long us = pulseIn(ECHO, HIGH, 25000);
  return us ? (long)(us / 58) : -1;
}

void onMessage(char* topic, byte* payload, unsigned int len) {
  String t(topic);
  if (t.endsWith("/cmd/stop")) {
    StaticJsonDocument<128> d;
    if (!deserializeJson(d, payload, len)) estop = d["active"] | true;
    return;
  }
  StaticJsonDocument<128> d;
  if (deserializeJson(d, payload, len)) return;
  const char* r = d["risk_state"] | "";
  if (!strcmp(r, "SAFE")) serverLevel = SAFE;
  else if (!strcmp(r, "CAUTION")) serverLevel = CAUTION;
  else if (!strcmp(r, "DANGER")) serverLevel = DANGER;
  else return;
  lastCmd = millis();
}

void reconnect() {
  if (millis() - lastReconnect < 3000) return;   // never block the safety loop
  lastReconnect = millis();
  if (mqtt.connect("vehicle_" DEVICE_ID, MQTT_USER, MQTT_PASS)) {
    mqtt.subscribe("mineguard/" DEVICE_ID "/cmd/risk", 1);
    mqtt.subscribe("mineguard/" DEVICE_ID "/cmd/stop", 1);
  }
}

void setup() {
  Serial.begin(115200);
  pinMode(GREEN, OUTPUT); pinMode(YELLOW, OUTPUT); pinMode(RED, OUTPUT);
  pinMode(BUZZER, OUTPUT); pinMode(TRIG, OUTPUT); pinMode(ECHO, INPUT);
  show(FAULT);
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);   // do not wait: local sensing works without Wi-Fi
  net.setTimeout(1000);
  mqtt.setServer(MQTT_HOST, MQTT_PORT);
  mqtt.setBufferSize(512);
  mqtt.setSocketTimeout(2);
  mqtt.setCallback(onMessage);
}

void loop() {
  if (WiFi.status() == WL_CONNECTED) {
    if (!mqtt.connected()) reconnect(); else mqtt.loop();
  }
  unsigned long now = millis();
  if (now - lastRange >= 200) {
    lastRange = now;
    distanceCm = readDistance();
    missed = distanceCm < 0 ? missed + 1 : 0;
    static uint8_t n = 0;
    if (mqtt.connected() && ++n >= 3) {           // publish every 600 ms
      n = 0;
      char msg[96];
      // No echo means "nothing in range"; 50 misses in a row is treated as a sensor fault
      snprintf(msg, sizeof(msg), "{\"distance_cm\":%ld,\"sensor_ok\":%s}",
               distanceCm, missed < 50 ? "true" : "false");
      mqtt.publish("mineguard/" DEVICE_ID "/range", msg);
    }
  }
  Level local = SAFE;                               // works even with the server dead
  if (distanceCm >= 0 && distanceCm <= DANGER_CM) local = DANGER;
  else if ((distanceCm >= 0 && distanceCm <= CAUTION_CM) || missed >= 50) local = CAUTION;

  bool linkOk = mqtt.connected() && lastCmd && now - lastCmd < SERVER_TIMEOUT_MS;
  Level out;
  if (estop || local == DANGER || (linkOk && serverLevel == DANGER)) out = DANGER;
  else if (!linkOk) out = FAULT;
  else out = local > serverLevel ? local : serverLevel;
  show(out);
}
