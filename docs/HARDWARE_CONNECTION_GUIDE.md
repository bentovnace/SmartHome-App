# Hướng dẫn Kết nối Phần cứng (STM32 / ESP8266) với App SmartHome

## 1. Thông tin Hệ thống & Đường dẫn
- **Backend Production (Render)**: `https://smarthome-backend-i7q3.onrender.com`
- **Swagger UI (API Docs cho Team Hardware)**: `https://smarthome-backend-i7q3.onrender.com/docs`
- **ReDoc**: `https://smarthome-backend-i7q3.onrender.com/redoc`
- **Giao diện Web Tạo & Quản lý Tài khoản User**: `https://smarthome-backend-i7q3.onrender.com/admin`
- **Trang hướng dẫn nhanh trên web**: `https://smarthome-backend-i7q3.onrender.com/hardware-guide`

---

## 2. Tài khoản sạch `user1` (Không dùng Mockup Data)
Để Team Hardware test trực tiếp trên App Android mà **không bị dữ liệu giả (simulator) ghi đè**:
- **Tài khoản đăng nhập App**: `user1` (hoặc `user1@smarthome.vn`)
- **Mật khẩu**: `123456`
- **Device Token phần cứng (`x-device-token`)**: `sh_user1_hw_token`

Đặc điểm của `user1`:
- Đã cấu hình sẵn **2 đèn khớp phần cứng (`Đèn 1` PF11/IN2, `Đèn 2` PD6/IN3)**, **Khóa cửa chính (PD2/IN1, PIN mặc định `1234` bắt buộc đổi lần đầu khớp STM32 EEPROM)**, các widget dashboard và quy tắc cảnh báo.
- **0 biểu đồ giả**, **0 log giả**, thông số cảm biến ban đầu bằng `0`, bộ giả lập simulator tắt hoàn toàn cho riêng workspace này.
- Dữ liệu trên App Android chỉ thay đổi khi phần cứng thật gửi request lên Server (hoặc khi người dùng điều khiển trên App).

---

## 3. Luồng Giao tiếp Phần cứng ↔ Render Backend ↔ App Android

```text
[Cảm biến STM32] --UART--> [ESP8266] --HTTPS REST--> [Render Backend] --WSS Realtime--> [App SmartHome Android]
                                      <--GET /commands--                <--REST API---
```

### A. Đẩy dữ liệu cảm biến lên Backend (`POST /api/iot/telemetry`)
- **URL**: `POST https://smarthome-backend-i7q3.onrender.com/api/iot/telemetry`
- **Headers**:
  - `Content-Type: application/json`
  - `x-device-token: sh_user1_hw_token`

**Cách 1 — Gửi JSON chuẩn (khuyên dùng):**
```json
{
  "temperature": 29.4,
  "humidity": 61.2,
  "gasLevel": 18,
  "smokeLevel": 15,
  "flameDetected": false,
  "sensorFault": false,
  "warmupRemainingSec": 0,
  "doorLocked": true
}
```

**Cách 2 — Gửi chuỗi UART thô từ STM32:**
```json
{
  "uartLine": "ENV:294,612,18,15"
}
```
Hỗ trợ các khung UART:
- `ENV:<temp*10>,<hum*10>,<gas_ppm>,<smoke_ppm>`
- `STATE:<den1_0_1>,<den2_0_1>,<door_open_0_1>,<alarm_state>`
- `EVT:<seq>,<OPEN|FIRE|GAS|FAULT|PINLOCK|SAFE>[,<source>]`

**Ngưỡng cảnh báo tự động phía Server:**
- Cảnh báo mức Vàng: Nhiệt độ `≥ 45.0°C` hoặc Khói/Gas `≥ 120 ppm`
- Báo động Cháy / Gas (đẩy cảnh báo khẩn cấp + gửi SMS/Email + tự mở cửa thoát hiểm nếu cháy kèm khói cao & nhiệt `≥ 45°C`): Nhiệt độ `≥ 57.0°C`, Khói `≥ 200 ppm` hoặc Gas `≥ 200 ppm`.

---

### B. Nhận lệnh điều khiển từ App Android (`GET /api/iot/commands`)
Khi người dùng bấm **Bật/Tắt thiết bị**, **Mở khóa cửa**, hoặc **Tắt còi** trên App, backend đưa lệnh vào hàng đợi của đúng user đó.

- **ESP8266 Poll mỗi 1–2 giây**:
  - `GET https://smarthome-backend-i7q3.onrender.com/api/iot/commands`
  - Header: `x-device-token: sh_user1_hw_token`

**Ví dụ JSON trả về:**
```json
{
  "targetUserId": "user-1",
  "commands": [
    {
      "id": "cmd-12345678-a1b2",
      "type": "DEVICE",
      "deviceId": "dev-light-1",
      "pin": "PF11 (IN2)",
      "relayChannel": 1,
      "isOn": true,
      "level": 100,
      "uartLine": "CMD:cmd-12345678-a1b2,LIGHT,1,1"
    },
    {
      "id": "cmd-12345679-c3d4",
      "type": "DOOR",
      "isLocked": false,
      "pulseSeconds": 3,
      "uartLine": "CMD:cmd-12345679-c3d4,UNLOCK,2580"
    }
  ]
}
```

### C. Xác nhận đã thực thi lệnh (`POST /api/iot/commands/ack`)
Sau khi STM32 trả về `RES:<id>,OK|ERR|BUSY`, ESP8266 gửi danh sách `commandIds` (và tùy chọn `results`) để xóa khỏi hàng đợi:
- **URL**: `POST https://smarthome-backend-i7q3.onrender.com/api/iot/commands/ack`
- **Header**: `x-device-token: sh_user1_hw_token`
- **Body**:
```json
{
  "commandIds": ["cmd-12345678-a1b2", "cmd-12345679-c3d4"],
  "results": [
    {"id": "cmd-12345678-a1b2", "status": "OK"},
    {"id": "cmd-12345679-c3d4", "status": "OK"}
  ]
}
```

---

## 4. Test nhanh bằng `curl` (kiểm tra trước khi nạp Firmware)

```bash
# 1. Đẩy dữ liệu thật vào user1
curl -X POST "https://smarthome-backend-i7q3.onrender.com/api/iot/telemetry" \
  -H "Content-Type: application/json" \
  -H "x-device-token: sh_user1_hw_token" \
  -d '{"temperature": 28.6, "humidity": 60.5, "gasLevel": 22, "smokeLevel": 17}'

# 2. Xem trạng thái hiện tại của user1
curl "https://smarthome-backend-i7q3.onrender.com/api/iot/status" \
  -H "x-device-token: sh_user1_hw_token"

# 3. Kiểm tra hàng đợi lệnh từ App
curl "https://smarthome-backend-i7q3.onrender.com/api/iot/commands" \
  -H "x-device-token: sh_user1_hw_token"
```

Xem firmware ESP8266 mẫu đầy đủ tại [esp8266_smarthome.ino](esp8266_smarthome.ino).
