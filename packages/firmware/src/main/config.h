#pragma once

// Optional local configuration override (git-ignored)
#if __has_include("config.local.h")
#include "config.local.h"
#endif

// Wi-Fi credentials (placeholders)
#ifndef WIFI_SSID
#define WIFI_SSID "YOUR_SSID"
#endif

#ifndef WIFI_PASSWORD
#define WIFI_PASSWORD "YOUR_PASSWORD"
#endif

// MQTT broker configuration (placeholders)
#ifndef MQTT_HOST
#define MQTT_HOST "192.168.1.100"
#endif

#ifndef MQTT_PORT
#define MQTT_PORT 1883
#endif

// Unique device identifier
#ifndef DEVICE_ID
#define DEVICE_ID "device001"
#endif

// MQTT credentials (placeholders; override in config.local.h)
#ifndef MQTT_USER
#define MQTT_USER "vehicle"
#endif

#ifndef MQTT_PASS
#define MQTT_PASS "YOUR_MQTT_PASSWORD"
#endif

// GPIO pin assignments
#ifndef LED_GREEN_PIN
#define LED_GREEN_PIN 4 // D2
#endif

#ifndef LED_YELLOW_PIN
#define LED_YELLOW_PIN 12 // D6
#endif

#ifndef LED_RED_PIN
#define LED_RED_PIN 13 // D7
#endif

#ifndef BUZZER_PIN
#define BUZZER_PIN 14 // D5
#endif

// DHT11 Sensor configuration
#ifndef DHT_PIN
#define DHT_PIN 5 // D1
#endif

#ifndef DHT_TYPE
#define DHT_TYPE DHT11
#endif

// Telemetry interval (ms)
#ifndef TELEMETRY_INTERVAL
#define TELEMETRY_INTERVAL 5000
#endif
