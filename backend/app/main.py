from __future__ import annotations

import asyncio
import os
import re
import time
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any

import jwt
from dotenv import load_dotenv
from fastapi import Depends, FastAPI, Header, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware

from .auth_utils import hash_secret, verify_secret
from .iot_service import IotService
from .models import (
    AutomationRuleCreate,
    AutomationRulePatch,
    ChangePinRequest,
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
    RegisterRequest,
    RfidCardCreateRequest,
    SimulatorToggleRequest,
    TelemetryIngestRequest,
    UartCommandRequest,
)
from .store import JsonStore, now_iso

load_dotenv()


def _jwt_secret() -> str:
    return os.getenv('JWT_SECRET', 'smarthome-dev-secret-change-in-production').strip()


def sign_auth_token(user_id: str, email: str) -> str:
    now = int(time.time())
    payload = {'userId': user_id, 'email': email, 'iat': now, 'exp': now + 7 * 24 * 3600}
    return jwt.encode(payload, _jwt_secret(), algorithm='HS256')


def get_current_user_claims(authorization: str | None = Header(default=None)) -> dict[str, Any]:
    if not authorization or not authorization.startswith('Bearer '):
        raise HTTPException(status_code=401, detail='Yêu cầu đăng nhập (thiếu token).')
    token = authorization[len('Bearer '):].strip()
    try:
        return jwt.decode(token, _jwt_secret(), algorithms=['HS256'])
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

    app = FastAPI(title='SmartHome Python IoT Backend', version='1.0.0', lifespan=lifespan)
    app.state.store = store
    app.state.iot_service = iot_service

    app.add_middleware(
        CORSMiddleware,
        allow_origins=['*'],
        allow_credentials=True,
        allow_methods=['*'],
        allow_headers=['*'],
    )

    @app.get('/health')
    async def health() -> dict[str, Any]:
        return {
            'status': 'ok',
            'service': 'smarthome-python-backend',
            'simulatorEnabled': iot_service.simulator_enabled,
            'timestamp': now_iso(),
        }

    # --- Auth Routes ---
    @app.post('/api/auth/register', status_code=201)
    async def register(body: RegisterRequest) -> dict[str, Any]:
        normalized_email = body.email.strip().lower()
        if not normalized_email or len(body.password) < 6:
            raise HTTPException(
                status_code=400,
                detail='Vui lòng nhập đầy đủ email và mật khẩu (tối thiểu 6 ký tự).',
            )
        if any(u['email'].lower() == normalized_email for u in store.data['users']):
            raise HTTPException(status_code=409, detail='Email này đã được đăng ký.')

        resolved_name = body.name.strip() or normalized_email.split('@')[0]
        new_user = {
            'id': f'user-{int(time.time() * 1000)}',
            'name': resolved_name,
            'email': normalized_email,
            'passwordHash': hash_secret(body.password),
            'phone': body.phone.strip(),
            'alertEmail': (body.alertEmail or normalized_email).strip(),
            'smsEnabled': bool(body.phone.strip()),
            'emailEnabled': True,
            'createdAt': now_iso(),
        }
        store.data['users'].append(new_user)
        store.save()
        token = sign_auth_token(new_user['id'], new_user['email'])
        return {'token': token, 'user': store.to_public_user(new_user)}

    @app.post('/api/auth/login')
    async def login(body: LoginRequest) -> dict[str, Any]:
        normalized_email = body.email.strip().lower()
        user = next((u for u in store.data['users'] if u['email'].lower() == normalized_email), None)
        if not user or not verify_secret(body.password, user['passwordHash']):
            raise HTTPException(status_code=401, detail='Email hoặc mật khẩu không chính xác.')
        token = sign_auth_token(user['id'], user['email'])
        return {'token': token, 'user': store.to_public_user(user)}

    @app.get('/api/auth/me')
    async def me(claims: dict[str, Any] = Depends(get_current_user_claims)) -> dict[str, Any]:
        user = next((u for u in store.data['users'] if u['id'] == claims.get('userId')), None)
        if not user:
            raise HTTPException(status_code=404, detail='Không tìm thấy tài khoản.')
        return {'user': store.to_public_user(user)}

    @app.patch('/api/auth/profile')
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

        store.save()
        return {'user': store.to_public_user(user)}

    # --- Devices & Telemetry Routes ---
    @app.get('/api/devices')
    async def get_devices(_claims: dict[str, Any] = Depends(get_current_user_claims)) -> dict[str, Any]:
        return iot_service.get_public_snapshot()

    @app.post('/api/devices', status_code=201)
    async def create_device(
        body: CreateDeviceRequest,
        _claims: dict[str, Any] = Depends(get_current_user_claims),
    ) -> dict[str, Any]:
        if not body.name.strip():
            raise HTTPException(status_code=400, detail='Vui lòng nhập tên thiết bị.')
        device = await iot_service.create_device(
            name=body.name,
            room=body.room,
            device_type=body.type,
            gpio_pin=body.gpioPin,
            power_watts=body.powerWatts,
        )
        return {'device': device}

    @app.patch('/api/devices/{device_id}')
    async def patch_device(
        device_id: str,
        body: DevicePatchRequest,
        _claims: dict[str, Any] = Depends(get_current_user_claims),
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
        )
        if not updated:
            raise HTTPException(status_code=404, detail='Không tìm thấy thiết bị.')
        return {'device': updated}

    @app.delete('/api/devices/{device_id}')
    async def delete_device(
        device_id: str,
        _claims: dict[str, Any] = Depends(get_current_user_claims),
    ) -> dict[str, Any]:
        deleted = await iot_service.delete_device(device_id)
        if not deleted:
            raise HTTPException(status_code=404, detail='Không tìm thấy thiết bị.')
        return {'deletedId': device_id}

    # --- Smart Door Lock Routes (BKIT-ARM4 DOOR-01..DOOR-12) ---
    @app.get('/api/lock')
    async def get_lock(_claims: dict[str, Any] = Depends(get_current_user_claims)) -> dict[str, Any]:
        lock = iot_service.sync_door_timers()
        safe_lock = {k: v for k, v in lock.items() if k != 'pinHash'}
        return {'doorLock': safe_lock, 'eventLog': store.data.get('eventLog', [])}

    @app.post('/api/lock/toggle')
    async def toggle_lock(
        body: LockToggleRequest,
        claims: dict[str, Any] = Depends(get_current_user_claims),
    ) -> dict[str, Any]:
        lock = iot_service.sync_door_timers()
        now_ts = time.time()

        # Ignore unlock commands older than 10s
        if body.commandTimestamp is not None and (now_ts - float(body.commandTimestamp)) > 10.0:
            raise HTTPException(status_code=408, detail='Lệnh mở cửa đã quá hạn 10 giây, vui lòng thử lại.')

        desired_locked = body.isLocked if body.isLocked is not None else not lock['isLocked']
        source = (body.source or 'APP').upper()
        user = next((u for u in store.data['users'] if u['id'] == claims.get('userId')), None)
        actor = user['name'] if user else claims.get('email', 'Chủ nhà')

        if not desired_locked:
            # DOOR-10: Check 60s lockout
            locked_until = lock.get('appLockedUntil')
            if locked_until and now_ts < float(locked_until):
                rem = int(float(locked_until) - now_ts) + 1
                raise HTTPException(
                    status_code=423,
                    detail=f'Đã khóa lệnh mở từ app do sai mã 5 lần (còn {rem}s). Thẻ RFID/phím D vẫn mở được.',
                )

            # 5s rest cooldown between unlock pulses
            rest_until = lock.get('restUntil')
            if rest_until and now_ts < float(rest_until):
                rem = int(float(rest_until) - now_ts) + 1
                raise HTTPException(
                    status_code=429,
                    detail=f'Cửa vừa đóng, vui lòng đợi {rem}s trước khi mở lại.',
                )

            # Mandatory PIN when unlocking from APP
            if source == 'APP':
                if not body.pin or not body.pin.strip():
                    raise HTTPException(status_code=400, detail='Mở cửa từ app bắt buộc phải nhập mã PIN cửa.')
                if not verify_secret(body.pin.strip(), lock['pinHash']):
                    attempts = int(lock.get('failedAttempts', 0)) + 1
                    lock['failedAttempts'] = attempts
                    if attempts >= 5:
                        lock['appLockedUntil'] = now_ts + 60.0
                        lock['doorState'] = 'LOCKED'
                        iot_service.append_event('PINLOCK', 'APP', 'Sai mã cửa từ app 5 lần: khóa mở cửa từ app 60 giây')
                        await iot_service._create_and_dispatch_fire_alert(
                            'pin_lock',
                            'Cảnh báo an ninh: Sai mã PIN mở cửa 5 lần liên tiếp, đã khóa 60 giây.',
                        )
                    else:
                        iot_service.append_event('PINFAIL', 'APP', f'Sai mã cửa từ app (lần {attempts}/5)')
                    store.save()
                    safe_lock = {k: v for k, v in lock.items() if k != 'pinHash'}
                    await iot_service.broadcast('lock_updated', safe_lock)
                    raise HTTPException(
                        status_code=403,
                        detail=f'Mã PIN khóa cửa không đúng ({attempts}/5 lần).'
                        if attempts < 5
                        else 'Sai mã 5 lần! Đã khóa mở cửa từ app trong 60 giây (PINLOCK).',
                    )

            lock['failedAttempts'] = 0
            lock['appLockedUntil'] = None
            lock = iot_service.trigger_door_pulse(source=source, reason=f'{actor} ({source})')
        else:
            lock['isLocked'] = True
            lock['pulseUntil'] = None
            lock['doorState'] = 'IDLE'
            lock['lastChangedAt'] = now_iso()
            lock['lastActionBy'] = actor
            store.save()

        safe_lock = {k: v for k, v in lock.items() if k != 'pinHash'}
        await iot_service.broadcast('lock_updated', safe_lock)
        return {'doorLock': safe_lock, 'eventLog': store.data.get('eventLog', [])}

    @app.post('/api/lock/change-pin')
    async def change_pin(
        body: ChangePinRequest,
        claims: dict[str, Any] = Depends(get_current_user_claims),
    ) -> dict[str, Any]:
        if not body.currentPin or not body.newPin:
            raise HTTPException(status_code=400, detail='Vui lòng nhập mã PIN hiện tại và mã PIN mới.')
        if not re.fullmatch(r'\d{4,6}', body.newPin):
            raise HTTPException(status_code=400, detail='Mã PIN mới phải gồm 4 đến 6 chữ số.')
        if body.currentPin == body.newPin:
            raise HTTPException(status_code=400, detail='Mã PIN mới phải khác mã PIN hiện tại.')

        lock = store.data['doorLock']
        if not verify_secret(body.currentPin, lock['pinHash']):
            raise HTTPException(status_code=403, detail='Mã PIN hiện tại không chính xác.')

        user = next((u for u in store.data['users'] if u['id'] == claims.get('userId')), None)
        lock['pinHash'] = hash_secret(body.newPin)
        lock['pinLength'] = len(body.newPin)
        lock['mustChangeDefaultPin'] = False
        lock['failedAttempts'] = 0
        lock['appLockedUntil'] = None
        lock['lastChangedAt'] = now_iso()
        lock['lastActionBy'] = user['name'] if user else claims.get('email', 'Chủ nhà')
        iot_service.append_event('SETPIN', 'APP', 'Đã đổi mật khẩu cửa (băm có salt, lưu EEPROM)')
        store.save()

        safe_lock = {k: v for k, v in lock.items() if k != 'pinHash'}
        await iot_service.broadcast('lock_updated', safe_lock)
        return {
            'message': 'Đổi mật khẩu khóa cửa thông minh thành công.',
            'doorLock': safe_lock,
        }

    @app.patch('/api/lock/config')
    async def update_lock_config(
        body: LockConfigRequest,
        _claims: dict[str, Any] = Depends(get_current_user_claims),
    ) -> dict[str, Any]:
        lock = store.data['doorLock']
        lock['pulseSeconds'] = body.pulseSeconds
        store.save()
        safe_lock = {k: v for k, v in lock.items() if k != 'pinHash'}
        await iot_service.broadcast('lock_updated', safe_lock)
        return {'doorLock': safe_lock}

    @app.post('/api/lock/rfid', status_code=201)
    async def add_rfid_card(
        body: RfidCardCreateRequest,
        _claims: dict[str, Any] = Depends(get_current_user_claims),
    ) -> dict[str, Any]:
        lock = store.data['doorLock']
        cards = lock.setdefault('rfidCards', [])
        if len(cards) >= 20:
            raise HTTPException(status_code=400, detail='EEPROM chỉ lưu tối đa 20 thẻ RFID (UI-04).')
        uid = re.sub(r'[^0-9A-Fa-f]', '', body.uid).upper()
        if len(uid) < 4:
            raise HTTPException(status_code=400, detail='UID thẻ RFID phải là chuỗi HEX hợp lệ (tối thiểu 4 ký tự).')
        if any(c['uid'] == uid for c in cards):
            raise HTTPException(status_code=409, detail='UID thẻ này đã tồn tại trong bộ nhớ.')
        card = {'uid': uid, 'label': body.label.strip(), 'addedAt': now_iso()}
        cards.append(card)
        iot_service.append_event('CARD_ADD', 'APP', f'Thêm thẻ RFID {uid} ({card["label"]})')
        store.save()
        safe_lock = {k: v for k, v in lock.items() if k != 'pinHash'}
        await iot_service.broadcast('lock_updated', safe_lock)
        return {'doorLock': safe_lock, 'card': card}

    @app.delete('/api/lock/rfid/{uid}')
    async def delete_rfid_card(
        uid: str,
        _claims: dict[str, Any] = Depends(get_current_user_claims),
    ) -> dict[str, Any]:
        lock = store.data['doorLock']
        cards = lock.setdefault('rfidCards', [])
        clean_uid = uid.strip().upper()
        next_cards = [c for c in cards if c['uid'] != clean_uid]
        if len(next_cards) == len(cards):
            raise HTTPException(status_code=404, detail='Không tìm thấy thẻ RFID.')
        lock['rfidCards'] = next_cards
        iot_service.append_event('CARD_DEL', 'APP', f'Xóa thẻ RFID {clean_uid}')
        store.save()
        safe_lock = {k: v for k, v in lock.items() if k != 'pinHash'}
        await iot_service.broadcast('lock_updated', safe_lock)
        return {'doorLock': safe_lock, 'deletedUid': clean_uid}

    # --- Fire / Gas Alerts & Event Log Routes ---
    @app.get('/api/alerts')
    async def get_alerts(_claims: dict[str, Any] = Depends(get_current_user_claims)) -> dict[str, Any]:
        snapshot = iot_service.get_public_snapshot()
        return {
            'fireAlertActive': snapshot['sensors']['fireAlertActive'],
            'sensors': snapshot['sensors'],
            'alerts': snapshot['alerts'],
            'eventLog': snapshot['eventLog'],
        }

    @app.post('/api/alerts/fire/simulate', status_code=201)
    async def simulate_fire(
        body: FireSimulateRequest | None = None,
        _claims: dict[str, Any] = Depends(get_current_user_claims),
    ) -> dict[str, Any]:
        reason = body.reason if body else None
        mode = body.mode if body and body.mode else 'fire'
        alert = await iot_service.simulate_fire_alert(reason, mode=mode)
        return {'alert': alert, 'sensors': store.data['sensors']}

    @app.post('/api/alerts/fire/resolve')
    async def resolve_fire(_claims: dict[str, Any] = Depends(get_current_user_claims)) -> dict[str, Any]:
        return await iot_service.resolve_fire_alert()

    @app.post('/api/alerts/mute')
    async def mute_buzzer(_claims: dict[str, Any] = Depends(get_current_user_claims)) -> dict[str, Any]:
        return await iot_service.mute_buzzer()

    # --- Hardware / BKIT-ARM4 ESP8266 UART2 & HTTP Ingestion Routes ---
    @app.post('/api/iot/telemetry')
    async def ingest_telemetry(
        body: TelemetryIngestRequest,
        x_device_key: str | None = Header(default=None),
    ) -> dict[str, Any]:
        configured_key = os.getenv('IOT_DEVICE_KEY', '').strip()
        if configured_key and x_device_key != configured_key:
            raise HTTPException(status_code=401, detail='Invalid x-device-key')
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
        )

    @app.post('/api/iot/command')
    async def send_uart_command(
        body: UartCommandRequest,
        _claims: dict[str, Any] = Depends(get_current_user_claims),
    ) -> dict[str, Any]:
        line = body.line.strip()
        if body.issuedAt is not None and (time.time() - float(body.issuedAt)) > 10.0:
            raise HTTPException(status_code=408, detail='Lệnh quá 10 giây (DOOR-11) đã bị hủy.')
        parts = line.split(',')
        cmd_id = parts[0].replace('CMD:', '').strip() if parts else '0'
        verb = parts[1].strip().upper() if len(parts) > 1 else ''
        if verb == 'MUTE':
            await iot_service.mute_buzzer()
            return {'response': f'RES:{cmd_id},OK'}
        if verb == 'LIGHT' and len(parts) >= 4:
            ch = parts[2].strip()
            on_flag = parts[3].strip() == '1'
            target_id = 'dev-light-1' if ch == '1' else 'dev-light-2'
            dev = await iot_service.update_device(target_id, is_on=on_flag)
            return {'response': f'RES:{cmd_id},OK' if dev else f'RES:{cmd_id},ERR'}
        return {'response': f'RES:{cmd_id},OK'}

    @app.post('/api/iot/simulator/toggle')
    async def toggle_simulator(body: SimulatorToggleRequest) -> dict[str, Any]:
        iot_service.simulator_enabled = (
            body.enabled if body.enabled is not None else not iot_service.simulator_enabled
        )
        return {'simulatorEnabled': iot_service.simulator_enabled}

    # --- Dashboard Widgets, Hardware Template & Automation Rules ---
    @app.get('/api/dashboard/config')
    async def get_dashboard_config(_claims: dict[str, Any] = Depends(get_current_user_claims)) -> dict[str, Any]:
        return iot_service.get_dashboard_config()

    @app.put('/api/dashboard/hardware')
    async def update_dashboard_hardware(
        body: HardwareUpdateRequest,
        _claims: dict[str, Any] = Depends(get_current_user_claims),
    ) -> dict[str, Any]:
        hardware = await iot_service.update_hardware(body.model_dump(exclude_none=True))
        return {'hardware': hardware}

    @app.post('/api/dashboard/widgets', status_code=201)
    async def create_dashboard_widget(
        body: DashboardWidgetCreate,
        _claims: dict[str, Any] = Depends(get_current_user_claims),
    ) -> dict[str, Any]:
        widget = await iot_service.create_widget(body.model_dump())
        return {'widget': widget}

    @app.patch('/api/dashboard/widgets/{widget_id}')
    async def patch_dashboard_widget(
        widget_id: str,
        body: DashboardWidgetPatch,
        _claims: dict[str, Any] = Depends(get_current_user_claims),
    ) -> dict[str, Any]:
        widget = await iot_service.update_widget(widget_id, body.model_dump(exclude_none=True))
        if not widget:
            raise HTTPException(status_code=404, detail='Không tìm thấy widget.')
        return {'widget': widget}

    @app.post('/api/dashboard/widgets/{widget_id}/move')
    async def move_dashboard_widget(
        widget_id: str,
        body: dict[str, str],
        _claims: dict[str, Any] = Depends(get_current_user_claims),
    ) -> dict[str, Any]:
        widgets = await iot_service.move_widget(widget_id, body.get('direction', 'up'))
        if widgets is None:
            raise HTTPException(status_code=404, detail='Không tìm thấy widget.')
        return {'widgets': widgets}

    @app.delete('/api/dashboard/widgets/{widget_id}')
    async def delete_dashboard_widget(
        widget_id: str,
        _claims: dict[str, Any] = Depends(get_current_user_claims),
    ) -> dict[str, Any]:
        deleted = await iot_service.delete_widget(widget_id)
        if not deleted:
            raise HTTPException(status_code=404, detail='Không tìm thấy widget.')
        return {'deletedId': widget_id}

    @app.post('/api/dashboard/rules', status_code=201)
    async def create_dashboard_rule(
        body: AutomationRuleCreate,
        _claims: dict[str, Any] = Depends(get_current_user_claims),
    ) -> dict[str, Any]:
        rule = await iot_service.create_rule(body.model_dump())
        return {'rule': rule}

    @app.patch('/api/dashboard/rules/{rule_id}')
    async def patch_dashboard_rule(
        rule_id: str,
        body: AutomationRulePatch,
        _claims: dict[str, Any] = Depends(get_current_user_claims),
    ) -> dict[str, Any]:
        rule = await iot_service.update_rule(rule_id, body.model_dump(exclude_none=True))
        if not rule:
            raise HTTPException(status_code=404, detail='Không tìm thấy quy tắc.')
        return {'rule': rule}

    @app.delete('/api/dashboard/rules/{rule_id}')
    async def delete_dashboard_rule(
        rule_id: str,
        _claims: dict[str, Any] = Depends(get_current_user_claims),
    ) -> dict[str, Any]:
        deleted = await iot_service.delete_rule(rule_id)
        if not deleted:
            raise HTTPException(status_code=404, detail='Không tìm thấy quy tắc.')
        return {'deletedId': rule_id}

    # --- WebSocket Realtime Stream ---
    @app.websocket('/ws')
    async def websocket_endpoint(ws: WebSocket) -> None:
        await iot_service.register_client(ws)
        try:
            while True:
                await ws.receive_text()
        except WebSocketDisconnect:
            iot_service.unregister_client(ws)
        except Exception:
            iot_service.unregister_client(ws)

    return app


app = create_app()
