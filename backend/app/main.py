from __future__ import annotations

import asyncio
import os
import re
import secrets
import time
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any

import jwt
from dotenv import load_dotenv
from fastapi import (
    Depends,
    FastAPI,
    Header,
    HTTPException,
    Query,
    Request,
    WebSocket,
    WebSocketDisconnect,
)
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import HTMLResponse, RedirectResponse

from .admin_portal import render_admin_html, render_hardware_guide_html
from .auth_utils import hash_secret, verify_secret
from .iot_service import IotService
from .models import (
    AdminUserCreateRequest,
    AdminUserPatchRequest,
    AutomationRuleCreate,
    AutomationRulePatch,
    ChangePinRequest,
    CommandAckRequest,
    CreateDeviceRequest,
    DashboardWidgetCreate,
    DashboardWidgetPatch,
    DevicePatchRequest,
    FireSimulateRequest,
    HardwareUpdateRequest,
    LockConfigRequest,
    LockToggleRequest,
    LoginRequest,
    ProfileUpdateRequest,
    PushTokenRequest,
    RegisterRequest,
    RfidCardCreateRequest,
    SimulatorToggleRequest,
    TelemetryIngestRequest,
    UartCommandRequest,
)
from .store import JsonStore, create_clean_workspace, now_iso

load_dotenv()

SWAGGER_DESCRIPTION = """
API chính thức cho hệ thống **SmartHome** (App Android + Backend Python FastAPI + Phần cứng STM32/ESP8266).

### Tài liệu dành cho Team Hardware
1. **Xác thực phần cứng**: Truyền header `x-device-token` (lấy trong trang [/admin](/admin)) hoặc `targetUser: "user1"` trong body/query.
2. **Đẩy dữ liệu cảm biến**: `POST /api/iot/telemetry` (hỗ trợ JSON trực tiếp hoặc chuỗi UART thô `ENV:<t*10>,<h*10>,<gas>,<smoke>`).
3. **Nhận lệnh điều khiển từ App**: `GET /api/iot/commands` (ESP8266 poll mỗi 1-2s để nhận lệnh bật/tắt đèn, mở khóa cửa, tắt còi).
4. **Xác nhận lệnh**: `POST /api/iot/commands/ack` sau khi phần cứng thực thi xong.
5. **Tài khoản sạch không mockup**: `user1` (`user1@smarthome.vn` / `123456`) với token phần cứng `sh_user1_hw_token`.
"""

OPENAPI_TAGS = [
    {'name': 'Hardware IoT', 'description': 'Endpoints cho ESP8266 / STM32 đẩy telemetry & nhận lệnh điều khiển'},
    {'name': 'Admin Users', 'description': 'Tạo và quản lý tài khoản user & Device Token'},
    {'name': 'Auth', 'description': 'Đăng nhập / Đăng ký / Hồ sơ nhận cảnh báo SMS & Email'},
    {'name': 'Devices', 'description': 'Quản lý và bật/tắt công tắc, thiết bị trong nhà'},
    {'name': 'Door Lock', 'description': 'Điều khiển khóa cửa chính và đổi mật khẩu PIN'},
    {'name': 'Alerts & Rules', 'description': 'Trung tâm báo cháy, khói, gas và quy tắc tự động'},
    {'name': 'Dashboard', 'description': 'Cấu hình widget và thông số phần cứng'},
]


def _jwt_secret() -> str:
    return os.getenv('JWT_SECRET', 'smarthome-dev-secret-change-in-production').strip()


def sign_auth_token(user_id: str, email: str) -> str:
    now = int(time.time())
    payload = {'userId': user_id, 'email': email, 'iat': now, 'exp': now + 7 * 24 * 3600}
    return jwt.encode(payload, _jwt_secret(), algorithm='HS256')


def decode_auth_token(token: str) -> dict[str, Any]:
    return jwt.decode(token, _jwt_secret(), algorithms=['HS256'])


def get_current_user_claims(authorization: str | None = Header(default=None)) -> dict[str, Any]:
    if not authorization or not authorization.startswith('Bearer '):
        raise HTTPException(status_code=401, detail='Yêu cầu đăng nhập (thiếu token).')
    token = authorization[len('Bearer '):].strip()
    try:
        return decode_auth_token(token)
    except Exception:
        raise HTTPException(status_code=401, detail='Phiên đăng nhập đã hết hạn hoặc không hợp lệ.')


def create_app(db_path: str | Path | None = None, enable_simulator_loop: bool = True) -> FastAPI:
    store = JsonStore(db_path)
    iot_service = IotService(store)

    @asynccontextmanager
    async def lifespan(_app: FastAPI):
        task: asyncio.Task[None] | None = None
        if enable_simulator_loop:
            async def _loop() -> None:
                while True:
                    await asyncio.sleep(4)
                    await iot_service.tick_simulator()

            task = asyncio.create_task(_loop())
        try:
            yield
        finally:
            if task is not None:
                task.cancel()
                try:
                    await task
                except asyncio.CancelledError:
                    pass

    app = FastAPI(
        title='SmartHome IoT API',
        description=SWAGGER_DESCRIPTION,
        version='1.1.0',
        openapi_tags=OPENAPI_TAGS,
        docs_url='/docs',
        redoc_url='/redoc',
        lifespan=lifespan,
    )
    app.state.store = store
    app.state.iot_service = iot_service

    app.add_middleware(
        CORSMiddleware,
        allow_origins=['*'],
        allow_credentials=True,
        allow_methods=['*'],
        allow_headers=['*'],
    )

    @app.get('/', include_in_schema=False)
    async def root_redirect() -> RedirectResponse:
        return RedirectResponse(url='/admin')

    @app.get('/admin', response_class=HTMLResponse, include_in_schema=False)
    @app.get('/users', response_class=HTMLResponse, include_in_schema=False)
    async def admin_portal_page() -> HTMLResponse:
        return HTMLResponse(content=render_admin_html())

    @app.get('/hardware-guide', response_class=HTMLResponse, include_in_schema=False)
    async def hardware_guide_page(request: Request) -> HTMLResponse:
        base_url = str(request.base_url).rstrip('/')
        return HTMLResponse(content=render_hardware_guide_html(base_url))

    @app.get('/health', tags=['Hardware IoT'], summary='Kiểm tra trạng thái Server')
    async def health() -> dict[str, Any]:
        return {
            'status': 'ok',
            'service': 'smarthome-python-backend',
            'storage': store.storage_backend,
            'mongoDb': store.mongo_db_name or None,
            'mongoCollection': store.mongo_collection_name or None,
            'simulatorEnabled': iot_service.simulator_enabled,
            'timestamp': now_iso(),
        }

    # --- Admin User Management Routes ---
    @app.get(
        '/api/admin/users',
        tags=['Admin Users'],
        summary='Lấy danh sách tài khoản User & Device Token',
    )
    async def admin_list_users() -> dict[str, Any]:
        items: list[dict[str, Any]] = []
        for u in store.data.get('users', []):
            ws = store.get_workspace(u['id'])
            sensors = ws.get('sensors', {})
            items.append({
                **store.to_public_user(u),
                'dataMode': u.get('dataMode', 'demo' if u['id'] == 'user-demo-1' else 'clean'),
                'deviceToken': ws.get('hardware', {}).get('authToken', ''),
                'hardwareSeen': bool(sensors.get('lastHardwareSeenAt')) and sensors.get('source') == 'hardware',
                'deviceCount': len(ws.get('devices', [])),
                'lastTemperature': sensors.get('temperature', 0),
                'lastHumidity': sensors.get('humidity', 0),
            })
        return {'users': items}

    @app.post(
        '/api/admin/users',
        status_code=201,
        tags=['Admin Users'],
        summary='Tạo tài khoản User mới (tùy chọn Clean Mode không mockup)',
    )
    async def admin_create_user(body: AdminUserCreateRequest) -> dict[str, Any]:
        normalized_email = body.email.strip().lower()
        clean_username = (body.username or normalized_email.split('@')[0]).strip().lower()
        if not normalized_email or len(body.password) < 6:
            raise HTTPException(status_code=400, detail='Vui lòng nhập email/tên đăng nhập và mật khẩu tối thiểu 6 ký tự.')
        if store.find_user(normalized_email) or (clean_username and store.find_user(clean_username)):
            raise HTTPException(status_code=409, detail='Tài khoản hoặc email này đã tồn tại.')

        user_id = f'user-{int(time.time() * 1000)}-{secrets.token_hex(2)}'
        device_token = f'sh_{re.sub(r"[^a-z0-9]", "", clean_username) or "dev"}_{secrets.token_hex(4)}'
        new_user = {
            'id': user_id,
            'username': clean_username,
            'name': (body.name or clean_username).strip(),
            'email': normalized_email,
            'passwordHash': hash_secret(body.password),
            'phone': body.phone.strip(),
            'alertEmail': (body.alertEmail or normalized_email).strip(),
            'smsEnabled': bool(body.smsEnabled and body.phone.strip()),
            'emailEnabled': bool(body.emailEnabled),
            'messengerPsid': body.messengerPsid.strip(),
            'messengerEnabled': bool(body.messengerEnabled and body.messengerPsid.strip()),
            'pushEnabled': bool(body.pushEnabled),
            'expoPushTokens': [],
            'dataMode': 'clean',
            'createdAt': now_iso(),
        }
        store.data['users'].append(new_user)
        store.data.setdefault('workspaces', {})[user_id] = create_clean_workspace(
            username=clean_username,
            door_pin=body.doorPin,
            device_token=device_token,
        )
        store.save()
        return {
            'user': store.to_public_user(new_user),
            'deviceToken': device_token,
        }

    @app.patch(
        '/api/admin/users/{user_id}',
        tags=['Admin Users'],
        summary='Cập nhật thông tin user hoặc tạo lại Device Token',
    )
    async def admin_patch_user(user_id: str, body: AdminUserPatchRequest) -> dict[str, Any]:
        user = store.find_user(user_id)
        if not user:
            raise HTTPException(status_code=404, detail='Không tìm thấy tài khoản.')
        if body.name is not None and body.name.strip():
            user['name'] = body.name.strip()
        if body.phone is not None:
            user['phone'] = body.phone.strip()
        if body.alertEmail is not None:
            user['alertEmail'] = body.alertEmail.strip()
        if body.messengerPsid is not None:
            user['messengerPsid'] = body.messengerPsid.strip()
        if body.messengerEnabled is not None:
            user['messengerEnabled'] = body.messengerEnabled
        if body.pushEnabled is not None:
            user['pushEnabled'] = body.pushEnabled
        if body.password is not None:
            user['passwordHash'] = hash_secret(body.password)

        ws = store.get_workspace(user['id'])
        if body.regenerateDeviceToken:
            ws.setdefault('hardware', {})['authToken'] = 'sh_' + secrets.token_hex(10)
        store.save()
        return {
            'user': store.to_public_user(user),
            'deviceToken': ws.get('hardware', {}).get('authToken', ''),
        }

    @app.delete(
        '/api/admin/users/{user_id}',
        tags=['Admin Users'],
        summary='Xóa tài khoản User',
    )
    async def admin_delete_user(user_id: str) -> dict[str, Any]:
        if user_id == 'user-demo-1':
            raise HTTPException(status_code=400, detail='Không thể xóa tài khoản mặc định hệ thống.')
        users = store.data.get('users', [])
        next_users = [u for u in users if u['id'] != user_id]
        if len(next_users) == len(users):
            raise HTTPException(status_code=404, detail='Không tìm thấy tài khoản.')
        store.data['users'] = next_users
        store.data.get('workspaces', {}).pop(user_id, None)
        store.save()
        return {'deletedUserId': user_id}

    # --- Auth Routes ---
    @app.post('/api/auth/register', status_code=201, tags=['Auth'])
    async def register(body: RegisterRequest) -> dict[str, Any]:
        normalized_email = body.email.strip().lower()
        clean_username = normalized_email.split('@')[0]
        if not normalized_email or len(body.password) < 6:
            raise HTTPException(
                status_code=400,
                detail='Vui lòng nhập đầy đủ email và mật khẩu (tối thiểu 6 ký tự).',
            )
        if store.find_user(normalized_email):
            raise HTTPException(status_code=409, detail='Email này đã được đăng ký.')

        resolved_name = body.name.strip() or clean_username
        user_id = f'user-{int(time.time() * 1000)}-{secrets.token_hex(2)}'
        expo_tokens = [body.expoPushToken.strip()] if body.expoPushToken.strip() else []
        new_user = {
            'id': user_id,
            'username': clean_username,
            'name': resolved_name,
            'email': normalized_email,
            'passwordHash': hash_secret(body.password),
            'phone': body.phone.strip(),
            'alertEmail': (body.alertEmail or normalized_email).strip(),
            'smsEnabled': bool(body.phone.strip()),
            'emailEnabled': True,
            'messengerPsid': body.messengerPsid.strip(),
            'messengerEnabled': bool(body.messengerPsid.strip()),
            'pushEnabled': True,
            'expoPushTokens': expo_tokens,
            'dataMode': 'clean',
            'createdAt': now_iso(),
        }
        store.data['users'].append(new_user)
        store.data.setdefault('workspaces', {})[user_id] = create_clean_workspace(username=clean_username)
        store.save()
        token = sign_auth_token(new_user['id'], new_user['email'])
        return {'token': token, 'user': store.to_public_user(new_user)}

    @app.post('/api/auth/login', tags=['Auth'], summary='Đăng nhập (hỗ trợ cả email hoặc username như user1)')
    async def login(body: LoginRequest) -> dict[str, Any]:
        user = store.find_user(body.email)
        if not user or not verify_secret(body.password, user['passwordHash']):
            raise HTTPException(status_code=401, detail='Email hoặc mật khẩu không chính xác.')
        token = sign_auth_token(user['id'], user['email'])
        return {'token': token, 'user': store.to_public_user(user)}

    @app.get('/api/auth/me', tags=['Auth'])
    async def me(claims: dict[str, Any] = Depends(get_current_user_claims)) -> dict[str, Any]:
        user = next((u for u in store.data['users'] if u['id'] == claims.get('userId')), None)
        if not user:
            raise HTTPException(status_code=404, detail='Không tìm thấy tài khoản.')
        return {'user': store.to_public_user(user)}

    @app.patch('/api/auth/profile', tags=['Auth'])
    async def update_profile(
        body: ProfileUpdateRequest,
        claims: dict[str, Any] = Depends(get_current_user_claims),
    ) -> dict[str, Any]:
        user = next((u for u in store.data['users'] if u['id'] == claims.get('userId')), None)
        if not user:
            raise HTTPException(status_code=404, detail='Không tìm thấy tài khoản.')

        if body.name is not None and body.name.strip():
            user['name'] = body.name.strip()
        if body.phone is not None:
            user['phone'] = body.phone.strip()
        if body.alertEmail is not None:
            user['alertEmail'] = body.alertEmail.strip()
        if body.smsEnabled is not None:
            user['smsEnabled'] = body.smsEnabled
        if body.emailEnabled is not None:
            user['emailEnabled'] = body.emailEnabled
        if body.messengerPsid is not None:
            user['messengerPsid'] = body.messengerPsid.strip()
        if body.messengerEnabled is not None:
            user['messengerEnabled'] = body.messengerEnabled
        if body.pushEnabled is not None:
            user['pushEnabled'] = body.pushEnabled
        if body.expoPushToken is not None:
            clean_push = body.expoPushToken.strip()
            if clean_push:
                tokens = [str(t).strip() for t in user.get('expoPushTokens', []) if str(t).strip()]
                if clean_push not in tokens:
                    tokens.append(clean_push)
                user['expoPushTokens'] = tokens[-5:]

        store.save()
        return {'user': store.to_public_user(user)}

    @app.post('/api/auth/push-token', tags=['Auth'])
    async def register_push_token(
        body: PushTokenRequest,
        claims: dict[str, Any] = Depends(get_current_user_claims),
    ) -> dict[str, Any]:
        user = next((u for u in store.data['users'] if u['id'] == claims.get('userId')), None)
        if not user:
            raise HTTPException(status_code=404, detail='Không tìm thấy tài khoản.')
        clean_push = body.expoPushToken.strip()
        tokens = [str(t).strip() for t in user.get('expoPushTokens', []) if str(t).strip()]
        if clean_push not in tokens:
            tokens.append(clean_push)
        user['expoPushTokens'] = tokens[-5:]
        store.save()
        return {'user': store.to_public_user(user)}

    # --- Devices & Telemetry Routes ---
    @app.get('/api/devices', tags=['Devices'])
    async def get_devices(claims: dict[str, Any] = Depends(get_current_user_claims)) -> dict[str, Any]:
        return iot_service.get_public_snapshot(user_id=claims.get('userId'))

    @app.post('/api/devices', status_code=201, tags=['Devices'])
    async def create_device(
        body: CreateDeviceRequest,
        claims: dict[str, Any] = Depends(get_current_user_claims),
    ) -> dict[str, Any]:
        if not body.name.strip():
            raise HTTPException(status_code=400, detail='Vui lòng nhập tên thiết bị.')
        device = await iot_service.create_device(
            name=body.name,
            room=body.room,
            device_type=body.type,
            gpio_pin=body.gpioPin,
            power_watts=body.powerWatts,
            user_id=claims.get('userId'),
        )
        return {'device': device}

    @app.patch('/api/devices/{device_id}', tags=['Devices'])
    async def patch_device(
        device_id: str,
        body: DevicePatchRequest,
        claims: dict[str, Any] = Depends(get_current_user_claims),
    ) -> dict[str, Any]:
        updated = await iot_service.update_device(
            device_id,
            is_on=body.isOn,
            level=body.level,
            name=body.name,
            room=body.room,
            device_type=body.type,
            gpio_pin=body.gpioPin,
            power_watts=body.powerWatts,
            auto_rule=body.autoRule.model_dump() if body.autoRule else None,
            user_id=claims.get('userId'),
        )
        if not updated:
            raise HTTPException(status_code=404, detail='Không tìm thấy thiết bị.')
        return {'device': updated}

    @app.delete('/api/devices/{device_id}', tags=['Devices'])
    async def delete_device(
        device_id: str,
        claims: dict[str, Any] = Depends(get_current_user_claims),
    ) -> dict[str, Any]:
        deleted = await iot_service.delete_device(device_id, user_id=claims.get('userId'))
        if not deleted:
            raise HTTPException(status_code=404, detail='Không tìm thấy thiết bị.')
        return {'deletedId': device_id}

    # --- Smart Door Lock Routes ---
    @app.get('/api/lock', tags=['Door Lock'])
    async def get_lock(claims: dict[str, Any] = Depends(get_current_user_claims)) -> dict[str, Any]:
        uid = claims.get('userId')
        lock = iot_service.sync_door_timers(user_id=uid)
        ws = store.get_workspace(uid)
        safe_lock = {k: v for k, v in lock.items() if k != 'pinHash'}
        return {'doorLock': safe_lock, 'eventLog': ws.get('eventLog', [])}

    @app.post('/api/lock/toggle', tags=['Door Lock'])
    async def toggle_lock(
        body: LockToggleRequest,
        claims: dict[str, Any] = Depends(get_current_user_claims),
    ) -> dict[str, Any]:
        uid = claims.get('userId')
        ws = store.get_workspace(uid)
        lock = iot_service.sync_door_timers(user_id=uid)
        now_ts = time.time()

        if body.commandTimestamp is not None and (now_ts - float(body.commandTimestamp)) > 10.0:
            raise HTTPException(status_code=408, detail='Lệnh mở cửa đã quá hạn 10 giây, vui lòng thử lại.')

        desired_locked = body.isLocked if body.isLocked is not None else not lock['isLocked']
        source = (body.source or 'APP').upper()
        user = next((u for u in store.data['users'] if u['id'] == uid), None)
        actor = user['name'] if user else claims.get('email', 'Chủ nhà')

        if not desired_locked:
            locked_until = lock.get('appLockedUntil')
            if locked_until and now_ts < float(locked_until):
                rem = int(float(locked_until) - now_ts) + 1
                raise HTTPException(
                    status_code=423,
                    detail=f'Đã khóa lệnh mở từ app do sai mã 5 lần (còn {rem}s). Thẻ RFID/phím D vẫn mở được.',
                )

            rest_until = lock.get('restUntil')
            if rest_until and now_ts < float(rest_until):
                rem = int(float(rest_until) - now_ts) + 1
                raise HTTPException(
                    status_code=429,
                    detail=f'Cửa vừa đóng, vui lòng đợi {rem}s trước khi mở lại.',
                )

            async def _record_failed_pin_attempt(detail_msg: str | None = None) -> None:
                attempts = int(lock.get('failedAttempts', 0)) + 1
                lock['failedAttempts'] = attempts
                if attempts >= 5:
                    lock['appLockedUntil'] = now_ts + 60.0
                    lock['doorState'] = 'LOCKED'
                    iot_service.append_event('PINLOCK', 'APP', 'Sai mã cửa từ app 5 lần: khóa mở cửa từ app 60 giây', user_id=uid)
                    await iot_service._create_and_dispatch_fire_alert(
                        'pin_lock',
                        'Cảnh báo an ninh: Sai mã PIN mở cửa 5 lần liên tiếp, đã khóa 60 giây.',
                        user_id=uid,
                    )
                else:
                    iot_service.append_event('PINFAIL', 'APP', f'Sai mã cửa từ app (lần {attempts}/5)', user_id=uid)
                store.save()
                safe_lock = {k: v for k, v in lock.items() if k != 'pinHash'}
                await iot_service.broadcast('lock_updated', safe_lock, user_id=uid)
                raise HTTPException(
                    status_code=403,
                    detail='Sai mã 5 lần! Đã khóa mở cửa từ app trong 60 giây (PINLOCK).'
                    if attempts >= 5
                    else detail_msg or f'Mã PIN khóa cửa không đúng ({attempts}/5 lần).',
                )

            enqueue_unlock_pin = body.pin.strip() if body.pin else None
            if source == 'APP':
                if not enqueue_unlock_pin:
                    raise HTTPException(status_code=400, detail='Mở cửa từ app bắt buộc phải nhập mã PIN cửa.')
                if iot_service.has_hardware_link(uid) and re.fullmatch(r'\d{4,6}', enqueue_unlock_pin):
                    pulse_sec = int(lock.get('pulseSeconds', 3))
                    cmd = iot_service.enqueue_hardware_command(
                        'DOOR',
                        {
                            'isLocked': False,
                            'pulseSeconds': pulse_sec,
                            'source': source,
                            'pin': enqueue_unlock_pin,
                            'uartLine': f'CMD:{{id}},UNLOCK,{enqueue_unlock_pin}',
                        },
                        user_id=uid,
                    )
                    fut = iot_service.register_command_waiter(cmd['id'])
                    store.save()
                    try:
                        hw_status = await asyncio.wait_for(fut, timeout=6.0)
                    except asyncio.TimeoutError:
                        iot_service.cancel_command_waiter(cmd['id'], remove_from_queue=True, user_id=uid)
                        raise HTTPException(
                            status_code=504,
                            detail='Phần cứng STM32 không phản hồi kịp thời. Vui lòng thử lại.',
                        )
                    if hw_status == 'OK':
                        # Sync backend hash with the hardware PIN that STM32 accepted
                        lock['pinHash'] = hash_secret(enqueue_unlock_pin)
                        lock['pinLength'] = len(enqueue_unlock_pin)
                        lock['mustChangeDefaultPin'] = enqueue_unlock_pin == '1234'
                        enqueue_unlock_pin = None
                    elif hw_status == 'BUSY':
                        raise HTTPException(
                            status_code=429,
                            detail='Chốt cửa STM32 đang nghỉ giữa 2 lần mở, vui lòng đợi vài giây.',
                        )
                    elif hw_status == 'TIMEOUT':
                        raise HTTPException(
                            status_code=504,
                            detail='Lệnh mở cửa xuống STM32 bị quá thời gian (TIMEOUT).',
                        )
                    else:
                        await _record_failed_pin_attempt(
                            'Phần cứng STM32 từ chối mở cửa: sai mã PIN hoặc chưa đổi mã mặc định (1234).'
                        )
                elif not verify_secret(enqueue_unlock_pin, lock['pinHash']):
                    await _record_failed_pin_attempt()

            lock['failedAttempts'] = 0
            lock['appLockedUntil'] = None
            lock = iot_service.trigger_door_pulse(
                source=source,
                reason=f'{actor} ({source})',
                user_id=uid,
                pin=enqueue_unlock_pin,
            )
        else:
            lock['isLocked'] = True
            lock['pulseUntil'] = None
            lock['doorState'] = 'IDLE'
            lock['lastChangedAt'] = now_iso()
            lock['lastActionBy'] = actor
            store.save()

        safe_lock = {k: v for k, v in lock.items() if k != 'pinHash'}
        await iot_service.broadcast('lock_updated', safe_lock, user_id=uid)
        return {'doorLock': safe_lock, 'eventLog': ws.get('eventLog', [])}

    @app.post('/api/lock/change-pin', tags=['Door Lock'])
    async def change_pin(
        body: ChangePinRequest,
        request: Request,
        claims: dict[str, Any] = Depends(get_current_user_claims),
    ) -> dict[str, Any]:
        if not body.currentPin or not body.newPin:
            raise HTTPException(status_code=400, detail='Vui lòng nhập mã PIN hiện tại và mã PIN mới.')
        if not re.fullmatch(r'\d{4,6}', body.newPin):
            raise HTTPException(status_code=400, detail='Mã PIN mới phải gồm 4 đến 6 chữ số.')
        if body.newPin == '1234':
            raise HTTPException(status_code=400, detail='Mã PIN mới phải khác mã mặc định 1234.')

        ua = request.headers.get('user-agent', '').lower()
        is_esp_kit = 'esp8266httpclient' in ua
        if not is_esp_kit and body.currentPin == body.newPin:
            raise HTTPException(status_code=400, detail='Mã PIN mới phải khác mã PIN hiện tại.')

        uid = claims.get('userId')
        ws = store.get_workspace(uid)
        lock = ws['doorLock']
        user = next((u for u in store.data['users'] if u['id'] == uid), None)
        actor = user['name'] if user else claims.get('email', 'Chủ nhà')

        if is_esp_kit:
            lock['pinHash'] = hash_secret(body.newPin)
            lock['pinLength'] = len(body.newPin)
            lock['mustChangeDefaultPin'] = False
            lock['failedAttempts'] = 0
            lock['appLockedUntil'] = None
            lock['lastChangedAt'] = now_iso()
            lock['lastActionBy'] = 'Kit STM32 (Menu)'
            iot_service.append_event('SETPIN', 'HARDWARE', 'Đồng bộ đổi mật khẩu cửa từ kit STM32', user_id=uid)
            store.save()
        elif iot_service.has_hardware_link(uid):
            cmd = iot_service.enqueue_hardware_command(
                'SETPIN',
                {'oldPin': body.currentPin, 'newPin': body.newPin},
                user_id=uid,
            )
            fut = iot_service.register_command_waiter(cmd['id'])
            store.save()
            try:
                hw_status = await asyncio.wait_for(fut, timeout=6.0)
            except asyncio.TimeoutError:
                iot_service.cancel_command_waiter(cmd['id'], remove_from_queue=True, user_id=uid)
                raise HTTPException(
                    status_code=504,
                    detail='Phần cứng STM32 không phản hồi kịp thời khi đổi mã PIN (TIMEOUT).',
                )
            if hw_status == 'BUSY':
                raise HTTPException(status_code=429, detail='Phần cứng STM32 đang bận, vui lòng thử lại.')
            if hw_status == 'TIMEOUT':
                raise HTTPException(status_code=504, detail='Lệnh đổi mã PIN xuống STM32 bị quá thời gian (TIMEOUT).')
            if hw_status != 'OK':
                raise HTTPException(
                    status_code=403,
                    detail='Phần cứng STM32 từ chối đổi mã PIN (mã hiện tại sai hoặc mã mới không hợp lệ).',
                )
            lock['pinHash'] = hash_secret(body.newPin)
            lock['pinLength'] = len(body.newPin)
            lock['mustChangeDefaultPin'] = False
            lock['failedAttempts'] = 0
            lock['appLockedUntil'] = None
            lock['lastChangedAt'] = now_iso()
            lock['lastActionBy'] = actor
            iot_service.append_event('SETPIN', 'APP', 'Đã đổi mật khẩu cửa đồng bộ với STM32', user_id=uid)
            store.save()
        elif verify_secret(body.currentPin, lock['pinHash']):
            cmd = iot_service.enqueue_hardware_command(
                'SETPIN',
                {'oldPin': body.currentPin, 'newPin': body.newPin},
                user_id=uid,
            )
            iot_service.save_pin_backup(cmd['id'], lock)
            lock['pinHash'] = hash_secret(body.newPin)
            lock['pinLength'] = len(body.newPin)
            lock['mustChangeDefaultPin'] = False
            lock['failedAttempts'] = 0
            lock['appLockedUntil'] = None
            lock['lastChangedAt'] = now_iso()
            lock['lastActionBy'] = actor
            iot_service.append_event('SETPIN', 'APP', 'Đã đổi mật khẩu cửa (băm có salt)', user_id=uid)
            store.save()
        else:
            raise HTTPException(status_code=403, detail='Mã PIN hiện tại không chính xác.')

        safe_lock = {k: v for k, v in lock.items() if k != 'pinHash'}
        await iot_service.broadcast('lock_updated', safe_lock, user_id=uid)
        return {
            'success': True,
            'message': 'Đổi mật khẩu khóa cửa thông minh thành công.',
            'doorLock': safe_lock,
        }

    @app.patch('/api/lock/config', tags=['Door Lock'])
    async def update_lock_config(
        body: LockConfigRequest,
        claims: dict[str, Any] = Depends(get_current_user_claims),
    ) -> dict[str, Any]:
        uid = claims.get('userId')
        lock = store.get_workspace(uid)['doorLock']
        lock['pulseSeconds'] = body.pulseSeconds
        store.save()
        safe_lock = {k: v for k, v in lock.items() if k != 'pinHash'}
        await iot_service.broadcast('lock_updated', safe_lock, user_id=uid)
        return {'doorLock': safe_lock}

    @app.post('/api/lock/rfid', status_code=201, tags=['Door Lock'])
    async def add_rfid_card(
        body: RfidCardCreateRequest,
        claims: dict[str, Any] = Depends(get_current_user_claims),
    ) -> dict[str, Any]:
        uid = claims.get('userId')
        lock = store.get_workspace(uid)['doorLock']
        cards = lock.setdefault('rfidCards', [])
        if len(cards) >= 20:
            raise HTTPException(status_code=400, detail='EEPROM chỉ lưu tối đa 20 thẻ RFID.')
        card_uid = re.sub(r'[^0-9A-Fa-f]', '', body.uid).upper()
        if len(card_uid) < 4:
            raise HTTPException(status_code=400, detail='UID thẻ RFID phải là chuỗi HEX hợp lệ (tối thiểu 4 ký tự).')
        if any(c['uid'] == card_uid for c in cards):
            raise HTTPException(status_code=409, detail='UID thẻ này đã tồn tại trong bộ nhớ.')
        card = {'uid': card_uid, 'label': body.label.strip(), 'addedAt': now_iso()}
        cards.append(card)
        iot_service.append_event('CARD_ADD', 'APP', f'Thêm thẻ RFID {card_uid} ({card["label"]})', user_id=uid)
        store.save()
        safe_lock = {k: v for k, v in lock.items() if k != 'pinHash'}
        await iot_service.broadcast('lock_updated', safe_lock, user_id=uid)
        return {'doorLock': safe_lock, 'card': card}

    @app.delete('/api/lock/rfid/{card_uid}', tags=['Door Lock'])
    async def delete_rfid_card(
        card_uid: str,
        claims: dict[str, Any] = Depends(get_current_user_claims),
    ) -> dict[str, Any]:
        uid = claims.get('userId')
        lock = store.get_workspace(uid)['doorLock']
        cards = lock.setdefault('rfidCards', [])
        clean_uid = card_uid.strip().upper()
        next_cards = [c for c in cards if c['uid'] != clean_uid]
        if len(next_cards) == len(cards):
            raise HTTPException(status_code=404, detail='Không tìm thấy thẻ RFID.')
        lock['rfidCards'] = next_cards
        iot_service.append_event('CARD_DEL', 'APP', f'Xóa thẻ RFID {clean_uid}', user_id=uid)
        store.save()
        safe_lock = {k: v for k, v in lock.items() if k != 'pinHash'}
        await iot_service.broadcast('lock_updated', safe_lock, user_id=uid)
        return {'doorLock': safe_lock, 'deletedUid': clean_uid}

    # --- Fire / Gas Alerts & Event Log Routes ---
    @app.get('/api/alerts', tags=['Alerts & Rules'])
    async def get_alerts(claims: dict[str, Any] = Depends(get_current_user_claims)) -> dict[str, Any]:
        snapshot = iot_service.get_public_snapshot(user_id=claims.get('userId'))
        return {
            'fireAlertActive': snapshot['sensors']['fireAlertActive'],
            'sensors': snapshot['sensors'],
            'alerts': snapshot['alerts'],
            'eventLog': snapshot['eventLog'],
        }

    @app.post('/api/alerts/fire/simulate', status_code=201, tags=['Alerts & Rules'])
    async def simulate_fire(
        body: FireSimulateRequest | None = None,
        claims: dict[str, Any] = Depends(get_current_user_claims),
    ) -> dict[str, Any]:
        uid = claims.get('userId')
        reason = body.reason if body else None
        mode = body.mode if body and body.mode else 'fire'
        alert = await iot_service.simulate_fire_alert(reason, mode=mode, user_id=uid)
        return {'alert': alert, 'sensors': store.get_workspace(uid)['sensors']}

    @app.post('/api/alerts/fire/resolve', tags=['Alerts & Rules'])
    async def resolve_fire(claims: dict[str, Any] = Depends(get_current_user_claims)) -> dict[str, Any]:
        return await iot_service.resolve_fire_alert(user_id=claims.get('userId'))

    @app.post('/api/alerts/mute', tags=['Alerts & Rules'])
    async def mute_buzzer(claims: dict[str, Any] = Depends(get_current_user_claims)) -> dict[str, Any]:
        return await iot_service.mute_buzzer(user_id=claims.get('userId'))

    @app.post('/api/alerts/unmute', tags=['Alerts & Rules'])
    async def unmute_buzzer(claims: dict[str, Any] = Depends(get_current_user_claims)) -> dict[str, Any]:
        return await iot_service.unmute_buzzer(user_id=claims.get('userId'))

    # --- Hardware IoT Ingestion, Polling & UART Routes ---
    @app.post(
        '/api/iot/telemetry',
        tags=['Hardware IoT'],
        summary='Phần cứng đẩy dữ liệu cảm biến & trạng thái lên Server',
        description='ESP8266/STM32 gửi JSON (`temperature`, `humidity`, `gasLevel`, `smokeLevel`) hoặc `uartLine` (`ENV:...`, `STATE:...`, `EVT:...`). Truyền header `x-device-token` hoặc `targetUser` (ví dụ `user1`) để đẩy vào đúng tài khoản.',
    )
    async def ingest_telemetry(
        body: TelemetryIngestRequest,
        x_device_key: str | None = Header(default=None),
        x_device_token: str | None = Header(default=None, description='Device Token của user (vd: sh_user1_hw_token)'),
    ) -> dict[str, Any]:
        configured_key = os.getenv('IOT_DEVICE_KEY', '').strip()
        if configured_key and x_device_key != configured_key:
            raise HTTPException(status_code=401, detail='Invalid x-device-key')
        resolved_uid = store.resolve_hardware_user_id(
            device_token=x_device_token or body.deviceToken,
            target_user=body.targetUser,
        )
        return await iot_service.ingest_telemetry(
            temperature=body.temperature,
            humidity=body.humidity,
            smoke_level=body.smokeLevel,
            gas_level=body.gasLevel,
            flame_detected=body.flameDetected,
            sensor_fault=body.sensorFault,
            sensor_fault_detail=body.sensorFaultDetail,
            warmup_remaining_sec=body.warmupRemainingSec,
            uart_line=body.uartLine,
            light1=body.light1,
            light2=body.light2,
            door_locked=body.doorLocked,
            user_id=resolved_uid,
        )

    @app.get(
        '/api/iot/commands',
        tags=['Hardware IoT'],
        summary='Phần cứng lấy hàng đợi lệnh điều khiển từ App',
        description='ESP8266 gọi mỗi 1-2 giây với header `x-device-token` hoặc query `targetUser=user1` để nhận các lệnh bật/tắt thiết bị, mở cửa, tắt còi.',
    )
    async def get_iot_commands(
        targetUser: str | None = Query(default=None, description='Username/email (vd: user1) nếu không dùng x-device-token'),
        x_device_token: str | None = Header(default=None, description='Device Token của user (vd: sh_user1_hw_token)'),
    ) -> dict[str, Any]:
        resolved_uid = store.resolve_hardware_user_id(device_token=x_device_token, target_user=targetUser)
        return {
            'targetUserId': iot_service._workspace_key(resolved_uid),
            'commands': iot_service.get_queued_commands(user_id=resolved_uid),
            'timestamp': now_iso(),
        }

    @app.post(
        '/api/iot/commands/ack',
        tags=['Hardware IoT'],
        summary='Phần cứng xác nhận đã thực thi lệnh',
    )
    async def ack_iot_commands(
        body: CommandAckRequest,
        x_device_token: str | None = Header(default=None),
    ) -> dict[str, Any]:
        resolved_uid = store.resolve_hardware_user_id(device_token=x_device_token, target_user=body.targetUser)
        removed = await iot_service.ack_queued_commands(
            body.commandIds,
            results=[r.model_dump() for r in (body.results or [])],
            user_id=resolved_uid,
        )
        return {'acknowledged': removed}

    @app.get(
        '/api/iot/status',
        tags=['Hardware IoT'],
        summary='Xem nhanh trạng thái cảm biến & phần cứng của 1 tài khoản',
    )
    async def get_iot_status(
        targetUser: str | None = Query(default='user1'),
        x_device_token: str | None = Header(default=None),
    ) -> dict[str, Any]:
        resolved_uid = store.resolve_hardware_user_id(device_token=x_device_token, target_user=targetUser)
        snapshot = iot_service.get_public_snapshot(user_id=resolved_uid)
        return {
            'targetUserId': iot_service._workspace_key(resolved_uid),
            'sensors': snapshot['sensors'],
            'doorLock': snapshot['doorLock'],
            'devices': snapshot['devices'],
        }

    @app.post('/api/iot/command', tags=['Hardware IoT'])
    async def send_uart_command(
        body: UartCommandRequest,
        claims: dict[str, Any] = Depends(get_current_user_claims),
    ) -> dict[str, Any]:
        uid = claims.get('userId')
        line = body.line.strip()
        if body.issuedAt is not None and (time.time() - float(body.issuedAt)) > 10.0:
            raise HTTPException(status_code=408, detail='Lệnh quá 10 giây đã bị hủy.')
        parts = line.split(',')
        cmd_id = parts[0].replace('CMD:', '').strip() if parts else '0'
        verb = parts[1].strip().upper() if len(parts) > 1 else ''
        if verb == 'MUTE':
            await iot_service.mute_buzzer(user_id=uid)
            return {'response': f'RES:{cmd_id},OK'}
        if verb == 'UNMUTE':
            await iot_service.unmute_buzzer(user_id=uid)
            return {'response': f'RES:{cmd_id},OK'}
        if verb == 'LIGHT' and len(parts) >= 4:
            ch = parts[2].strip()
            on_flag = parts[3].strip() == '1'
            ws = store.get_workspace(uid)
            ch_num = int(ch) if ch.isdigit() else 0
            matched = next((d['id'] for d in ws.get('devices', []) if d.get('relayChannel') == ch_num), None)
            target_id = matched or ('dev-light-1' if ch == '1' else 'dev-light-2')
            dev = await iot_service.update_device(target_id, is_on=on_flag, user_id=uid)
            return {'response': f'RES:{cmd_id},OK' if dev else f'RES:{cmd_id},ERR'}
        return {'response': f'RES:{cmd_id},OK'}

    @app.post('/api/iot/simulator/toggle', tags=['Hardware IoT'])
    async def toggle_simulator(body: SimulatorToggleRequest) -> dict[str, Any]:
        iot_service.simulator_enabled = (
            body.enabled if body.enabled is not None else not iot_service.simulator_enabled
        )
        return {'simulatorEnabled': iot_service.simulator_enabled}

    # --- Dashboard Widgets, Hardware Template & Automation Rules ---
    @app.get('/api/dashboard/config', tags=['Dashboard'])
    async def get_dashboard_config(claims: dict[str, Any] = Depends(get_current_user_claims)) -> dict[str, Any]:
        return iot_service.get_dashboard_config(user_id=claims.get('userId'))

    @app.put('/api/dashboard/hardware', tags=['Dashboard'])
    async def update_dashboard_hardware(
        body: HardwareUpdateRequest,
        claims: dict[str, Any] = Depends(get_current_user_claims),
    ) -> dict[str, Any]:
        hardware = await iot_service.update_hardware(
            body.model_dump(exclude_none=True),
            user_id=claims.get('userId'),
        )
        return {'hardware': hardware}

    @app.post('/api/dashboard/widgets', status_code=201, tags=['Dashboard'])
    async def create_dashboard_widget(
        body: DashboardWidgetCreate,
        claims: dict[str, Any] = Depends(get_current_user_claims),
    ) -> dict[str, Any]:
        widget = await iot_service.create_widget(body.model_dump(), user_id=claims.get('userId'))
        return {'widget': widget}

    @app.patch('/api/dashboard/widgets/{widget_id}', tags=['Dashboard'])
    async def patch_dashboard_widget(
        widget_id: str,
        body: DashboardWidgetPatch,
        claims: dict[str, Any] = Depends(get_current_user_claims),
    ) -> dict[str, Any]:
        widget = await iot_service.update_widget(
            widget_id,
            body.model_dump(exclude_none=True),
            user_id=claims.get('userId'),
        )
        if not widget:
            raise HTTPException(status_code=404, detail='Không tìm thấy widget.')
        return {'widget': widget}

    @app.post('/api/dashboard/widgets/{widget_id}/move', tags=['Dashboard'])
    async def move_dashboard_widget(
        widget_id: str,
        body: dict[str, str],
        claims: dict[str, Any] = Depends(get_current_user_claims),
    ) -> dict[str, Any]:
        widgets = await iot_service.move_widget(
            widget_id,
            body.get('direction', 'up'),
            user_id=claims.get('userId'),
        )
        if widgets is None:
            raise HTTPException(status_code=404, detail='Không tìm thấy widget.')
        return {'widgets': widgets}

    @app.delete('/api/dashboard/widgets/{widget_id}', tags=['Dashboard'])
    async def delete_dashboard_widget(
        widget_id: str,
        claims: dict[str, Any] = Depends(get_current_user_claims),
    ) -> dict[str, Any]:
        deleted = await iot_service.delete_widget(widget_id, user_id=claims.get('userId'))
        if not deleted:
            raise HTTPException(status_code=404, detail='Không tìm thấy widget.')
        return {'deletedId': widget_id}

    @app.post('/api/dashboard/rules', status_code=201, tags=['Alerts & Rules'])
    async def create_dashboard_rule(
        body: AutomationRuleCreate,
        claims: dict[str, Any] = Depends(get_current_user_claims),
    ) -> dict[str, Any]:
        rule = await iot_service.create_rule(body.model_dump(), user_id=claims.get('userId'))
        return {'rule': rule}

    @app.patch('/api/dashboard/rules/{rule_id}', tags=['Alerts & Rules'])
    async def patch_dashboard_rule(
        rule_id: str,
        body: AutomationRulePatch,
        claims: dict[str, Any] = Depends(get_current_user_claims),
    ) -> dict[str, Any]:
        rule = await iot_service.update_rule(
            rule_id,
            body.model_dump(exclude_none=True),
            user_id=claims.get('userId'),
        )
        if not rule:
            raise HTTPException(status_code=404, detail='Không tìm thấy quy tắc.')
        return {'rule': rule}

    @app.delete('/api/dashboard/rules/{rule_id}', tags=['Alerts & Rules'])
    async def delete_dashboard_rule(
        rule_id: str,
        claims: dict[str, Any] = Depends(get_current_user_claims),
    ) -> dict[str, Any]:
        deleted = await iot_service.delete_rule(rule_id, user_id=claims.get('userId'))
        if not deleted:
            raise HTTPException(status_code=404, detail='Không tìm thấy quy tắc.')
        return {'deletedId': rule_id}

    # --- WebSocket Realtime Stream ---
    @app.websocket('/ws')
    async def websocket_endpoint(
        ws: WebSocket,
        token: str | None = Query(default=None),
    ) -> None:
        uid: str | None = None
        if token:
            try:
                uid = decode_auth_token(token).get('userId')
            except Exception:
                uid = None
        await iot_service.register_client(ws, user_id=uid)
        try:
            while True:
                await ws.receive_text()
        except WebSocketDisconnect:
            iot_service.unregister_client(ws)
        except Exception:
            iot_service.unregister_client(ws)

    return app


app = create_app()
