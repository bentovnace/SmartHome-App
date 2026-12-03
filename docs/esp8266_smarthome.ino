/*
 * BKIT-ARM4 SmartHome — Firmware cầu nối ESP8266 (UART2 115200 8N1)
 *
 * Đặc tả giao tiếp STM32F407 <-> ESP8266 (UART2: PA2, PA3, 115200 baud 8N1):
 *   STM32 -> ESP:
 *     ENV:<t*10>,<h*10>,<gas>,<khoi>\n         (mỗi 2 giây)
 *     STATE:<den1>,<den2>,<chot>,<baodong>\n   (khi đổi & mỗi 10 giây)
 *     EVT:<seq>,<TYPE>[,<source>]\n            (GAS, FIRE, SAFE, PINLOCK, CARD, FAULT, OPEN)
 *     RES:<id>,<OK|ERR|BUSY>\n                 (trả lời mỗi CMD)
 *   ESP -> STM32:
 *     ACK:<seq>\n                              (sau khi xử lý/ghi log EVT)
 *     CMD:<id>,LIGHT,<1|2>,<0|1>\n
 *     CMD:<id>,MUTE\n
 *     CMD:<id>,SETPIN,<cu>,<moi>\n
 *     CMD:<id>,UNLOCK,<ma>\n                   (DOOR-11: chỉ gửi nếu tuổi lệnh <= 10s)
 *     NET:<0|1>\n                              (khi trạng thái Wi-Fi thay đổi)
 */

#include <ESP8266WiFi.h>
#include <ESP8266WebServer.h>
#include <ESP8266HTTPClient.h>
#include <WiFiClient.h>
#include <WiFiClientSecure.h>
#include <time.h>

// ====== CẤU HÌNH BẢO MẬT (ĐIỀN TRƯỚC KHI NẠP, KHÔNG ĐƯA LÊN GIT) ======
const char* WIFI_SSID = "YOUR_WIFI_SSID";
const char* WIFI_PASS = "YOUR_WIFI_PASSWORD";
const char* PYTHON_BACKEND_URL = "https://smarthome-backend-i7q3.onrender.com/api/iot/telemetry";
const char* PYTHON_COMMANDS_URL = "https://smarthome-backend-i7q3.onrender.com/api/iot/commands";
const char* PYTHON_ACK_URL = "https://smarthome-backend-i7q3.onrender.com/api/iot/commands/ack";
const char* DEVICE_TOKEN = "sh_user1_hw_token"; // Token cua tai khoan user1 (/admin)
const char* IOT_DEVICE_KEY = ""; // Dat neu .env backend bat IOT_DEVICE_KEY

ESP8266WebServer server(80);

float currentTemp = 27.8;
float currentHum = 58.4;
int currentGas = 18;
int currentSmoke = 14;
bool light1On = false;
bool light2On = false;
bool latchOpen = false;
int alarmState = 0; // 0: SAFE, 1: WARN, 2: GAS, 3: FIRE

String uartBuffer = "";
bool lastWifiConnected = false;
unsigned long cmdSeq = 1;
unsigned long lastBackendPush = 0;

void sendCorsHeaders() {
  server.sendHeader("Access-Control-Allow-Origin", "*");
  server.sendHeader("Access-Control-Allow-Methods", "GET, POST, PATCH, OPTIONS");
  server.sendHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
}

void pushTelemetryToBackend(const String& rawLine) {
  if (WiFi.status() != WL_CONNECTED || strlen(PYTHON_BACKEND_URL) == 0) return;
  WiFiClientSecure client;
  client.setInsecure();
  HTTPClient http;
  if (http.begin(client, PYTHON_BACKEND_URL)) {
    http.addHeader("Content-Type", "application/json");
    if (strlen(DEVICE_TOKEN) > 0) {
      http.addHeader("x-device-token", DEVICE_TOKEN);
    }
    if (strlen(IOT_DEVICE_KEY) > 0) {
      http.addHeader("x-device-key", IOT_DEVICE_KEY);
    }
    String json = "{";
    json += "\"temperature\":" + String(currentTemp, 1) + ",";
    json += "\"humidity\":" + String(currentHum, 1) + ",";
    json += "\"gasLevel\":" + String(currentGas) + ",";
    json += "\"smokeLevel\":" + String(currentSmoke) + ",";
    json += "\"flameDetected\":false,";
    json += "\"uartLine\":\"" + rawLine + "\"";
    json += "}";
    http.POST(json);
    http.end();
  }
}

void pollBackendCommands() {
  if (WiFi.status() != WL_CONNECTED) return;
  WiFiClientSecure client;
  client.setInsecure();
  HTTPClient http;
  if (http.begin(client, PYTHON_COMMANDS_URL)) {
    if (strlen(DEVICE_TOKEN) > 0) {
      http.addHeader("x-device-token", DEVICE_TOKEN);
    }
    int code = http.GET();
    if (code == 200) {
      String payload = http.getString();
      if (payload.indexOf("\"uartLine\":\"") >= 0) {
        int start = payload.indexOf("\"uartLine\":\"") + 12;
        int end = payload.indexOf("\"", start);
        if (end > start) {
          Serial.println(payload.substring(start, end));
        }
      }
    }
    http.end();
  }
}

void handleUartLine(String line) {
  line.trim();
  if (line.length() == 0) return;

  if (line.startsWith("ENV:")) {
    // ENV:<t*10>,<h*10>,<gas>,<khoi>
    int idx1 = line.indexOf(',', 4);
    int idx2 = line.indexOf(',', idx1 + 1);
    int idx3 = line.indexOf(',', idx2 + 1);
    if (idx1 > 0 && idx2 > idx1 && idx3 > idx2) {
      currentTemp = line.substring(4, idx1).toFloat() / 10.0;
      currentHum = line.substring(idx1 + 1, idx2).toFloat() / 10.0;
      currentGas = line.substring(idx2 + 1, idx3).toInt();
      currentSmoke = line.substring(idx3 + 1).toInt();
      pushTelemetryToBackend(line);
    }
  } else if (line.startsWith("STATE:")) {
    // STATE:<den1>,<den2>,<chot>,<baodong>
    int idx1 = line.indexOf(',', 6);
    int idx2 = line.indexOf(',', idx1 + 1);
    int idx3 = line.indexOf(',', idx2 + 1);
    if (idx1 > 0 && idx2 > idx1 && idx3 > idx2) {
      light1On = line.substring(6, idx1).toInt() == 1;
      light2On = line.substring(idx1 + 1, idx2).toInt() == 1;
      latchOpen = line.substring(idx2 + 1, idx3).toInt() == 1;
      alarmState = line.substring(idx3 + 1).toInt();
    }
  } else if (line.startsWith("EVT:")) {
    // EVT:<seq>,<TYPE>[,<source>]
    int comma = line.indexOf(',', 4);
    if (comma > 4) {
      String seq = line.substring(4, comma);
      String evtRest = line.substring(comma + 1);
      pushTelemetryToBackend(line);
      Serial.println("ACK:" + seq);
    }
  }
}

void handleStatus() {
  sendCorsHeaders();
  String json = "{";
  json += "\"temperature\":" + String(currentTemp, 1) + ",";
  json += "\"humidity\":" + String(currentHum, 1) + ",";
  json += "\"gasLevel\":" + String(currentGas) + ",";
  json += "\"smokeLevel\":" + String(currentSmoke) + ",";
  json += "\"flameDetected\":false,";
  json += "\"fireAlertActive\":" + String(alarmState >= 2 ? "true" : "false") + ",";
  json += "\"doorLocked\":" + String(latchOpen ? "false" : "true") + ",";
  json += "\"devices\":[";
  json += "{\"id\":\"dev-light-1\",\"isOn\":" + String(light1On ? "true" : "false") + "},";
  json += "{\"id\":\"dev-light-2\",\"isOn\":" + String(light2On ? "true" : "false") + "}";
  json += "]}";
  server.send(200, "application/json", json);
}

void setup() {
  Serial.begin(115200); // UART nối PA2/PA3 STM32F407 BKIT-ARM4 (SW2 gạt OFF)
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASS);

  configTime(7 * 3600, 0, "pool.ntp.org", "time.nist.gov"); // NTP cho kiểm tra DOOR-11

  server.on("/status", HTTP_GET, handleStatus);
  server.on("/relay", HTTP_POST, []() {
    sendCorsHeaders();
    String body = server.arg("plain");
    int ch = body.indexOf("dev-light-2") >= 0 ? 2 : 1;
    int on = body.indexOf("true") >= 0 ? 1 : 0;
    Serial.println("CMD:" + String(cmdSeq++) + ",LIGHT," + String(ch) + "," + String(on));
    server.send(200, "application/json", "{\"ok\":true}");
  });
  server.on("/lock", HTTP_POST, []() {
    sendCorsHeaders();
    String body = server.arg("plain");
    int colon = body.indexOf("\"pin\"");
    if (colon >= 0) {
      int q1 = body.indexOf('"', colon + 5);
      int q2 = body.indexOf('"', q1 + 1);
      String pin = (q1 > 0 && q2 > q1) ? body.substring(q1 + 1, q2) : "";
      if (pin.length() >= 4) {
        Serial.println("CMD:" + String(cmdSeq++) + ",UNLOCK," + pin);
      }
    }
    server.send(200, "application/json", "{\"doorLocked\":true}");
  });
  server.on("/alert/mute", HTTP_POST, []() {
    sendCorsHeaders();
    Serial.println("CMD:" + String(cmdSeq++) + ",MUTE");
    server.send(200, "application/json", "{\"ok\":true}");
  });
  server.begin();
}

void loop() {
  server.handleClient();

  bool connected = (WiFi.status() == WL_CONNECTED);
  if (connected != lastWifiConnected) {
    lastWifiConnected = connected;
    Serial.println("NET:" + String(connected ? 1 : 0));
    // DOOR-11: khi kết nối lại phải xóa mọi lệnh mở cửa đang chờ
  }

  while (Serial.available()) {
    char c = (char)Serial.read();
    if (c == '\n') {
      handleUartLine(uartBuffer);
      uartBuffer = "";
    } else if (c != '\r') {
      uartBuffer += c;
    }
  }

  if (millis() - lastBackendPush >= 2000) {
    lastBackendPush = millis();
    pollBackendCommands();
  }
}
