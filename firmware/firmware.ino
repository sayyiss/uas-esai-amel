#include <WiFi.h>
#include "PsychicMqttClient.h"
#include <ESP32Servo.h>
#include <Wire.h>
#include <hd44780.h>
#include <hd44780ioClass/hd44780_I2Cexp.h>

// Aktuator
#define PIN_LED     32
#define PIN_SERVO   14
#define PIN_BUZZER  27
#define PIN_RELAY   26

// Sensor
#define PIN_PIR     13
#define PIN_MQ2     34
#define PIN_TRIG    33
#define PIN_ECHO    18

Servo servoPintu;
hd44780_I2Cexp lcd;
PsychicMqttClient mqttClient;

bool statusLED    = false;
bool statusBuzzer = false;
bool statusRelay  = false;
int  sudutServo   = 0;

long jarakCM  = 0;

unsigned long waktusebelumnyaTele = 0;
const long intervalTele = 1500;

const char* WIFI_SSID = "SSID_WIFI";
const char* WIFI_PASS = "PASSWORD";

const char* EMQX_ROOT_CA = "ROOT_CA_MQTT_SERVER";

const char* MQTT_URI = "MQTT_ENDPOINT";
const char* MQTT_USER = "USERNAME";
const char* MQTT_PASS = "PASSWORD";

const int GAS_THRESHOLD = 1500;
const unsigned long PIR_OFF_DELAY_MS = 5000;
const unsigned long SERVO_CLOSE_DELAY_MS = 3000;

long lastValidJarak = 0;
int lastPirState = -1;

unsigned long waktuGerakanTerakhir = 0;
unsigned long waktuTanganMenjauh = 0;
bool isGasDanger = false;

int prevGasDisplay = -999;
bool prevRelayDisplay = false;
int prevServoDisplay = -1;

long bacaJarak() {
  digitalWrite(PIN_TRIG, LOW);
  delayMicroseconds(2);
  
  digitalWrite(PIN_TRIG, HIGH);
  delayMicroseconds(10);
  digitalWrite(PIN_TRIG, LOW);

  long durasi = pulseIn(PIN_ECHO, HIGH, 30000);
  
  if (durasi == 0) {
    return lastValidJarak;
  }
  
  long jarak = durasi * 0.034 / 2;
  if (jarak > 0 && jarak <= 400) {
    lastValidJarak = jarak;
  }
  return lastValidJarak;
}

void publishLEDState() {
  mqttClient.publish("devices/esp32/state/led", 1, true, statusLED ? "on" : "off");
}
void publishBuzzerState() {
  mqttClient.publish("devices/esp32/state/buzzer", 1, true, statusBuzzer ? "on" : "off");
}
void publishRelayState() {
  mqttClient.publish("devices/esp32/state/relay", 1, true, statusRelay ? "on" : "off");
}
void publishServoState() {
  char angleBuffer[8];
  itoa(sudutServo, angleBuffer, 10);
  mqttClient.publish("devices/esp32/state/servo", 1, true, angleBuffer);
}

void publishAllActuatorStates() {
  publishLEDState();
  publishBuzzerState();
  publishRelayState();
  publishServoState();
}

void onMqttConnect(bool sessionPresent) {
  Serial.println("[MQTT] Terhubung ke broker EMQX Cloud!");

  mqttClient.publish("devices/esp32/status", 1, true, "online");

  mqttClient.subscribe("devices/esp32/cmd/led", 1);
  mqttClient.subscribe("devices/esp32/cmd/servo", 1);
  mqttClient.subscribe("devices/esp32/cmd/buzzer", 1);
  mqttClient.subscribe("devices/esp32/cmd/relay", 1);
  
  Serial.println("[MQTT] Berhasil melakukan subscribe ke cmd/*");

  publishAllActuatorStates();
}

void prosesPesan(char* topic, char* payload, int retain, int qos, bool dup) {
  Serial.print("[MQTT Recv] Topik: ");
  Serial.print(topic);
  Serial.print(" | Payload: ");
  Serial.println(payload ? payload : "(null)");

  if (payload == nullptr) return;

  if (strcmp(topic, "devices/esp32/cmd/led") == 0) {
    statusLED = (strcmp(payload, "on") == 0 || strcmp(payload, "1") == 0);
    digitalWrite(PIN_LED, statusLED ? HIGH : LOW);
    publishLEDState();
  } else if (strcmp(topic, "devices/esp32/cmd/servo") == 0) {
    int angle = atoi(payload);
    sudutServo = constrain(angle, 0, 180);
    servoPintu.write(sudutServo);
    publishServoState();
  } else if (strcmp(topic, "devices/esp32/cmd/buzzer") == 0) {
    statusBuzzer = (strcmp(payload, "on") == 0 || strcmp(payload, "1") == 0);
    digitalWrite(PIN_BUZZER, statusBuzzer ? HIGH : LOW);
    publishBuzzerState();
  } else if (strcmp(topic, "devices/esp32/cmd/relay") == 0) {
    statusRelay = (strcmp(payload, "on") == 0 || strcmp(payload, "1") == 0);
    digitalWrite(PIN_RELAY, statusRelay ? HIGH : LOW);
    publishRelayState();
  }
}

void prosesOtomasidansensor() {
  int gerakan = digitalRead(PIN_PIR);
  int nilaiGas = analogRead(PIN_MQ2);
  jarakCM = bacaJarak();

  if (nilaiGas >= GAS_THRESHOLD) {
    if (!isGasDanger) {
      isGasDanger = true;
      statusBuzzer = true;
      statusLED = true;
      digitalWrite(PIN_BUZZER, HIGH);
      digitalWrite(PIN_LED, HIGH);
      publishBuzzerState();
      publishLEDState();
      Serial.println("[OTOMATIS ALARM] KEBOCORAN GAS DETECTED! Buzzer & LED ON");
    }
  } else {
    if (isGasDanger) {
      isGasDanger = false;
      statusBuzzer = false;
      statusLED = false;
      digitalWrite(PIN_BUZZER, LOW);
      digitalWrite(PIN_LED, LOW);
      publishBuzzerState();
      publishLEDState();
      Serial.println("[OTOMATIS ALARM] Gas Aman. Buzzer & LED OFF");
    }
  }

  if (gerakan == HIGH) {
    waktuGerakanTerakhir = millis();
    if (!statusRelay) {
      statusRelay = true;
      digitalWrite(PIN_RELAY, HIGH);
      publishRelayState();
      Serial.println("[OTOMATIS PIR] Ada gerakan di pintu dapur! Lampu ON");
    }
  } else {
    if (statusRelay && (millis() - waktuGerakanTerakhir >= PIR_OFF_DELAY_MS)) {
      statusRelay = false;
      digitalWrite(PIN_RELAY, LOW);
      publishRelayState();
      Serial.println("[OTOMATIS PIR] 5 Detik tidak ada gerakan. Lampu OFF");
    }
  }

  if (isGasDanger || (jarakCM > 0 && jarakCM < 50)) {
    waktuTanganMenjauh = millis();
    if (sudutServo != 90) {
      sudutServo = 90;
      servoPintu.write(90);
      publishServoState();
      if (isGasDanger) {
        Serial.println("[VENTILASI DARURAT] Bahaya Gas! Pintu Dapur Otomatis Terbuka 90°");
      } else {
        Serial.println("[OTOMATIS SERVO] Jarak < 50cm! Buka Pintu Dapur 90°");
      }
    }
  } else {
    if (sudutServo != 0 && (millis() - waktuTanganMenjauh >= SERVO_CLOSE_DELAY_MS)) {
      sudutServo = 0;
      servoPintu.write(0);
      publishServoState();
      Serial.println("[OTOMATIS SERVO] 3 Detik menjauh & Gas Aman. Tutup Pintu Dapur 0°");
    }
  }

  if (gerakan != lastPirState) {
    lastPirState = gerakan;
    if (WiFi.status() == WL_CONNECTED && mqttClient.connected()) {
      mqttClient.publish("devices/esp32/sensor/pir", 1, false, lastPirState == HIGH ? "1" : "0");
    }
  }

  if (abs(nilaiGas - prevGasDisplay) > 5 || statusRelay != prevRelayDisplay || sudutServo != prevServoDisplay || isGasDanger != (prevGasDisplay >= GAS_THRESHOLD)) {
    prevGasDisplay = nilaiGas;
    prevRelayDisplay = statusRelay;
    prevServoDisplay = sudutServo;

    lcd.setCursor(0, 0);
    lcd.print("Gas:");
    lcd.print(nilaiGas);
    lcd.print("   ");
    
    lcd.setCursor(9, 0);
    if (nilaiGas >= GAS_THRESHOLD) {
      lcd.print("BAHAYA!");
    } else {
      lcd.print("AMAN   ");
    }

    lcd.setCursor(0, 1);
    lcd.print("Lmp:");
    lcd.print(statusRelay ? "ON " : "OFF");

    lcd.setCursor(8, 1);
    lcd.print("Pnt:");
    lcd.print(sudutServo > 0 ? "BUKA " : "TUTUP");
  }
}

void setup() {
  Serial.begin(115200);

  pinMode(PIN_PIR, INPUT);
  pinMode(PIN_MQ2, INPUT);
  pinMode(PIN_TRIG, OUTPUT);
  pinMode(PIN_ECHO, INPUT);

  pinMode(PIN_LED, OUTPUT);
  pinMode(PIN_BUZZER, OUTPUT);
  pinMode(PIN_RELAY, OUTPUT);

  digitalWrite(PIN_LED, LOW);
  digitalWrite(PIN_BUZZER, LOW);
  digitalWrite(PIN_RELAY, LOW);

  ESP32PWM::allocateTimer(0);
  ESP32PWM::allocateTimer(1);
  ESP32PWM::allocateTimer(2);
  ESP32PWM::allocateTimer(3);
  servoPintu.setPeriodHertz(50);
  servoPintu.attach(PIN_SERVO, 500, 2400);
  servoPintu.write(0);

  int statusLCD = lcd.begin(16, 2);
  if (statusLCD == 0) {
    lcd.backlight();
  } else {
    Serial.print("Inisialisasi LCD Gagal! Kode Error: ");
    Serial.println(statusLCD);
  }
  
  lcd.setCursor(0, 0);
  lcd.print("  ESP32 DevKit  ");
  lcd.setCursor(0, 1);
  lcd.print(" Testing System ");
  delay(1500);

  lcd.clear();
  lcd.setCursor(0, 0);
  lcd.print("WiFi Connecting");

  WiFi.begin(WIFI_SSID, WIFI_PASS);
  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
  }
  
  Serial.println();
  Serial.print("IP ESP32: ");
  Serial.println(WiFi.localIP());

  lcd.clear();
  lcd.setCursor(0, 0);
  lcd.print("WiFi Connected");
  lcd.setCursor(0, 1);
  lcd.print(WiFi.localIP().toString());
  delay(1500);
  lcd.clear();

  mqttClient.setClientId("esp32-uas-smarthome");
  mqttClient.setCleanSession(true);
  mqttClient.setAutoReconnect(true);
  mqttClient.setKeepAlive(60);
  mqttClient.setCredentials(MQTT_USER, MQTT_PASS);
  mqttClient.setServer(MQTT_URI);
  mqttClient.setCACert(EMQX_ROOT_CA);

  mqttClient.setWill("devices/esp32/status", 1, true, "offline");

  mqttClient.onConnect(onMqttConnect);
  mqttClient.onMessage(prosesPesan);
  
  mqttClient.onError([](esp_mqtt_error_codes_t err) {
    Serial.print("[MQTT Error] Tipe Error: ");
    Serial.println(err.error_type);
  });

  Serial.println("[MQTT] Menghubungkan ke Broker EMQX Cloud...");
  mqttClient.connect();
}

void loop() {
  prosesOtomasidansensor();

  unsigned long waktusekarang = millis();
  if (waktusekarang - waktusebelumnyaTele >= intervalTele) {
    waktusebelumnyaTele = waktusekarang;

    if (WiFi.status() == WL_CONNECTED && mqttClient.connected()) {
      int pirVal = digitalRead(PIN_PIR);
      mqttClient.publish("devices/esp32/sensor/pir", 1, false, pirVal == HIGH ? "1" : "0");

      int gasVal = analogRead(PIN_MQ2);
      char gasBuffer[8];
      itoa(gasVal, gasBuffer, 10);
      mqttClient.publish("devices/esp32/sensor/gas", 1, false, gasBuffer);

      char jarakBuffer[10];
      ltoa(jarakCM, jarakBuffer, 10);
      mqttClient.publish("devices/esp32/sensor/jarak", 1, false, jarakBuffer);

      Serial.printf("[Telemetri Sent] PIR: %d | MQ-2 Gas: %d | Jarak: %s cm\n", pirVal, gasVal, jarakBuffer);
    }
  }
}