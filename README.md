# SmartHome-App (Oklahome UI + Python FastAPI + ESP8266)

Ứng dụng di động Nhà thông minh xây dựng bằng **React Native (Expo Router + TypeScript)** theo cấu trúc của `BrailieConnectAI-Mobile` và bộ màu/giao diện **Oklahome Smart Home UI Kit**, đi kèm **Python FastAPI Backend** nhẹ và tài liệu kết nối **ESP8266** (hỗ trợ cả chế độ kết nối trực tiếp WiFi LAN lẫn đẩy dữ liệu qua Python Backend).

## Cấu trúc thư mục

- `mobile/` — Ứng dụng React Native + Expo SDK 54 (Android, iOS, Web)
- `backend/` — Backend Python (FastAPI + WebSocket + Mockup Simulator + SMTP Email & Twilio SMS)
- `docs/ESP8266_CONNECTION_PLAN.md` — Sơ đồ nối chân GPIO & kế hoạch kết nối ESP8266 (2 chế độ)
- `docs/esp8266_smarthome.ino` — Firmware mẫu Arduino/ESP8266 sẵn sàng nạp

## Tính năng chính

1. **Đăng nhập / Đăng ký cơ bản**: Tài khoản khách hàng riêng (tài khoản mẫu: `demo@smarthome.vn` / `123456`).
2. **Bật / tắt & điều chỉnh thiết bị từ xa**: Đèn, điều hòa, quạt, máy hút mùi, bình nóng lạnh theo từng phòng (`Tất cả`, `Phòng khách`, `Phòng ngủ`, `Nhà bếp`, `Phòng tắm`).
3. **Hiển thị Nhiệt độ, Độ ẩm & Khói realtime**: Cập nhật liên tục qua WebSocket (Python Backend), HTTP polling trực tiếp (ESP8266 Direct), hoặc Mockup Simulator.
4. **Cảnh báo cháy & gửi SMS / Email**: Tự động phát hiện ngưỡng khói/lửa/nhiệt độ cao hoặc test bằng nút **Giả lập báo cháy**; hỗ trợ SMTP Email & Twilio SMS (có sẵn chế độ Mock/Log khi chưa điền API key).
5. **Khóa cửa thông minh**: Khóa/mở cửa từ xa & **Đổi mật khẩu PIN 4–6 chữ số** (PIN mặc định: `123456`).

## Chạy nhanh (Quick Start)

### 1. Chạy Python Backend
```bash
cd backend
cp .env.example .env
.venv/bin/uvicorn app.main:app --host 0.0.0.0 --port 4000 --reload
```

Chạy test backend:
```bash
cd backend
.venv/bin/pytest -v
```

### 2. Chạy Mobile / Web App (Expo)
```bash
cd mobile
npx expo start
# Hoặc chạy ngay trên trình duyệt Web:
npx expo start --web
```

> **Mẹo:** Nếu chưa chạy backend, ứng dụng có sẵn chế độ **Mockup Offline** và tự động chuyển fallback khi bạn đăng nhập bằng `demo@smarthome.vn` / `123456`.
