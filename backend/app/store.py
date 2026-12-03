from __future__ import annotations

import json
import math
import os
import secrets
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

from .auth_utils import hash_secret


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def create_initial_history() -> list[dict[str, Any]]:
    now = datetime.now(timezone.utc)
    points: list[dict[str, Any]] = []
    for i in range(11, -1, -1):
        ts = (now - timedelta(hours=i)).isoformat()
        points.append({
            'timestamp': ts,
            'temperature': round(26.5 + math.sin(i * 0.5) * 1.8, 1),
            'humidity': round(60.0 + math.cos(i * 0.4) * 5.0, 1),
            'smokeLevel': 12 + (i % 4),
            'gasLevel': 16 + (i % 5),
            'powerKwh': round(0.8 + (i % 4) * 0.25, 2),
        })
    return points


def create_seed_database() -> dict[str, Any]:
    now = now_iso()
    return {
        'users': [
            {
                'id': 'user-demo-1',
                'name': 'Chủ nhà',
                'email': 'demo@smarthome.vn',
                'passwordHash': hash_secret('123456'),
                'phone': '+84901234567',
                'alertEmail': 'demo@smarthome.vn',
                'smsEnabled': True,
                'emailEnabled': True,
                'createdAt': now,
            }
        ],
        'devices': [
            {
                'id': 'dev-light-1',
                'name': 'Đèn 1',
                'room': 'living_room',
                'type': 'light',
                'gpioPin': 'PD2 (IN1)',
                'relayChannel': 1,
                'isOn': True,
                'level': 100,
                'powerWatts': 18,
                'todayKwh': 0.42,
                'updatedAt': now,
            },
            {
                'id': 'dev-light-2',
                'name': 'Đèn 2',
                'room': 'entrance',
                'type': 'light',
                'gpioPin': 'PF11 (IN2)',
                'relayChannel': 2,
                'isOn': False,
                'level': 100,
                'powerWatts': 18,
                'todayKwh': 0.21,
                'updatedAt': now,
            },
        ],
        'doorLock': {
            'id': 'lock-main-door',
            'name': 'Khóa cửa chính',
            'room': 'entrance',
            'gpioPin': 'PD6',
            'isLocked': True,
            'doorState': 'IDLE',
            'pulseSeconds': 3,
            'restSeconds': 5,
            'failedAttempts': 0,
            'appLockedUntil': None,
            'restUntil': None,
            'pulseUntil': None,
            'mustChangeDefaultPin': True,
            'pinHash': hash_secret('123456'),
            'pinLength': 6,
            'lastChangedAt': now,
            'lastActionBy': 'Hệ thống',
            'lastSource': 'CODE',
            'rfidCards': [],
        },
        'sensors': {
            'temperature': 27.8,
            'humidity': 58.4,
            'gasLevel': 18,
            'smokeLevel': 14,
            'flameDetected': False,
            'alarmState': 'SAFE',
            'fireAlertActive': False,
            'buzzerMuted': False,
            'sensorFault': False,
            'sensorFaultDetail': '',
            'warmupRemainingSec': 0,
            'fireEscapeTriggered': False,
            'lastHardwareSeenAt': now,
            'source': 'simulator',
            'updatedAt': now,
        },
        'telemetryHistory': create_initial_history(),
        'alerts': [],
        'eventLog': [
            {
                'id': 'evt-seed-1',
                'code': 'OPEN',
                'source': 'CODE',
                'message': 'Mở cửa chính bằng mã PIN',
                'timestamp': now,
            }
        ],
        'hardware': {
            'deviceName': 'SmartHome Hub',
            'boardType': 'STM32F407 + ESP8266',
            'mcuType': 'STM32F407VET6',
            'uartBaud': 115200,
            'offlineTimeoutSec': 60,
            'authToken': 'sh_' + secrets.token_hex(12),
            'heartbeatSec': 2,
        },
        'widgets': [
            {
                'id': 'w-thermo',
                'title': 'Nhiệt độ phòng',
                'widgetType': 'thermometer',
                'pin': 'PC10/11',
                'min': -20,
                'max': 100,
                'unit': '°C',
                'accentColor': '#F59E0B',
                'size': 'full',
            },
            {
                'id': 'w-humid',
                'title': 'Độ ẩm không khí',
                'widgetType': 'humidity_dial',
                'pin': 'PC10/11',
                'min': 0,
                'max': 100,
                'unit': '%',
                'accentColor': '#0BB5AD',
                'size': 'full',
            },
            {
                'id': 'w-smoke',
                'title': 'Cảm biến Khói',
                'widgetType': 'smoke_gauge',
                'pin': 'PA4',
                'min': 0,
                'max': 500,
                'unit': 'ppm',
                'accentColor': '#EF4444',
                'size': 'half',
            },
            {
                'id': 'w-gas',
                'title': 'Cảm biến Khí Gas',
                'widgetType': 'gas_gauge',
                'pin': 'PA5',
                'min': 0,
                'max': 500,
                'unit': 'ppm',
                'accentColor': '#F59E0B',
                'size': 'half',
            },
            {
                'id': 'w-sw-light1',
                'title': 'Đèn 1',
                'widgetType': 'switch',
                'pin': 'PD2',
                'deviceId': 'dev-light-1',
                'accentColor': '#0BB5AD',
                'size': 'half',
            },
            {
                'id': 'w-sw-light2',
                'title': 'Đèn 2',
                'pin': 'PF11',
                'widgetType': 'switch',
                'deviceId': 'dev-light-2',
                'accentColor': '#0EA5E9',
                'size': 'half',
            },
            {
                'id': 'w-door-lock',
                'title': 'Khóa cửa chính',
                'widgetType': 'door_lock',
                'pin': 'PD6',
                'accentColor': '#0BB5AD',
                'size': 'half',
            },
            {
                'id': 'w-fire-btn',
                'title': 'Cảnh báo cháy',
                'widgetType': 'fire_trigger',
                'pin': 'PF8',
                'accentColor': '#EF4444',
                'size': 'half',
            },
        ],
        'automationRules': [
            {
                'id': 'rule-warn-temp',
                'name': 'Cảnh báo nhiệt độ cao (≥ 45°C)',
                'sensor': 'temperature',
                'operator': '>=',
                'threshold': 45,
                'action': 'fire_alert',
                'sendSms': True,
                'sendEmail': True,
                'enabled': True,
            },
            {
                'id': 'rule-fire-temp',
                'name': 'Báo động cháy nhiệt độ cực cao (≥ 57°C)',
                'sensor': 'temperature',
                'operator': '>=',
                'threshold': 57,
                'action': 'fire_alert',
                'sendSms': True,
                'sendEmail': True,
                'enabled': True,
            },
            {
                'id': 'rule-fire-smoke',
                'name': 'Báo động cháy khi khói cao (≥ 200 ppm)',
                'sensor': 'smokeLevel',
                'operator': '>=',
                'threshold': 200,
                'action': 'fire_alert',
                'sendSms': True,
                'sendEmail': True,
                'enabled': True,
            },
            {
                'id': 'rule-alarm-gas',
                'name': 'Báo động rò rỉ khí Gas (≥ 200 ppm)',
                'sensor': 'gasLevel',
                'operator': '>=',
                'threshold': 200,
                'action': 'fire_alert',
                'sendSms': True,
                'sendEmail': True,
                'enabled': True,
            },
        ],
    }


class JsonStore:
    def __init__(self, file_path: str | Path | None = None) -> None:
        default_path = Path.cwd() / 'data' / 'db.json'
        self.file_path = Path(file_path) if file_path else default_path
        self.data = self._load_or_seed()

    def _load_or_seed(self) -> dict[str, Any]:
        if self.file_path.exists():
            try:
                parsed = json.loads(self.file_path.read_text(encoding='utf-8'))
                if isinstance(parsed, dict) and 'users' in parsed and 'devices' in parsed:
                    seeded = create_seed_database()
                    for key in ('hardware', 'widgets', 'automationRules', 'eventLog'):
                        if key not in parsed:
                            parsed[key] = seeded[key]
                    if isinstance(parsed.get('doorLock'), dict):
                        for k, v in seeded['doorLock'].items():
                            parsed['doorLock'].setdefault(k, v)
                    if isinstance(parsed.get('sensors'), dict):
                        for k, v in seeded['sensors'].items():
                            parsed['sensors'].setdefault(k, v)
                    return parsed
            except Exception:
                pass
        seeded = create_seed_database()
        self._persist(seeded)
        return seeded

    def _persist(self, payload: dict[str, Any]) -> None:
        self.file_path.parent.mkdir(parents=True, exist_ok=True)
        tmp_path = Path(f'{self.file_path}.tmp')
        tmp_path.write_text(json.dumps(payload, indent=2, ensure_ascii=False), encoding='utf-8')
        os.replace(tmp_path, self.file_path)

    def save(self) -> None:
        self._persist(self.data)

    @staticmethod
    def to_public_user(user: dict[str, Any]) -> dict[str, Any]:
        return {k: v for k, v in user.items() if k != 'passwordHash'}
