# SmartHome-App — Ghi chú Kế hoạch & Hướng dẫn Triển khai (Đã chốt)

Tài liệu này ghi lại toàn bộ các quyết định thiết kế đã thống nhất để tiếp tục hiện thực hóa cho **Backend (`backend/`)**, **Mobile App (`mobile/`)**, và **Firmware (`docs/esp8266_smarthome.ino`)**.

---

## 1. Tổng hợp Quyết định Đã Chốt

### A. Cảnh báo cháy: Bỏ SMS → Gmail SMTP (chính) + Messenger Bot (phụ) + Push Notification
- **Bỏ hẳn Twilio SMS**: Ngừng dùng và xóa/vô hiệu hóa cấu hình SMS Twilio (`TWILIO_*`, `smsEnabled`, `phone` nhận SMS nếu không dùng).
- **Email (Kênh chính — miễn phí)**: Dùng **Gmail SMTP (App Password)** qua `backend/app/notifications.py` (hiện đã có sẵn `send_fire_email`, chỉ cần cấu hình biến môi trường thật).
- **Messenger Bot (Kênh phụ — miễn phí)**: Bổ sung hàm gửi tin nhắn cảnh báo qua Facebook Graph Send API (`https://graph.facebook.com/v21.0/me/messages`) khi người dùng khai báo `messengerPsid` và bật `messengerEnabled` (cần `MESSENGER_PAGE_ACCESS_TOKEN` ở Backend `.env`).
- **Push Notification khi đóng App / chạy nền**: Cài đặt `expo-notifications` ở `mobile/`, lưu `expoPushToken` của thiết bị lên Backend khi đăng nhập, và Backend bắn Push qua Expo Push API khi có báo cháy.
- **Sửa lỗi Direct ESP8266 relay**: Khi app chạy chế độ `esp8266_direct` gọi `BackendApi.relayEspTelemetry`, phải truyền kèm `targetUser` / `deviceToken` để Backend định danh đúng workspace (tránh rơi về `user-demo-1`).

### B. Xóa sạch toàn bộ Thống kê tiêu thụ điện (`W` / `kWh`)
- **Mobile (`mobile/`)**:
  - `mobile/app/(tabs)/index.tsx`: Xóa hiển thị `• {device.powerWatts}W` trên thẻ thiết bị.
  - `mobile/app/device/[id].tsx`: Xóa 2 dòng hiển thị `Công suất` (`powerUsage`) và `Tiêu thụ hôm nay` (`todayUsage`).
  - `mobile/src/shared/components/AddDeviceModal.tsx`: Xóa ô nhập `Công suất định mức (W)` (`wattsText`).
  - `mobile/app/(tabs)/stats.tsx`: Giữ lại các đồng hồ & biểu đồ 4 cảm biến (**Nhiệt độ, Độ ẩm, Khói, Gas**); xóa style thừa `consumeTop`, `consumeHero`, `consumeRow`... và sửa dòng 96 để `gasLevel` cũng hiển thị số nguyên giống `smokeLevel` (`metric === 'smokeLevel' || metric === 'gasLevel'`).
  - `mobile/src/types/smarthome.ts`, `mobile/src/services/mockData.ts`, `mobile/src/services/smartHomeClient.ts`, `mobile/src/store/SmartHomeContext.tsx`: Xóa `powerWatts`, `todayKwh`, `powerKwh`.
  - `mobile/src/locales/vi.json`, `mobile/src/locales/en.json`: Xóa `device.powerUsage`, `device.todayUsage`, `device.wattsOptional`, `stats.todayConsumption`.
- **Backend (`backend/`)**:
  - `backend/app/models.py`, `backend/app/store.py`, `backend/app/iot_service.py`: Xóa `powerWatts`, `todayKwh`, `powerKwh` khỏi `CreateDeviceRequest`, `DevicePatchRequest`, seed data, `_append_history`, `create_device`, `update_device`.
  - `backend/tests/test_api.py`: Cập nhật test không dùng `powerWatts`.

### C. Bỏ hoàn toàn Nút Test báo cháy (Test bằng gửi Telemetry mẫu lên Server)
- **Xóa sạch cơ chế simulate**:
  - Backend: Xóa route `POST /api/alerts/fire/simulate` (`backend/app/main.py`), `simulate_fire_alert` (`backend/app/iot_service.py`), `FireSimulateRequest` (`backend/app/models.py`).
  - Mobile: Xóa `BackendApi.simulateFire` (`mobile/src/services/smartHomeClient.ts`), loại bỏ widget `fire_trigger` (`w-fire-btn` trong `mockData.ts`, `store.py`, `WidgetConfigModal.tsx`), xóa `'manual_test'` trong `FireAlertRecord` (`types/smarthome.ts`), xóa key `alerts.simulateBtn` (`vi.json`, `en.json`).
- **Cách test báo cháy chuẩn**:
  - Gửi payload mẫu qua `POST /api/iot/telemetry` (kèm `x-device-token` của tài khoản, ví dụ `sh_user1_hw_token`) với giá trị vượt ngưỡng (vd: `temperature >= 57.0` hoặc `smokeLevel >= 200` hoặc `gasLevel >= 200` hoặc `uartLine: "ENV:590,450,90,320"`) để Backend tự đánh giá ngưỡng, kích hoạt báo cháy, gửi Email/Messenger/Push, và ghi lịch sử.
  - Cập nhật `backend/tests/test_api.py` để test luồng báo cháy qua `POST /api/iot/telemetry`.

### D. Khóa cửa thông minh (Chỉ Mở/Khóa bằng PIN + Đổi PIN số + Nhật ký + Đồng bộ phần cứng)
- **Trên App & Backend chỉ giữ**:
  - Mở / Khóa cửa từ App (bắt buộc nhập mã PIN 4–6 chữ số khi mở; khóa 60s nếu sai 5 lần).
  - Đổi mật khẩu số PIN (4–6 chữ số) trên App.
  - Xem Nhật ký mở cửa (`eventLog`).
- **Xóa hẳn khỏi App & Backend**:
  - Xóa API `PATCH /api/lock/config`, `POST /api/lock/rfid`, `DELETE /api/lock/rfid/{card_uid}` (`backend/app/main.py`).
  - Xóa `LockConfigRequest`, `RfidCardCreateRequest` (`backend/app/models.py`), bỏ `rfidCards` và `pulseSeconds` config khỏi UI/client (`smartHomeClient.ts`, `types/smarthome.ts`, `store.py`, `mockData.ts`). Phần thẻ RFID và thời gian nhả chốt do mạch STM32 tự quản lý tại chỗ.
- **Đồng bộ PIN xuống phần cứng**:
  - Khi đổi PIN thành công trên Backend (`POST /api/lock/change-pin`), gọi `enqueue_hardware_command('SETPIN', {'uartLine': f'CMD:{int(time.time())},SETPIN,{body.currentPin},{body.newPin}'}, user_id=uid)` để ESP8266 nhận và truyền xuống STM32 qua UART. *(Lưu ý: không lưu plaintext PIN vào `eventLog`, và hàng đợi lệnh sẽ xóa ngay sau khi ESP8266 gọi `/api/iot/commands/ack`).*

### E. Đồng bộ đầy đủ Phần cứng (`STM32 ↔ ESP8266 ↔ Backend ↔ App`)
- **Backend (`backend/app/iot_service.py`, `backend/app/main.py`)**:
  - Khi `update_device` có thay đổi `isOn` hoặc `level`, tạo sẵn trường `uartLine` chuẩn trong command queue: `CMD:<id>,LIGHT,<relayChannel>,<1|0>` (và bổ sung truyền `level` nếu điều khiển dimmer/quạt).
  - Khi `trigger_door_pulse` từ App: truyền đủ định dạng `CMD:<id>,UNLOCK,<pin>` (hoặc lệnh `LOCK` tương ứng) khớp với đặc tả trong `docs/esp8266_smarthome.ino`.
- **Firmware (`docs/esp8266_smarthome.ino`)**:
  - Sửa `pollBackendCommands()` để parse toàn bộ danh sách `commands` trả về từ `GET /api/iot/commands` (dùng `ArduinoJson`), đẩy từng `uartLine` ra `Serial` cho STM32, gom `commandIds` và gọi `POST /api/iot/commands/ack` để tránh lặp vô hạn mỗi 2 giây.
  - Bổ sung đủ route Direct Mode nếu giữ Direct LAN: `/status`, `/relay`, `/lock`, `/lock/pin`, `/alert/mute`, `/alert/resolve`.

### F. Hoàn thiện các phần còn lại của App & Backend
1. **Chạy logic `device.autoRule` ở Backend (`backend/app/iot_service.py`)**:
   - Sửa `create_device` để nhận và lưu `autoRule` ngay khi tạo mới thiết bị.
   - Trong `ingest_telemetry`: duyệt các `devices` có `autoRule.enabled == True`:
     - Nếu `turnOffOnFire == True` và `is_alarm` (cháy/gas) đang kích hoạt → tự động gọi `update_device(dev['id'], is_on=False)`.
     - Nếu `triggerTempHigh` có giá trị và `next_temp >= triggerTempHigh` → tự động gọi `update_device(dev['id'], is_on=True)`.
2. **Mở lại cấu hình kết nối & Tài khoản trong `mobile/app/(tabs)/settings.tsx`**:
   - Hiển thị lại phần **Chế độ kết nối** (`backend` / `esp8266_direct` / `mock`), ô nhập **Backend URL**, **IP ESP8266**, nút **Kiểm tra & Lưu kết nối** (`configureConnection`).
   - Hiển thị **Device Token (`hardware.authToken`)** + nút copy / tạo lại token (`updateHardware({ regenerateToken: true })`) để team phần cứng nạp nhanh.
   - Thêm UI chỉnh **Tên hiển thị**, **Messenger PSID / Email nhận cảnh báo**, và tính năng **Đổi mật khẩu đăng nhập**.
3. **Sửa Widget tùy chỉnh & Ngữ cảnh (Scenes) trên `mobile/app/(tabs)/index.tsx`**:
   - Sửa `extraWidgets` để render đủ các loại widget mà `WidgetConfigModal` hỗ trợ (hoặc hiển thị theo cấu hình thay vì âm thầm lọc bỏ), bổ sung nút di chuyển lên/xuống và nút sửa cho mọi widget.
   - Bỏ hardcode ID `dev-light-1` trong `applyScene` (`SmartHomeContext.tsx`) — cho phép người dùng chọn thiết bị thuộc từng ngữ cảnh (`Về nhà`, `Ra ngoài`, `Ngủ đêm`) hoặc lưu cấu hình scene vào profile/workspace.
4. **Bảo mật & Hoàn thiện Admin Portal (`backend/app/admin_portal.py`, `backend/app/main.py`)**:
   - Thêm xác thực cho `/api/admin/*` và `/api/iot/simulator/toggle` bằng `ADMIN_SECRET` (header `x-admin-key` hoặc form đăng nhập Admin trên `/admin`).
   - Bổ sung trên giao diện web `/admin` các nút gọi API đã có: **Sửa user**, **Cấp lại Device Token (`PATCH`)**, **Xóa user (`DELETE`)**, và **Bật/tắt Simulator**.
5. **Chuyển Database từ `db.json` sang MongoDB (`backend/app/store.py`)**:
   - Sử dụng MongoDB (`pymongo`, cấu hình qua biến `MONGODB_URI` trong `.env` và Render Env Vars) thay cho file `data/db.json` để không bị mất tài khoản/thiết bị/lịch sử khi deploy Render Free.
   - Giữ cơ chế Store trừu tượng (`MongoStore` khi có `MONGODB_URI`, fallback `JsonStore` cho pytest local/offline).

---

## 2. Hướng dẫn Setup Chi tiết (Miễn phí hàng tháng)

### Bước 1: Setup Gmail SMTP (App Password) — Miễn phí ~500 email/ngày
1. Đăng nhập tài khoản Google (Gmail) muốn dùng làm **email gửi cảnh báo**.
2. Truy cập [myaccount.google.com/security](https://myaccount.google.com/security) → Bật **Xác minh 2 bước (2-Step Verification)**.
3. Sau khi bật 2FA, truy cập [myaccount.google.com/apppasswords](https://myaccount.google.com/apppasswords):
   - Nhập tên ứng dụng (ví dụ: `SmartHome Alert`) → Bấm **Create (Tạo)**.
   - Copy mật khẩu 16 ký tự hiện ra (dạng `xxxx xxxx xxxx xxxx`, khi điền bỏ dấu cách thành `xxxxxxxxxxxxxxxx`).
4. Điền vào `backend/.env` (khi chạy local) và **Environment Variables** trên Render Dashboard:
   ```env
   SMTP_HOST=smtp.gmail.com
   SMTP_PORT=587
   SMTP_USER=your_gmail@gmail.com
   SMTP_PASS=your16charapppassword
   SMTP_FROM="SmartHome Fire Alert <your_gmail@gmail.com>"
   ```
5. Kiểm tra: Trên App vào tab **Cài đặt**, nhập Email nhận cảnh báo và bật **Gửi Email khi có cháy**, sau đó gửi telemetry mẫu vượt ngưỡng qua `/api/iot/telemetry` để kiểm tra hộp thư đến (và mục Spam nếu lần đầu).

---

### Bước 2: Setup Bot Messenger (Facebook Graph Send API) — Miễn phí
> **Lưu ý quan trọng của Meta:** Khi Facebook App đang ở chế độ **Development Mode** (chưa qua App Review), Bot chỉ nhắn tin được cho các tài khoản Facebook được thêm vào mục **App Roles** (Admin / Developer / Tester) của App — rất phù hợp cho đồ án / gia đình dùng thử miễn phí mà không cần xét duyệt doanh nghiệp.

1. **Tạo Facebook Page**:
   - Tạo 1 Fanpage riêng (ví dụ: *SmartHome Cảnh Báo Nhà*) bằng tài khoản Facebook cá nhân.
2. **Tạo Facebook App**:
   - Vào [developers.facebook.com](https://developers.facebook.com/) → **My Apps → Create App** → Chọn loại **Other** → **Business** (hoặc **Consumer/Messaging**).
   - Trong App Dashboard, bấm **Add Product → Messenger → Set up**.
3. **Lấy Page Access Token**:
   - Trong mục **Messenger → API Setup (Access Tokens)**, chọn Fanpage vừa tạo → Bấm **Generate Token** → Copy chuỗi token này.
4. **Thêm người nhận (nếu dùng tài khoản Facebook khác)**:
   - Vào **App Roles → Roles → Add People → Testers**, mời tài khoản Facebook của người thân muốn nhận cảnh báo (người đó cần bấm chấp nhận lời mời tester tại [developers.facebook.com/requests](https://developers.facebook.com/requests)).
5. **Lấy PSID (Page-Scoped ID) của người nhận**:
   - Dùng tài khoản Facebook nhận cảnh báo mở Messenger và **gửi 1 tin nhắn bất kỳ** cho Fanpage vừa tạo (ví dụ: `"start"`).
   - Gọi API hoặc vào **Graph API Explorer** lấy danh sách hội thoại của Page để lấy `id` (PSID) của người gửi:
     ```bash
     curl "https://graph.facebook.com/v21.0/me/conversations?fields=participants&access_token=PAGE_ACCESS_TOKEN"
     ```
   - Lưu `PAGE_ACCESS_TOKEN` vào `backend/.env`:
     ```env
     MESSENGER_PAGE_ACCESS_TOKEN=EAAG...
     ```
   - Lưu `PSID` vào trường `messengerPsid` của user trên App (tab Cài đặt).
   - Khi có cháy, Backend sẽ gọi `POST https://graph.facebook.com/v21.0/me/messages?access_token=...` với `recipient: {"id": "<PSID>"}` và `messaging_type: "MESSAGE_TAG"`, `tag: "CONFIRMED_EVENT_UPDATE"` (hoặc `"ACCOUNT_UPDATE"`).

---

### Bước 3: Setup MongoDB Atlas (Free M0 — 512MB vĩnh viễn)
1. Đăng ký/Đăng nhập [mongodb.com/atlas](https://www.mongodb.com/atlas).
2. Tạo Cluster mới → Chọn gói **M0 FREE** (chọn region Singapore `ap-southeast-1` cho gần Việt Nam/Render).
3. Vào **Database Access → Add New Database User** → Tạo username + password (lưu lại password).
4. Vào **Network Access → Add IP Address** → Chọn **Allow Access from Anywhere (`0.0.0.0/0`)** (vì Render Free không cố định IP outbound).
5. Vào **Database → Connect → Drivers (Python)** → Copy chuỗi `mongodb+srv://<user>:<password>@cluster0.xxxx.mongodb.net/?retryWrites=true&w=majority`.
6. Thêm `pymongo>=4.10.0` (và `dnspython`) vào `backend/requirements.txt`, sau đó thêm vào `backend/.env` & Render Environment Variables:
   ```env
   MONGODB_URI=mongodb+srv://<user>:<password>@cluster0.xxxx.mongodb.net/smarthome?retryWrites=true&w=majority
   MONGODB_DB=smarthome
   ```

---

## 3. Thứ tự Thực hiện Đề xuất cho Ngày mai
1. **Bước 1 (Backend Store & Cleanup)**: Chuyển `store.py` sang hỗ trợ MongoDB (`MONGODB_URI`) + fallback `JsonStore`; xóa `powerWatts`/`todayKwh`/`powerKwh`, xóa `/api/alerts/fire/simulate`, xóa RFID & `pulseSeconds`.
2. **Bước 2 (Backend Logic & Bảo mật)**:
   - Viết logic `device.autoRule` trong `ingest_telemetry`.
   - Thêm đồng bộ `SETPIN` & `uartLine` đầy đủ cho command queue (`/api/iot/commands`).
   - Thêm kênh gửi **Messenger Bot** vào `notifications.py` (kèm Gmail SMTP đã có) + Push Notification (Expo Push).
   - Thêm `ADMIN_SECRET` bảo vệ `/admin` và hoàn thiện nút Sửa/Xóa/Cấp lại Token trên `admin_portal.py`.
   - Cập nhật & chạy `pytest` (`backend/tests/test_api.py`).
3. **Bước 3 (Mobile App)**:
   - Xóa UI công suất/kWh và `fire_trigger` / RFID / `pulseSeconds` thừa; sửa `stats.tsx` (`gasLevel`).
   - Mở lại UI Cấu hình kết nối + Device Token + Messenger PSID + Đổi mật khẩu trong `settings.tsx`.
   - Hoàn thiện render đủ Widget tùy chỉnh & Scenes không hardcode trong `index.tsx`.
   - Tích hợp `expo-notifications` đăng ký Push Token.
4. **Bước 4 (Firmware ESP8266)**: Cập nhật `docs/esp8266_smarthome.ino` dùng `ArduinoJson` để đọc nhiều lệnh, đẩy UART xuống STM32 và gọi `/api/iot/commands/ack`.
5. **Bước 5 (Test thực tế)**: Cấu hình `.env` (Gmail App Password, Messenger Token, MongoDB Atlas) → bắn `curl` / script test vào `POST /api/iot/telemetry` để kiểm tra cảnh báo cháy gửi Email + Messenger + Push Notification.
