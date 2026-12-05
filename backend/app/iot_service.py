from __future__ import annotations

import asyncio
import os
import random
import secrets
import time
from datetime import datetime, timezone
from typing import Any

import httpx
from fastapi import WebSocket

from .notifications import dispatch_fire_notifications
from .store import JsonStore, now_iso

FIRE_SMOKE_THRESHOLD = 200
SMOKE_WARN_THRESHOLD = 120
GAS_WARN_THRESHOLD = 120
FIRE_GAS_THRESHOLD = 200
TEMP_WARN_THRESHOLD = 45.0
FIRE_TEMP_THRESHOLD = 57.0
EVENT_LOG_LIMIT = 100
COMMAND_QUEUE_LIMIT = 30
COMMAND_MAX_AGE_SEC = 10.0


class IotService:
    def __init__(self, store: JsonStore) -> None:
        self.store = store
        self.ws_clients: dict[WebSocket, str] = {}
        self.simulator_enabled: bool = True
        self.command_waiters: dict[str, asyncio.Future[str]] = {}
        self._awaited_commands: set[str] = set()
        self._pin_backups: dict[str, dict[str, Any]] = {}
        self._device_backups: dict[str, tuple[str, bool]] = {}
        self._mute_backups: dict[str, bool] = {}

    def is_hardware_online(self, user_id: str | None = None) -> bool:
        state = self._workspace(user_id)
        sensors = state.get('sensors', {})
        if sensors.get('source') != 'hardware':
            return False
        last_seen = sensors.get('lastHardwareSeenAt')
        if not last_seen:
            return False
        try:
            dt = datetime.fromisoformat(str(last_seen))
            if dt.tzinfo is None:
                dt = dt.replace(tzinfo=timezone.utc)
            timeout = float(state.get('hardware', {}).get('offlineTimeoutSec', 60))
            return (datetime.now(timezone.utc) - dt).total_seconds() <= timeout
        except Exception:
            return False

    def has_hardware_link(self, user_id: str | None = None) -> bool:
        state = self._workspace(user_id)
        sensors = state.get('sensors', {})
        return sensors.get('source') == 'hardware' and bool(sensors.get('lastHardwareSeenAt'))

    def register_command_waiter(self, cmd_id: str) -> asyncio.Future[str]:
        loop = asyncio.get_running_loop()
        fut: asyncio.Future[str] = loop.create_future()
        self.command_waiters[cmd_id] = fut
        self._awaited_commands.add(cmd_id)
        return fut

    def cancel_command_waiter(
        self,
        cmd_id: str,
        remove_from_queue: bool = False,
        user_id: str | None = None,
    ) -> None:
        fut = self.command_waiters.pop(cmd_id, None)
        if fut and not fut.done():
            fut.cancel()
        self._awaited_commands.discard(cmd_id)
        self._pin_backups.pop(cmd_id, None)
        if remove_from_queue:
            state = self._workspace(user_id)
            queue = state.get('queuedCommands', [])
            next_q = [c for c in queue if c.get('id') != cmd_id]
            if len(next_q) != len(queue):
                state['queuedCommands'] = next_q
                self.store.save()

    def save_pin_backup(self, cmd_id: str, lock: dict[str, Any]) -> None:
        self._pin_backups[cmd_id] = {
            'pinHash': lock.get('pinHash'),
            'pinLength': lock.get('pinLength'),
            'mustChangeDefaultPin': lock.get('mustChangeDefaultPin'),
        }

    def _workspace_key(self, user_id: str | None = None) -> str:
        if user_id and user_id in self.store.data.get('workspaces', {}):
            return user_id
        return 'user-demo-1'

    def _workspace(self, user_id: str | None = None) -> dict[str, Any]:
        return self.store.get_workspace(user_id)

    def append_event(
        self,
        code: str,
        source: str,
        message: str,
        user_id: str | None = None,
    ) -> dict[str, Any]:
        state = self._workspace(user_id)
        evt = {
            'id': f'evt-{int(time.time() * 1000)}-{secrets.token_hex(2)}',
            'code': code,
            'source': source,
            'message': message,
            'timestamp': now_iso(),
        }
        log = state.setdefault('eventLog', [])
        log.insert(0, evt)
        state['eventLog'] = log[:EVENT_LOG_LIMIT]
        return evt

    def enqueue_hardware_command(
        self,
        command_type: str,
        payload: dict[str, Any],
        user_id: str | None = None,
    ) -> dict[str, Any]:
        state = self._workspace(user_id)
        queue = state.setdefault('queuedCommands', [])
        now_ts = time.time()
        cmd_id = f'cmd-{int(now_ts * 1000) % 100000000}-{secrets.token_hex(2)}'
        cmd: dict[str, Any] = {
            'id': cmd_id,
            'type': command_type,
            'createdAt': now_iso(),
            'createdAtTs': now_ts,
            **payload,
        }
        uart_tpl = cmd.get('uartLine')
        if isinstance(uart_tpl, str) and '{id}' in uart_tpl:
            cmd['uartLine'] = uart_tpl.replace('{id}', cmd_id)
        elif not uart_tpl:
            if command_type == 'DEVICE' and cmd.get('relayChannel') in (1, 2):
                ch = int(cmd['relayChannel'])
                val = 1 if cmd.get('isOn') else 0
                cmd['uartLine'] = f'CMD:{cmd_id},LIGHT,{ch},{val}'
            elif command_type == 'MUTE':
                cmd['uartLine'] = f'CMD:{cmd_id},MUTE'
            elif command_type == 'UNMUTE':
                cmd['uartLine'] = f'CMD:{cmd_id},UNMUTE'
            elif command_type == 'SAFE':
                cmd['uartLine'] = f'CMD:{cmd_id},SAFE'
            elif command_type == 'SETPIN' and cmd.get('oldPin') and cmd.get('newPin'):
                cmd['uartLine'] = f"CMD:{cmd_id},SETPIN,{cmd['oldPin']},{cmd['newPin']}"
            elif command_type == 'DOOR' and cmd.get('isLocked') is False and cmd.get('pin'):
                cmd['uartLine'] = f"CMD:{cmd_id},UNLOCK,{cmd['pin']}"
        queue.append(cmd)
        if len(queue) > COMMAND_QUEUE_LIMIT:
            state['queuedCommands'] = queue[-COMMAND_QUEUE_LIMIT:]
        return cmd

    def _prune_expired_commands(self, user_id: str | None = None) -> bool:
        state = self._workspace(user_id)
        queue = state.get('queuedCommands', [])
        if not queue:
            return False
        now_ts = time.time()
        kept: list[dict[str, Any]] = []
        changed = False
        for cmd in queue:
            ts = cmd.get('createdAtTs')
            if ts is not None and (now_ts - float(ts)) > COMMAND_MAX_AGE_SEC:
                changed = True
                if cmd.get('type') in ('DOOR', 'SETPIN'):
                    self.append_event(
                        'CMD_EXPIRED',
                        'SYSTEM',
                        f"Lệnh {cmd.get('type')} đã hết hạn (>10s) trước khi phần cứng nhận",
                        user_id=user_id,
                    )
                continue
            kept.append(cmd)
        if changed:
            state['queuedCommands'] = kept
            self.store.save()
        return changed

    def get_queued_commands(self, user_id: str | None = None) -> list[dict[str, Any]]:
        self._prune_expired_commands(user_id=user_id)
        state = self._workspace(user_id)
        return list(state.get('queuedCommands', []))

    async def ack_queued_commands(
        self,
        command_ids: list[str],
        results: list[dict[str, Any]] | None = None,
        user_id: str | None = None,
    ) -> int:
        target_key = self._workspace_key(user_id)
        state = self._workspace(target_key)
        queue = state.get('queuedCommands', [])
        result_map: dict[str, str] = {}
        for item in results or []:
            cid = str(item.get('id', '')).strip()
            st = str(item.get('status', 'OK')).strip().upper()
            if cid:
                result_map[cid] = st

        id_set = set(command_ids) | set(result_map.keys())
        lock_changed = False
        event_added = False
        reverted_devices: list[dict[str, Any]] = []
        sensors_reverted = False

        for cid in id_set:
            status = result_map.get(cid, 'OK')
            fut = self.command_waiters.pop(cid, None)
            if fut and not fut.done():
                fut.set_result(status)

        for cmd in queue:
            cid = cmd.get('id')
            if cid not in result_map:
                self._pin_backups.pop(str(cid), None)
                self._device_backups.pop(str(cid), None)
                self._mute_backups.pop(str(cid), None)
                self._awaited_commands.discard(str(cid))
                continue
            status = result_map[cid]
            was_awaited = cid in self._awaited_commands
            self._awaited_commands.discard(cid)
            pin_backup = self._pin_backups.pop(cid, None)
            dev_backup = self._device_backups.pop(cid, None)
            mute_backup = self._mute_backups.pop(cid, None)
            if status == 'OK':
                continue
            if was_awaited:
                continue
            ctype = cmd.get('type')
            if ctype == 'DOOR':
                lock = state['doorLock']
                lock['isLocked'] = True
                lock['pulseUntil'] = None
                lock['doorState'] = 'IDLE'
                lock['lastChangedAt'] = now_iso()
                lock_changed = True
                msg = (
                    'STM32 từ chối mở cửa (sai mã PIN hoặc chưa đổi mã mặc định)'
                    if status == 'ERR'
                    else 'Chốt cửa STM32 đang nghỉ giữa 2 lần mở (BUSY)'
                    if status == 'BUSY'
                    else 'Lệnh mở cửa xuống STM32 bị quá thời gian (TIMEOUT)'
                )
                code_name = 'DOOR_ERR' if status == 'ERR' else 'DOOR_TIMEOUT' if status == 'TIMEOUT' else 'DOOR_BUSY'
                self.append_event(code_name, 'HARDWARE', msg, user_id=target_key)
                event_added = True
            elif ctype == 'SETPIN':
                if pin_backup and pin_backup.get('pinHash'):
                    lock = state['doorLock']
                    lock['pinHash'] = pin_backup['pinHash']
                    lock['pinLength'] = pin_backup.get('pinLength', lock.get('pinLength', 4))
                    lock['mustChangeDefaultPin'] = bool(pin_backup.get('mustChangeDefaultPin', False))
                    lock_changed = True
                self.append_event(
                    'SETPIN_ERR',
                    'HARDWARE',
                    f'Đồng bộ đổi mã PIN xuống STM32 thất bại ({status})',
                    user_id=target_key,
                )
                event_added = True
            elif ctype == 'DEVICE':
                if dev_backup:
                    dev_id, prev_is_on = dev_backup
                    dev = next((d for d in state.get('devices', []) if d.get('id') == dev_id), None)
                    if dev and dev.get('isOn') != prev_is_on:
                        dev['isOn'] = prev_is_on
                        dev['updatedAt'] = now_iso()
                        reverted_devices.append(dev)
                self.append_event(
                    'CMD_TIMEOUT' if status == 'TIMEOUT' else 'CMD_ERR',
                    'HARDWARE',
                    f'Lệnh điều khiển thiết bị không thành công ({status})',
                    user_id=target_key,
                )
                event_added = True
            elif ctype in ('MUTE', 'UNMUTE'):
                if mute_backup is not None and state.get('sensors', {}).get('buzzerMuted') != mute_backup:
                    state['sensors']['buzzerMuted'] = mute_backup
                    sensors_reverted = True
                self.append_event(
                    'CMD_TIMEOUT' if status == 'TIMEOUT' else 'CMD_ERR',
                    'HARDWARE',
                    f'Lệnh {ctype} chưa được phần cứng thực thi ({status})',
                    user_id=target_key,
                )
                event_added = True
            else:
                self.append_event(
                    'CMD_TIMEOUT' if status == 'TIMEOUT' else 'CMD_ERR',
                    'HARDWARE',
                    f'Phần cứng báo lỗi khi thực thi lệnh {ctype}: {status}',
                    user_id=target_key,
                )
                event_added = True

        remaining = [c for c in queue if c.get('id') not in id_set]
        removed_count = len(queue) - len(remaining)
        state['queuedCommands'] = remaining
        if removed_count or lock_changed or event_added or reverted_devices or sensors_reverted:
            self.store.save()
        for dev in reverted_devices:
            await self.broadcast('device_updated', dev, user_id=target_key)
        if sensors_reverted:
            await self.broadcast(
                'telemetry',
                {'sensors': state['sensors'], 'history': state['telemetryHistory']},
                user_id=target_key,
            )
        if lock_changed:
            safe_lock = {k: v for k, v in state['doorLock'].items() if k != 'pinHash'}
            await self.broadcast('lock_updated', safe_lock, user_id=target_key)
        if event_added:
            await self.broadcast('event_log', state.get('eventLog', []), user_id=target_key)
        return removed_count

    def sync_door_timers(self, user_id: str | None = None) -> dict[str, Any]:
        state = self._workspace(user_id)
        lock = state['doorLock']
        now_ts = time.time()
        changed = False

        app_locked_until = lock.get('appLockedUntil')
        if app_locked_until and now_ts >= float(app_locked_until):
            lock['appLockedUntil'] = None
            lock['failedAttempts'] = 0
            if lock.get('doorState') == 'LOCKED':
                lock['doorState'] = 'IDLE'
            changed = True

        pulse_until = lock.get('pulseUntil')
        rest_until = lock.get('restUntil')
        if pulse_until and now_ts >= float(pulse_until):
            lock['pulseUntil'] = None
            lock['isLocked'] = True
            rest_sec = int(lock.get('restSeconds', 5))
            lock['restUntil'] = now_ts + rest_sec
            lock['doorState'] = 'REST'
            changed = True
        elif rest_until and now_ts >= float(rest_until):
            lock['restUntil'] = None
            if not lock.get('appLockedUntil'):
                lock['doorState'] = 'IDLE'
            changed = True

        if changed:
            self.store.save()
        return lock

    async def register_client(self, ws: WebSocket, user_id: str | None = None) -> None:
        await ws.accept()
        key = self._workspace_key(user_id)
        self.ws_clients[ws] = key
        await ws.send_json({
            'event': 'snapshot',
            'data': self.get_public_snapshot(user_id=key),
            'timestamp': now_iso(),
        })

    def unregister_client(self, ws: WebSocket) -> None:
        self.ws_clients.pop(ws, None)

    async def broadcast(self, event: str, data: Any, user_id: str | None = None) -> None:
        if not self.ws_clients:
            return
        target_key = self._workspace_key(user_id)
        message = {'event': event, 'data': data, 'timestamp': now_iso()}
        dead: list[WebSocket] = []
        for ws, client_key in list(self.ws_clients.items()):
            if client_key != target_key:
                continue
            try:
                await ws.send_json(message)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.ws_clients.pop(ws, None)

    def get_public_snapshot(self, user_id: str | None = None) -> dict[str, Any]:
        self.sync_door_timers(user_id)
        state = self._workspace(user_id)
        safe_lock = {k: v for k, v in state['doorLock'].items() if k != 'pinHash'}
        return {
            'devices': state['devices'],
            'doorLock': safe_lock,
            'sensors': state['sensors'],
            'telemetryHistory': state['telemetryHistory'],
            'alerts': state['alerts'],
            'eventLog': state.get('eventLog', []),
            'hardware': state.get('hardware', {}),
            'widgets': state.get('widgets', []),
            'automationRules': state.get('automationRules', []),
        }

    def _append_history(self, sensors: dict[str, Any], user_id: str | None = None) -> None:
        state = self._workspace(user_id)
        active_watts = sum(d['powerWatts'] for d in state['devices'] if d.get('isOn'))
        state['telemetryHistory'].append({
            'timestamp': sensors['updatedAt'],
            'temperature': sensors['temperature'],
            'humidity': sensors['humidity'],
            'smokeLevel': sensors['smokeLevel'],
            'gasLevel': sensors.get('gasLevel', 0),
            'powerKwh': round((active_watts / 1000.0) * 1.2 + 0.3, 2),
        })
        if len(state['telemetryHistory']) > 24:
            state['telemetryHistory'] = state['telemetryHistory'][-24:]

    async def tick_simulator(self) -> None:
        # Only tick the demo root workspace; clean user workspaces never receive mock data.
        if not self.simulator_enabled:
            return
        self.sync_door_timers('user-demo-1')
        state = self.store.data
        current = state['sensors']
        now = now_iso()

        if current.get('fireAlertActive'):
            alarm_state = current.get('alarmState', 'ALARM_FIRE')
            is_gas_only = alarm_state == 'ALARM_GAS'
            next_sensors = {
                **current,
                'temperature': round(31.5 + random.random() * 2.0, 1) if is_gas_only else round(58.0 + random.random() * 4.0, 1),
                'humidity': round(max(25.0, float(current['humidity']) - 0.3), 1),
                'smokeLevel': round(45 + random.random() * 15) if is_gas_only else round(340 + random.random() * 60),
                'gasLevel': round(320 + random.random() * 60) if is_gas_only else round(90 + random.random() * 30),
                'flameDetected': False,
                'lastHardwareSeenAt': now,
                'source': 'simulator',
                'updatedAt': now,
            }
        else:
            temp = min(34.0, max(22.0, round(float(current['temperature']) + (random.random() - 0.5) * 0.6, 1)))
            hum = min(82.0, max(40.0, round(float(current['humidity']) + (random.random() - 0.5) * 1.4, 1)))
            smoke = round(10 + random.random() * 14)
            gas = round(14 + random.random() * 16)
            warmup = max(0, int(current.get('warmupRemainingSec', 0)) - 2)
            next_sensors = {
                **current,
                'temperature': temp,
                'humidity': hum,
                'smokeLevel': smoke,
                'gasLevel': gas,
                'flameDetected': False,
                'alarmState': 'FAULT' if current.get('sensorFault') else 'SAFE',
                'fireAlertActive': False,
                'warmupRemainingSec': warmup,
                'lastHardwareSeenAt': now,
                'source': 'simulator',
                'updatedAt': now,
            }

        state['sensors'] = next_sensors
        self._append_history(next_sensors, user_id='user-demo-1')
        self.store.save(sync_remote=False)
        await self.broadcast(
            'telemetry',
            {'sensors': next_sensors, 'history': state['telemetryHistory']},
            user_id='user-demo-1',
        )

    async def ingest_telemetry(
        self,
        temperature: float | None = None,
        humidity: float | None = None,
        smoke_level: int | None = None,
        gas_level: int | None = None,
        flame_detected: bool | None = None,
        sensor_fault: bool | None = None,
        sensor_fault_detail: str | None = None,
        warmup_remaining_sec: int | None = None,
        uart_line: str | None = None,
        light1: bool | None = None,
        light2: bool | None = None,
        door_locked: bool | None = None,
        user_id: str | None = None,
    ) -> dict[str, Any]:
        target_key = self._workspace_key(user_id)
        state = self._workspace(target_key)
        prev = state['sensors']
        now = now_iso()

        hw_alarm_code: int | None = None
        hw_event_code: str | None = None
        hw_event_src: str | None = None
        device_updates: list[dict[str, Any]] = []
        lock_updated = False
        event_added = False

        if uart_line:
            line = uart_line.strip()
            if line.startswith('ENV:'):
                parts = line[4:].split(',')
                if len(parts) >= 4:
                    try:
                        if parts[0].strip() and parts[1].strip():
                            temperature = float(parts[0]) / 10.0
                            humidity = float(parts[1]) / 10.0
                        if parts[2].strip() and parts[3].strip():
                            gas_level = int(float(parts[2]))
                            smoke_level = int(float(parts[3]))
                        if len(parts) >= 5 and parts[4].strip():
                            warmup_remaining_sec = int(float(parts[4]))
                    except ValueError:
                        pass
            elif line.startswith('STATE:'):
                parts = line[6:].split(',')
                if len(parts) >= 4:
                    light1 = parts[0].strip() == '1'
                    light2 = parts[1].strip() == '1'
                    door_locked = parts[2].strip() != '1'
                    try:
                        hw_alarm_code = int(parts[3].strip())
                    except ValueError:
                        hw_alarm_code = None
            elif line.startswith('EVT:'):
                parts = line[4:].split(',')
                if len(parts) >= 2:
                    hw_event_code = parts[1].strip().upper()
                    hw_event_src = parts[2].strip().upper() if len(parts) >= 3 and parts[2].strip() else 'SYSTEM'
                    evt_labels = {
                        'OPEN': f'Mở cửa chính • Nguồn: {hw_event_src}',
                        'PINLOCK': f'Sai mã cửa 5 lần: khóa 60s ({hw_event_src})',
                        'CARD': 'Quét thẻ RFID lạ chưa đăng ký',
                        'GAS': 'STM32 phát hiện rò rỉ khí GAS vượt ngưỡng!',
                        'FIRE': 'STM32 phát hiện BÁO CHÁY vượt ngưỡng!',
                        'SAFE': 'STM32 báo hệ thống trở về AN TOÀN',
                        'FAULT': 'STM32 báo lỗi cảm biến SHTC3 / phần cứng',
                    }
                    self.append_event(
                        hw_event_code,
                        hw_event_src,
                        evt_labels.get(hw_event_code, f'Sự kiện phần cứng {hw_event_code} ({hw_event_src})'),
                        user_id=target_key,
                    )
                    event_added = True
                    if hw_event_code == 'OPEN':
                        lock = state['doorLock']
                        pulse_sec = int(lock.get('pulseSeconds', 3))
                        now_ts = time.time()
                        lock['isLocked'] = False
                        lock['doorState'] = 'OPEN'
                        lock['pulseUntil'] = now_ts + pulse_sec
                        lock['restUntil'] = None
                        lock['lastChangedAt'] = now
                        lock['lastSource'] = hw_event_src
                        src_desc = {
                            'CARD': 'Thẻ RFID',
                            'CODE': 'Bàn phím 3x4',
                            'KEY': 'Nút mở trong nhà',
                            'APP': 'Ứng dụng App',
                            'FIRE': 'Tự động thoát hiểm',
                        }.get(hw_event_src, hw_event_src)
                        lock['lastActionBy'] = src_desc
                        lock_updated = True
                    elif hw_event_code == 'FAULT':
                        sensor_fault = True
                        sensor_fault_detail = sensor_fault_detail or 'Mất tín hiệu cảm biến'

        if light1 is not None or light2 is not None:
            for dev in state.get('devices', []):
                ch = dev.get('relayChannel')
                if ch == 1 and light1 is not None and dev.get('isOn') != bool(light1):
                    dev['isOn'] = bool(light1)
                    dev['updatedAt'] = now
                    device_updates.append(dev)
                elif ch == 2 and light2 is not None and dev.get('isOn') != bool(light2):
                    dev['isOn'] = bool(light2)
                    dev['updatedAt'] = now
                    device_updates.append(dev)

        if door_locked is not None:
            lock = state['doorLock']
            desired_locked = bool(door_locked)
            if lock.get('isLocked') != desired_locked:
                lock['isLocked'] = desired_locked
                lock['doorState'] = 'IDLE' if desired_locked else 'OPEN'
                if desired_locked:
                    lock['pulseUntil'] = None
                lock['lastChangedAt'] = now
                if not lock.get('lastSource') or lock.get('lastSource') == 'SYSTEM':
                    lock['lastSource'] = 'HARDWARE'
                    lock['lastActionBy'] = 'Phần cứng'
                lock_updated = True

        next_temp = round(temperature, 1) if temperature is not None else prev['temperature']
        next_hum = round(humidity, 1) if humidity is not None else prev['humidity']
        next_smoke = round(smoke_level) if smoke_level is not None else prev['smokeLevel']
        next_gas = round(gas_level) if gas_level is not None else prev.get('gasLevel', 0)
        next_fault = sensor_fault if sensor_fault is not None else prev.get('sensorFault', False)
        next_fault_detail = sensor_fault_detail if sensor_fault_detail is not None else prev.get('sensorFaultDetail', '')
        next_warmup = (
            max(0, min(180, int(warmup_remaining_sec)))
            if warmup_remaining_sec is not None
            else prev.get('warmupRemainingSec', 0)
        )

        # During 3-minute warmup, gas/smoke thresholds are skipped
        mq_active = next_warmup == 0 and not next_fault

        is_alarm = False
        is_warn = False
        alarm_type = 'SAFE'
        fire_reason = ''
        send_sms_flag = True
        send_email_flag = True
        send_messenger_flag = True

        if next_fault:
            alarm_type = 'FAULT'
            fire_reason = next_fault_detail or 'Lỗi cảm biến (ngoài dải hoặc mất kết nối)'

        if (mq_active and next_smoke >= FIRE_SMOKE_THRESHOLD) or next_temp >= FIRE_TEMP_THRESHOLD or bool(flame_detected):
            is_alarm = True
            alarm_type = 'ALARM_FIRE'
            fire_reason = (
                f'Báo động CHÁY: Nhiệt độ {next_temp:.1f}°C (≥ 57°C)'
                if next_temp >= FIRE_TEMP_THRESHOLD
                else f'Báo động CHÁY: Khói vượt ngưỡng (mức {next_smoke}/500)'
            )
        elif mq_active and next_gas >= FIRE_GAS_THRESHOLD:
            is_alarm = True
            alarm_type = 'ALARM_GAS'
            fire_reason = f'Báo động GAS: Khí gas vượt ngưỡng (mức {next_gas}/500)'
        elif (
            (mq_active and (next_smoke >= SMOKE_WARN_THRESHOLD or next_gas >= GAS_WARN_THRESHOLD))
            or next_temp >= TEMP_WARN_THRESHOLD
        ):
            is_warn = True
            if not prev.get('fireAlertActive'):
                alarm_type = 'WARN'

        # Evaluate dynamic automation rules
        for rule in state.get('automationRules', []):
            if not rule.get('enabled'):
                continue
            sensor_key = rule.get('sensor')
            val = {
                'smokeLevel': next_smoke if mq_active else None,
                'gasLevel': next_gas if mq_active else None,
                'temperature': next_temp,
                'humidity': next_hum,
            }.get(sensor_key)
            if val is None:
                continue
            op = rule.get('operator', '>=')
            thresh = float(rule.get('threshold', 0))
            matched = (val >= thresh) if op == '>=' else (val <= thresh)
            if not matched:
                continue

            action = rule.get('action')
            if action == 'fire_alert':
                rule_alarm = False
                if sensor_key in ('smokeLevel', 'gasLevel') and val >= thresh and thresh >= 180:
                    is_alarm = True
                    rule_alarm = True
                    alarm_type = 'ALARM_GAS' if sensor_key == 'gasLevel' else 'ALARM_FIRE'
                elif sensor_key == 'temperature' and next_temp >= FIRE_TEMP_THRESHOLD:
                    is_alarm = True
                    rule_alarm = True
                    alarm_type = 'ALARM_FIRE'
                if rule_alarm:
                    fire_reason = fire_reason or f"{rule.get('name')} ({val} {op} {thresh})"
                    send_sms_flag = bool(rule.get('sendSms', True))
                    send_email_flag = bool(rule.get('sendEmail', True))
                    send_messenger_flag = bool(rule.get('sendMessenger', True))
            elif action in ('turn_on_device', 'turn_off_device') and rule.get('targetDeviceId'):
                desired = action == 'turn_on_device'
                target_dev = next((d for d in state['devices'] if d['id'] == rule['targetDeviceId']), None)
                if target_dev and target_dev.get('isOn') != desired:
                    await self.update_device(target_dev['id'], is_on=desired, user_id=target_key)

        if hw_event_code == 'FIRE':
            is_alarm = True
            alarm_type = 'ALARM_FIRE'
            fire_reason = fire_reason or 'STM32 kích hoạt báo động CHÁY tại chỗ!'
        elif hw_event_code == 'GAS':
            is_alarm = True
            alarm_type = 'ALARM_GAS'
            fire_reason = fire_reason or 'STM32 kích hoạt báo động rò rỉ khí GAS!'
        elif hw_alarm_code == 3:
            is_alarm = True
            alarm_type = 'ALARM_FIRE'
            fire_reason = fire_reason or 'Báo động CHÁY từ phần cứng STM32'
        elif hw_alarm_code == 2:
            is_alarm = True
            alarm_type = 'ALARM_GAS'
            fire_reason = fire_reason or 'Báo động GAS từ phần cứng STM32'
        elif hw_alarm_code == 4 and not next_fault:
            next_fault = True
            alarm_type = 'FAULT'
            fire_reason = next_fault_detail or 'Lỗi cảm biến trên STM32'

        final_fire_active = bool(prev.get('fireAlertActive') or is_alarm)
        if hw_event_code == 'SAFE':
            final_fire_active = False
            is_alarm = False
            is_warn = False
            next_fault = False
            next_fault_detail = ''
            alarm_type = 'SAFE'
            for alert in state['alerts']:
                if not alert.get('resolved'):
                    alert['resolved'] = True
                    alert['resolvedAt'] = now
        elif final_fire_active and prev.get('alarmState') in ('ALARM_FIRE', 'ALARM_GAS') and not is_alarm:
            alarm_type = prev.get('alarmState', 'ALARM_FIRE')
        elif not final_fire_active and not is_warn and not next_fault:
            alarm_type = 'SAFE'

        fire_escape_done = bool(
            prev.get('fireEscapeTriggered', False)
            or (hw_event_code == 'OPEN' and hw_event_src == 'FIRE')
        )
        if (
            (alarm_type == 'ALARM_FIRE' or is_alarm)
            and next_smoke >= FIRE_SMOKE_THRESHOLD
            and next_temp >= TEMP_WARN_THRESHOLD
            and not fire_escape_done
        ):
            fire_escape_done = True
            self.trigger_door_pulse(
                source='FIRE',
                reason='Tự động mở cửa thoát hiểm (cháy + khói cao + nhiệt ≥ 45°C)',
                user_id=target_key,
            )
            lock_updated = True
            event_added = True

        next_sensors = {
            'temperature': next_temp,
            'humidity': next_hum,
            'gasLevel': next_gas,
            'smokeLevel': next_smoke,
            'flameDetected': bool(flame_detected) if flame_detected is not None else False,
            'alarmState': alarm_type,
            'fireAlertActive': final_fire_active,
            'buzzerMuted': bool(prev.get('buzzerMuted', False)) if final_fire_active else False,
            'sensorFault': bool(next_fault),
            'sensorFaultDetail': next_fault_detail if next_fault else '',
            'warmupRemainingSec': next_warmup,
            'fireEscapeTriggered': fire_escape_done if final_fire_active else False,
            'lastHardwareSeenAt': now,
            'source': 'hardware',
            'updatedAt': now,
        }
        state['sensors'] = next_sensors
        self._append_history(next_sensors, user_id=target_key)

        triggered_alert = None
        if is_alarm and not prev.get('fireAlertActive'):
            alert_kind = 'smoke' if alarm_type == 'ALARM_GAS' else 'fire'
            triggered_alert = await self._create_and_dispatch_fire_alert(
                alert_kind,
                fire_reason,
                send_sms=send_sms_flag,
                send_email=send_email_flag,
                send_messenger=send_messenger_flag,
                user_id=target_key,
            )
            if hw_event_code not in ('FIRE', 'GAS'):
                self.append_event(
                    'GAS' if alarm_type == 'ALARM_GAS' else 'FIRE',
                    'SYSTEM',
                    fire_reason,
                    user_id=target_key,
                )
                event_added = True
        elif hw_event_code == 'SAFE' and prev.get('fireAlertActive'):
            await self._create_and_dispatch_fire_alert(
                'safe',
                'Hệ thống trở về an toàn dưới ngưỡng cảnh báo.',
                status='SAFE',
                user_id=target_key,
            )
            await self.broadcast(
                'fire_resolved',
                {'sensors': state['sensors'], 'alerts': state['alerts'], 'eventLog': state.get('eventLog', [])},
                user_id=target_key,
            )
        else:
            self.store.save()

        for dev in device_updates:
            await self.broadcast('device_updated', dev, user_id=target_key)
        if lock_updated:
            safe_lock = {k: v for k, v in state['doorLock'].items() if k != 'pinHash'}
            await self.broadcast('lock_updated', safe_lock, user_id=target_key)
        if event_added:
            await self.broadcast('event_log', state.get('eventLog', []), user_id=target_key)

        await self.broadcast(
            'telemetry',
            {'sensors': state['sensors'], 'history': state['telemetryHistory']},
            user_id=target_key,
        )
        return {
            'sensors': state['sensors'],
            'triggeredAlert': triggered_alert,
            'targetUserId': target_key,
            'pendingCommands': self.get_queued_commands(user_id=target_key),
        }

    def trigger_door_pulse(
        self,
        source: str = 'APP',
        reason: str = '',
        user_id: str | None = None,
        pin: str | None = None,
    ) -> dict[str, Any]:
        target_key = self._workspace_key(user_id)
        lock = self.sync_door_timers(target_key)
        now_ts = time.time()
        pulse_sec = int(lock.get('pulseSeconds', 3))
        lock['isLocked'] = False
        lock['doorState'] = 'OPEN'
        lock['pulseUntil'] = now_ts + pulse_sec
        lock['restUntil'] = None
        lock['lastChangedAt'] = now_iso()
        lock['lastSource'] = source
        lock['lastActionBy'] = reason or source
        self.append_event('OPEN', source, f'Mở cửa chính ({pulse_sec}s) • Nguồn: {source}', user_id=target_key)
        if pin:
            self.enqueue_hardware_command(
                'DOOR',
                {
                    'isLocked': False,
                    'pulseSeconds': pulse_sec,
                    'source': source,
                    'pin': pin,
                    'uartLine': f'CMD:{{id}},UNLOCK,{pin}',
                },
                user_id=target_key,
            )
        self.store.save()
        return lock

    async def simulate_fire_alert(
        self,
        reason: str | None = None,
        mode: str = 'fire',
        user_id: str | None = None,
    ) -> dict[str, Any]:
        target_key = self._workspace_key(user_id)
        state = self._workspace(target_key)
        now = now_iso()
        prev = state['sensors']

        if mode == 'fault':
            state['sensors'] = {
                **prev,
                'alarmState': 'FAULT',
                'sensorFault': True,
                'sensorFaultDetail': reason or 'Mất tín hiệu cảm biến nhiệt độ / khói / gas',
                'lastHardwareSeenAt': now,
                'source': 'simulator',
                'updatedAt': now,
            }
            self.append_event('FAULT', 'SYSTEM', state['sensors']['sensorFaultDetail'], user_id=target_key)
            self.store.save()
            await self.broadcast(
                'telemetry',
                {'sensors': state['sensors'], 'history': state['telemetryHistory']},
                user_id=target_key,
            )
            return {
                'id': f'alert-{int(time.time() * 1000)}',
                'type': 'fire',
                'severity': 'warning',
                'message': state['sensors']['sensorFaultDetail'],
                'temperature': state['sensors']['temperature'],
                'humidity': state['sensors']['humidity'],
                'smokeLevel': state['sensors']['smokeLevel'],
                'gasLevel': state['sensors'].get('gasLevel', 0),
                'resolved': False,
                'createdAt': now,
                'notifications': [],
            }

        is_gas = mode == 'gas'
        state['sensors'] = {
            **prev,
            'temperature': 32.0 if is_gas else 61.5,
            'humidity': 42.0 if is_gas else 34.0,
            'gasLevel': 390 if is_gas else 95,
            'smokeLevel': 48 if is_gas else 420,
            'flameDetected': False,
            'alarmState': 'ALARM_GAS' if is_gas else 'ALARM_FIRE',
            'fireAlertActive': True,
            'buzzerMuted': False,
            'sensorFault': False,
            'sensorFaultDetail': '',
            'warmupRemainingSec': 0,
            'fireEscapeTriggered': False,
            'lastHardwareSeenAt': now,
            'source': 'simulator',
            'updatedAt': now,
        }
        self._append_history(state['sensors'], user_id=target_key)
        default_msg = (
            'Báo động GAS: Nồng độ khí gas vượt ngưỡng nguy hiểm'
            if is_gas
            else 'Báo động CHÁY: Phát hiện khói và nhiệt độ cao'
        )
        alert = await self._create_and_dispatch_fire_alert(
            'manual_test',
            reason or default_msg,
            user_id=target_key,
        )
        self.append_event('GAS' if is_gas else 'FIRE', 'APP', reason or default_msg, user_id=target_key)
        await self.broadcast(
            'telemetry',
            {'sensors': state['sensors'], 'history': state['telemetryHistory']},
            user_id=target_key,
        )
        return alert

    async def mute_buzzer(self, user_id: str | None = None) -> dict[str, Any]:
        target_key = self._workspace_key(user_id)
        state = self._workspace(target_key)
        sensors = state['sensors']
        prev_muted = bool(sensors.get('buzzerMuted', False))
        sensors['buzzerMuted'] = True
        self.append_event('MUTE', 'APP', 'Tắt còi cảnh báo từ ứng dụng (vẫn giữ trạng thái báo động)', user_id=target_key)
        cmd = self.enqueue_hardware_command('MUTE', {'uartLine': 'CMD:{id},MUTE'}, user_id=target_key)
        self._mute_backups[cmd['id']] = prev_muted
        self.store.save()
        await self.broadcast(
            'telemetry',
            {'sensors': sensors, 'history': state['telemetryHistory']},
            user_id=target_key,
        )
        return {'sensors': sensors}

    async def unmute_buzzer(self, user_id: str | None = None) -> dict[str, Any]:
        target_key = self._workspace_key(user_id)
        state = self._workspace(target_key)
        sensors = state['sensors']
        prev_muted = bool(sensors.get('buzzerMuted', False))
        sensors['buzzerMuted'] = False
        self.append_event('UNMUTE', 'APP', 'Bật lại còi cảnh báo từ ứng dụng', user_id=target_key)
        cmd = self.enqueue_hardware_command('UNMUTE', {'uartLine': 'CMD:{id},UNMUTE'}, user_id=target_key)
        self._mute_backups[cmd['id']] = prev_muted
        self.store.save()
        await self.broadcast(
            'telemetry',
            {'sensors': sensors, 'history': state['telemetryHistory']},
            user_id=target_key,
        )
        return {'sensors': sensors}

    async def _create_and_dispatch_fire_alert(
        self,
        alert_type: str,
        reason: str,
        send_sms: bool = True,
        send_email: bool = True,
        send_messenger: bool = True,
        status: str = 'ALERT',
        user_id: str | None = None,
    ) -> dict[str, Any]:
        target_key = self._workspace_key(user_id)
        state = self._workspace(target_key)
        now = now_iso()

        target_users = [
            u for u in self.store.data['users']
            if (u['id'] == target_key) or (target_key == 'user-demo-1' and u.get('dataMode') != 'clean')
        ]
        filtered_users = [
            {
                **u,
                'smsEnabled': bool(u.get('smsEnabled')) and send_sms,
                'emailEnabled': bool(u.get('emailEnabled')) and send_email,
                'messengerEnabled': bool(u.get('messengerEnabled')) and send_messenger,
            }
            for u in target_users
        ]
        receipts = await dispatch_fire_notifications(
            filtered_users,
            {
                'temperature': state['sensors']['temperature'],
                'humidity': state['sensors']['humidity'],
                'smokeLevel': state['sensors']['smokeLevel'],
                'gasLevel': state['sensors'].get('gasLevel', 0),
                'reason': reason,
                'triggeredAt': now,
                'status': status,
            },
        )

        alert = {
            'id': f'alert-{int(time.time() * 1000)}',
            'type': alert_type,
            'severity': 'warning' if status == 'SAFE' else 'critical',
            'message': reason,
            'temperature': state['sensors']['temperature'],
            'humidity': state['sensors']['humidity'],
            'smokeLevel': state['sensors']['smokeLevel'],
            'gasLevel': state['sensors'].get('gasLevel', 0),
            'resolved': status == 'SAFE',
            'createdAt': now,
            'notifications': receipts,
        }
        state['alerts'].insert(0, alert)
        state['alerts'] = state['alerts'][:50]
        self.store.save()
        await self.broadcast('fire_alert', alert, user_id=target_key)
        return alert

    async def resolve_fire_alert(self, user_id: str | None = None) -> dict[str, Any]:
        target_key = self._workspace_key(user_id)
        state = self._workspace(target_key)
        is_clean = target_key != 'user-demo-1'
        now = now_iso()
        was_alarm = bool(state['sensors'].get('fireAlertActive'))
        prev = state['sensors']
        state['sensors'] = {
            'temperature': prev['temperature'] if is_clean else 27.5,
            'humidity': prev['humidity'] if is_clean else 58.0,
            'gasLevel': prev.get('gasLevel', 0) if is_clean else 18,
            'smokeLevel': prev['smokeLevel'] if is_clean else 14,
            'flameDetected': False,
            'alarmState': 'SAFE',
            'fireAlertActive': False,
            'buzzerMuted': True if (is_clean and was_alarm) else False,
            'sensorFault': False,
            'sensorFaultDetail': '',
            'warmupRemainingSec': prev.get('warmupRemainingSec', 0) if is_clean else 0,
            'fireEscapeTriggered': False,
            'lastHardwareSeenAt': prev.get('lastHardwareSeenAt') if is_clean else now,
            'source': prev.get('source', 'hardware') if is_clean else 'simulator',
            'updatedAt': now,
        }
        for alert in state['alerts']:
            if not alert.get('resolved'):
                alert['resolved'] = True
                alert['resolvedAt'] = now

        if was_alarm:
            await self._create_and_dispatch_fire_alert(
                'safe',
                'Hệ thống trở về an toàn dưới ngưỡng cảnh báo.',
                status='SAFE',
                user_id=target_key,
            )
            self.append_event('SAFE', 'SYSTEM', 'Hệ thống trở về trạng thái AN TOÀN (tắt còi trên kit)', user_id=target_key)
            self.enqueue_hardware_command('SAFE', {'uartLine': 'CMD:{id},SAFE'}, user_id=target_key)

        if not is_clean:
            self._append_history(state['sensors'], user_id=target_key)
        self.store.save()
        await self.broadcast(
            'fire_resolved',
            {'sensors': state['sensors'], 'alerts': state['alerts'], 'eventLog': state.get('eventLog', [])},
            user_id=target_key,
        )
        await self.broadcast(
            'telemetry',
            {'sensors': state['sensors'], 'history': state['telemetryHistory']},
            user_id=target_key,
        )
        return {'sensors': state['sensors'], 'alerts': state['alerts'], 'eventLog': state.get('eventLog', [])}

    async def update_device(
        self,
        device_id: str,
        is_on: bool | None = None,
        level: int | None = None,
        name: str | None = None,
        room: str | None = None,
        device_type: str | None = None,
        gpio_pin: str | None = None,
        power_watts: int | None = None,
        auto_rule: dict[str, Any] | None = None,
        user_id: str | None = None,
    ) -> dict[str, Any] | None:
        target_key = self._workspace_key(user_id)
        state = self._workspace(target_key)
        device = next((d for d in state['devices'] if d['id'] == device_id), None)
        if not device:
            return None

        if name is not None and name.strip():
            device['name'] = name.strip()
        if room is not None:
            device['room'] = room
        if device_type is not None:
            device['type'] = device_type
            default_levels = {'light': 80, 'ac': 25, 'fan': 2, 'speaker': 50}
            if device_type in default_levels and 'level' not in device:
                device['level'] = default_levels[device_type]
            elif device_type == 'plug':
                device.pop('level', None)
        if gpio_pin is not None:
            clean_pin = gpio_pin.strip()
            device['gpioPin'] = clean_pin if clean_pin else None
        if power_watts is not None:
            device['powerWatts'] = int(power_watts)
        if auto_rule is not None:
            device['autoRule'] = auto_rule
        prev_is_on = bool(device.get('isOn', False))
        if is_on is not None:
            device['isOn'] = is_on
        if level is not None:
            if device['type'] == 'ac':
                device['level'] = min(30, max(16, int(level)))
            elif device['type'] == 'fan':
                device['level'] = min(3, max(1, int(level)))
            else:
                device['level'] = min(100, max(0, int(level)))
        device['updatedAt'] = now_iso()

        if is_on is not None or level is not None:
            cmd = self.enqueue_hardware_command(
                'DEVICE',
                {
                    'deviceId': device['id'],
                    'pin': device.get('gpioPin'),
                    'relayChannel': device.get('relayChannel'),
                    'isOn': device['isOn'],
                    'level': device.get('level'),
                },
                user_id=target_key,
            )
            if is_on is not None:
                self._device_backups[cmd['id']] = (device['id'], prev_is_on)

        self.store.save()
        await self._forward_device_to_esp8266(device)
        await self.broadcast('device_updated', device, user_id=target_key)
        return device

    async def create_device(
        self,
        name: str,
        room: str,
        device_type: str,
        gpio_pin: str | None = None,
        power_watts: int | None = None,
        user_id: str | None = None,
    ) -> dict[str, Any]:
        target_key = self._workspace_key(user_id)
        state = self._workspace(target_key)
        default_watts = {
            'light': 15,
            'ac': 950,
            'fan': 45,
            'speaker': 20,
            'plug': 120,
        }
        default_levels: dict[str, int] = {
            'light': 80,
            'ac': 25,
            'fan': 2,
            'speaker': 50,
        }
        now = now_iso()
        next_ch = len(state['devices']) + 1
        new_device: dict[str, Any] = {
            'id': f'dev-{int(time.time() * 1000)}',
            'name': name.strip(),
            'room': room,
            'type': device_type,
            'gpioPin': gpio_pin.strip() if gpio_pin and gpio_pin.strip() else None,
            'relayChannel': next_ch,
            'isOn': False,
            'powerWatts': power_watts if power_watts is not None else default_watts.get(device_type, 50),
            'todayKwh': 0.0,
            'updatedAt': now,
        }
        if device_type in default_levels:
            new_device['level'] = default_levels[device_type]

        state['devices'].append(new_device)
        self.store.save()
        await self.broadcast('device_added', new_device, user_id=target_key)
        return new_device

    async def delete_device(self, device_id: str, user_id: str | None = None) -> bool:
        target_key = self._workspace_key(user_id)
        state = self._workspace(target_key)
        devices = state['devices']
        next_devices = [d for d in devices if d['id'] != device_id]
        if len(next_devices) == len(devices):
            return False
        state['devices'] = next_devices
        self.store.save()
        await self.broadcast('device_deleted', {'id': device_id}, user_id=target_key)
        return True

    # --- Dashboard Hardware, Widgets & Automation Rules ---
    async def update_hardware(self, patch: dict[str, Any], user_id: str | None = None) -> dict[str, Any]:
        target_key = self._workspace_key(user_id)
        state = self._workspace(target_key)
        hw = state.setdefault('hardware', {})
        if patch.get('deviceName'):
            hw['deviceName'] = str(patch['deviceName']).strip()
        if patch.get('boardType'):
            hw['boardType'] = str(patch['boardType']).strip()
        if patch.get('mcuType'):
            hw['mcuType'] = str(patch['mcuType']).strip()
        if patch.get('heartbeatSec') is not None:
            hw['heartbeatSec'] = int(patch['heartbeatSec'])
        if patch.get('offlineTimeoutSec') is not None:
            hw['offlineTimeoutSec'] = int(patch['offlineTimeoutSec'])
        if patch.get('regenerateToken'):
            hw['authToken'] = 'sh_' + secrets.token_hex(12)
        elif patch.get('authToken'):
            hw['authToken'] = str(patch['authToken']).strip()
        self.store.save()
        await self.broadcast('dashboard_updated', self.get_dashboard_config(user_id=target_key), user_id=target_key)
        return hw

    def get_dashboard_config(self, user_id: str | None = None) -> dict[str, Any]:
        state = self._workspace(user_id)
        return {
            'hardware': state.get('hardware', {}),
            'widgets': state.get('widgets', []),
            'automationRules': state.get('automationRules', []),
        }

    async def create_widget(self, payload: dict[str, Any], user_id: str | None = None) -> dict[str, Any]:
        target_key = self._workspace_key(user_id)
        state = self._workspace(target_key)
        widget = {
            'id': f'w-{int(time.time() * 1000)}',
            'title': str(payload['title']).strip(),
            'widgetType': payload['widgetType'],
            'pin': str(payload.get('pin') or 'V0').strip().upper(),
            'deviceId': payload.get('deviceId') or None,
            'min': payload.get('min', 0),
            'max': payload.get('max', 100),
            'unit': payload.get('unit', ''),
            'accentColor': payload.get('accentColor') or '#0BB5AD',
            'size': payload.get('size', 'half'),
        }
        state.setdefault('widgets', []).append(widget)
        self.store.save()
        await self.broadcast('dashboard_updated', self.get_dashboard_config(user_id=target_key), user_id=target_key)
        return widget

    async def update_widget(
        self,
        widget_id: str,
        patch: dict[str, Any],
        user_id: str | None = None,
    ) -> dict[str, Any] | None:
        target_key = self._workspace_key(user_id)
        state = self._workspace(target_key)
        widgets = state.setdefault('widgets', [])
        widget = next((w for w in widgets if w['id'] == widget_id), None)
        if not widget:
            return None
        for key, val in patch.items():
            if val is not None:
                widget[key] = str(val).strip().upper() if key == 'pin' else val
        self.store.save()
        await self.broadcast('dashboard_updated', self.get_dashboard_config(user_id=target_key), user_id=target_key)
        return widget

    async def delete_widget(self, widget_id: str, user_id: str | None = None) -> bool:
        target_key = self._workspace_key(user_id)
        state = self._workspace(target_key)
        widgets = state.setdefault('widgets', [])
        next_widgets = [w for w in widgets if w['id'] != widget_id]
        if len(next_widgets) == len(widgets):
            return False
        state['widgets'] = next_widgets
        self.store.save()
        await self.broadcast('dashboard_updated', self.get_dashboard_config(user_id=target_key), user_id=target_key)
        return True

    async def move_widget(
        self,
        widget_id: str,
        direction: str,
        user_id: str | None = None,
    ) -> list[dict[str, Any]] | None:
        target_key = self._workspace_key(user_id)
        state = self._workspace(target_key)
        widgets = state.setdefault('widgets', [])
        idx = next((i for i, w in enumerate(widgets) if w['id'] == widget_id), None)
        if idx is None:
            return None
        target_idx = idx - 1 if direction == 'up' else idx + 1
        if 0 <= target_idx < len(widgets):
            widgets[idx], widgets[target_idx] = widgets[target_idx], widgets[idx]
            self.store.save()
            await self.broadcast('dashboard_updated', self.get_dashboard_config(user_id=target_key), user_id=target_key)
        return widgets

    async def create_rule(self, payload: dict[str, Any], user_id: str | None = None) -> dict[str, Any]:
        target_key = self._workspace_key(user_id)
        state = self._workspace(target_key)
        rule = {
            'id': f'rule-{int(time.time() * 1000)}',
            'name': str(payload['name']).strip(),
            'sensor': payload['sensor'],
            'operator': payload.get('operator', '>='),
            'threshold': float(payload['threshold']),
            'action': payload['action'],
            'targetDeviceId': payload.get('targetDeviceId') or None,
            'sendSms': bool(payload.get('sendSms', True)),
            'sendEmail': bool(payload.get('sendEmail', True)),
            'sendMessenger': bool(payload.get('sendMessenger', True)),
            'enabled': bool(payload.get('enabled', True)),
        }
        state.setdefault('automationRules', []).append(rule)
        self.store.save()
        await self.broadcast('dashboard_updated', self.get_dashboard_config(user_id=target_key), user_id=target_key)
        return rule

    async def update_rule(
        self,
        rule_id: str,
        patch: dict[str, Any],
        user_id: str | None = None,
    ) -> dict[str, Any] | None:
        target_key = self._workspace_key(user_id)
        state = self._workspace(target_key)
        rules = state.setdefault('automationRules', [])
        rule = next((r for r in rules if r['id'] == rule_id), None)
        if not rule:
            return None
        for key, val in patch.items():
            if val is not None:
                rule[key] = val
        self.store.save()
        await self.broadcast('dashboard_updated', self.get_dashboard_config(user_id=target_key), user_id=target_key)
        return rule

    async def delete_rule(self, rule_id: str, user_id: str | None = None) -> bool:
        target_key = self._workspace_key(user_id)
        state = self._workspace(target_key)
        rules = state.setdefault('automationRules', [])
        next_rules = [r for r in rules if r['id'] != rule_id]
        if len(next_rules) == len(rules):
            return False
        state['automationRules'] = next_rules
        self.store.save()
        await self.broadcast('dashboard_updated', self.get_dashboard_config(user_id=target_key), user_id=target_key)
        return True

    async def _forward_device_to_esp8266(self, device: dict[str, Any]) -> None:
        esp_url = os.getenv('ESP8266_BASE_URL', '').strip().rstrip('/')
        if not esp_url:
            return
        try:
            async with httpx.AsyncClient(timeout=2.0) as client:
                await client.post(
                    f'{esp_url}/relay',
                    json={
                        'id': device['id'],
                        'pin': device.get('gpioPin'),
                        'isOn': device['isOn'],
                        'level': device.get('level'),
                    },
                )
        except Exception:
            pass
