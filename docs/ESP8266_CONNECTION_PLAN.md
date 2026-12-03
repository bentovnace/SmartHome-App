# Kế hoạch & Sơ đồ kết nối ESP8266 (NodeMCU / Wemos D1 Mini) với SmartHome App

Tài liệu này mô tả chi tiết 2 chế độ kết nối giữa **App React Native (Expo)**, **ESP8266**, và **Python FastAPI Backend** (nhẹ, dễ tùy biến).

---

## 1. Sơ đồ nối chân phần cứng đề xuất (NodeMCU ESP8266)

| Linh kiện | Chân ESP8266 | GPIO | Ghi chú |
|---|---|---|---|
| Cảm biến nhiệt độ & độ ẩm **DHT11 / DHT22** | `D4` | GPIO2 | Pull-up 10kΩ nếu dùng cảm biến rời |
| Cảm biến khói/gas **MQ-2** (Analog) | `A0` | ADC0 | Đọc nồng độ khói/khí gas (`0 - 1023` -> quy đổi `ppm`) |
| Cảm biến lửa **Flame Sensor** (Digital) | `D0` | GPIO16 | `LOW` hoặc `HIGH` tùy module (cấu hình trong `.ino`) |
| Còi báo cháy **Buzzer 5V** | `D3` | GPIO0 | Kích hoạt kêu khi phát hiện cháy |
| Relay 1 — Đèn trần phòng khách | `D1` | GPIO5 | Điều khiển đóng/ngắt tải AC qua module Relay |
| Relay 2 — Điều hòa / Quạt | `D2` | GPIO4 | Relay kênh 2 |
| Relay 3 — Đèn ngủ | `D5` | GPIO14 | Relay kênh 3 |
| Relay 4 — Quạt trần / Thiết bị phụ | `D6` | GPIO12 | Relay kênh 4 |
| Servo / Chốt khóa cửa điện tử **SG90 / Solenoid** | `D7` | GPIO13 | Góc `0°` = Khóa, `90°` = Mở |

> **Lưu ý nguồn:** Nếu dùng Relay 4 kênh + Solenoid 12V, nên cấp nguồn 5V/12V riêng và nối chung `GND` với ESP8266.

---

## 2. Hai chế độ kết nối được hỗ trợ sẵn trong App

### Chế độ A: App kết nối TRỰC TIẾP với ESP8266 qua WiFi nội bộ (Direct LAN Mode)
Phù hợp khi điện thoại và ESP8266 nằm cùng mạng WiFi gia đình, phản hồi cực nhanh, không cần qua server trung gian cho việc bật/tắt & đọc cảm biến:

```text
[Mobile App]  <--- HTTP REST (Port 80) --->  [ESP8266 (vd: 192.168.1.100)]
     |
     +--> (Tùy chọn) Khi phát hiện cháy -> gọi Python Backend (/api/iot/telemetry) để gửi SMS & Email
```

**API trên ESP8266 (đã viết sẵn trong `docs/esp8266_smarthome.ino`):**
- `GET http://<ESP_IP>/status` — Trả về JSON:
  ```json
  {
    "temperature": 28.4,
    "humidity": 61.0,
    "smokeLevel": 18,
    "flameDetected": false,
    "fireAlertActive": false,
    "doorLocked": true,
    "devices": [
      { "id": "dev-light-living", "isOn": true },
      { "id": "dev-ac-living", "isOn": false },
      { "id": "dev-lamp-bedroom", "isOn": true },
      { "id": "dev-fan-bedroom", "isOn": false }
    ]
  }
  ```
- `POST http://<ESP_IP>/relay` — Body: `{ "id": "dev-light-living", "isOn": true }`
- `POST http://<ESP_IP>/lock` — Body: `{ "isLocked": false, "pin": "123456" }`
- `POST http://<ESP_IP>/lock/pin` — Body: `{ "currentPin": "123456", "newPin": "246810" }`
- `POST http://<ESP_IP>/alert/resolve` — Tắt còi báo cháy trên ESP8266

---

### Chế độ B: ESP8266 <-> Python FastAPI Backend <-> Mobile App (Hybrid / Cloud-ready)
Phù hợp khi muốn điều khiển từ xa qua Internet (4G/WiFi khác), lưu lịch sử biểu đồ, và **tự động gửi Email + SMS cảnh báo cháy** ngay cả khi app đang đóng:

```text
[ESP8266] --(POST /api/iot/telemetry mỗi 3s)--> [Python FastAPI :4000] <--(REST + WebSocket /ws)--> [Mobile App]
                                                         |
                                                         +--> SMTP Email (Gmail) + Twilio SMS khi có cháy
```

**Cấu hình nhanh:**
1. Trên **ESP8266**: Điền `WIFI_SSID`, `WIFI_PASS`, và `PYTHON_BACKEND_URL = "http://<IP_MAY_TINH>:4000/api/iot/telemetry"`.
2. Trên **Python Backend** (`backend/.env`):
   - Điền `SMTP_USER` / `SMTP_PASS` (App Password Gmail) để gửi Email thật.
   - Điền `TWILIO_ACCOUNT_SID` / `TWILIO_AUTH_TOKEN` / `TWILIO_FROM_NUMBER` để gửi SMS thật.
   - Nếu muốn Python Backend tự forward lệnh bật/tắt ngược xuống ESP8266, điền `ESP8266_BASE_URL=http://192.168.1.100`.
3. Trên **Mobile App**: Vào tab **Cài đặt -> Kết nối phần cứng**, chọn:
   - **Backend Python (Mặc định + Mockup)** hoặc **Kết nối trực tiếp ESP8266 (Direct WiFi)**.
   - Nhập IP ESP8266 (ví dụ `http://192.168.1.100`) và bấm **Kiểm tra kết nối**.

---

## 3. Lộ trình triển khai thực tế với mạch ESP8266

1. **Bước 1 — Test App & Backend bằng Mockup Data (hiện tại):**
   - Chạy `backend` bằng Python (`uvicorn app.main:app --host 0.0.0.0 --port 4000`).
   - Chạy `mobile` (`npx expo start`).
   - Kiểm thử bật/tắt thiết bị, xem nhiệt độ/độ ẩm realtime, đổi PIN khóa cửa (`123456` mặc định), và nhấn **Giả lập báo cháy** để kiểm tra popup + Email/SMS log.
2. **Bước 2 — Nạp code mẫu lên ESP8266:**
   - Mở `docs/esp8266_smarthome.ino` bằng Arduino IDE.
   - Cài thư viện: `DHT sensor library`, `ArduinoJson`, `ESP8266WiFi`, `ESP8266WebServer`, `ESP8266HTTPClient`, `Servo`.
   - Nạp firmware và mở Serial Monitor (115200 baud) để lấy địa chỉ IP của ESP8266.
3. **Bước 3 — Chuyển App sang chế độ Direct ESP8266:**
   - Đảm bảo điện thoại và ESP8266 dùng chung WiFi.
   - Mở tab **Cài đặt -> Kết nối ESP8266**, nhập `http://<IP_ESP8266>`, chuyển sang **Direct ESP8266** -> App điều khiển Relay, Servo khóa cửa và đọc DHT/MQ-2 trực tiếp!
