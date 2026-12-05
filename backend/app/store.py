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


def create_clean_workspace(
    username: str,
    door_pin: str = '123456',
    device_token: str | None = None,
) -> dict[str, Any]:
    """Create a 100% clean workspace with zero mockup devices, alerts, or telemetry."""
    now = now_iso()
    return {
        'simulatorEnabled': False,
        'devices': [],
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
            'mustChangeDefaultPin': False,
            'pinHash': hash_secret(door_pin),
            'pinLength': len(door_pin),
            'lastChangedAt': now,
            'lastActionBy': 'Chưa mở lần nào',
            'lastSource': 'SYSTEM',
            'rfidCards': [],
        },
        'sensors': {
            'temperature': 0.0,
            'humidity': 0.0,
            'gasLevel': 0,
            'smokeLevel': 0,
            'flameDetected': False,
            'alarmState': 'SAFE',
            'fireAlertActive': False,
            'buzzerMuted': False,
            'sensorFault': False,
            'sensorFaultDetail': '',
            'warmupRemainingSec': 0,
            'fireEscapeTriggered': False,
            'alertSuppressedUntil': None,
            'lastHardwareSeenAt': None,
            'source': 'hardware',
            'updatedAt': now,
        },
        'telemetryHistory': [],
        'alerts': [],
        'eventLog': [],
        'queuedCommands': [],
        'hardware': {
            'deviceName': f'SmartHome ({username})',
            'boardType': 'STM32F407 + ESP8266',
            'mcuType': 'STM32F407VET6',
            'uartBaud': 115200,
            'offlineTimeoutSec': 60,
            'authToken': device_token or ('sh_' + secrets.token_hex(12)),
            'heartbeatSec': 2,
        },
        'widgets': [],
        'automationRules': [],
    }


def create_user1_hardware_devices(now: str) -> list[dict[str, Any]]:
    return [
        {
            'id': 'dev-light-1',
            'name': 'Đèn 1',
            'room': 'living_room',
            'type': 'light',
            'gpioPin': 'PF11 (IN2)',
            'relayChannel': 1,
            'isOn': False,
            'level': 100,
            'powerWatts': 18,
            'todayKwh': 0.0,
            'updatedAt': now,
        },
        {
            'id': 'dev-light-2',
            'name': 'Đèn 2',
            'room': 'entrance',
            'type': 'light',
            'gpioPin': 'PD6 (IN3)',
            'relayChannel': 2,
            'isOn': False,
            'level': 100,
            'powerWatts': 18,
            'todayKwh': 0.0,
            'updatedAt': now,
        },
    ]


def create_user1_hardware_widgets() -> list[dict[str, Any]]:
    return [
        {
            'id': 'w-thermo',
            'title': 'Nhiệt độ phòng',
            'widgetType': 'thermometer',
            'pin': 'SHTC3',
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
            'pin': 'SHTC3',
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
            'pin': 'PF11',
            'deviceId': 'dev-light-1',
            'accentColor': '#0BB5AD',
            'size': 'half',
        },
        {
            'id': 'w-sw-light2',
            'title': 'Đèn 2',
            'widgetType': 'switch',
            'pin': 'PD6',
            'deviceId': 'dev-light-2',
            'accentColor': '#0EA5E9',
            'size': 'half',
        },
        {
            'id': 'w-door-lock',
            'title': 'Khóa cửa chính',
            'widgetType': 'door_lock',
            'pin': 'PD2',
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
    ]


def create_default_automation_rules() -> list[dict[str, Any]]:
    return [
        {
            'id': 'rule-warn-temp',
            'name': 'Cảnh báo nhiệt độ cao (≥ 45°C)',
            'sensor': 'temperature',
            'operator': '>=',
            'threshold': 45,
            'action': 'fire_alert',
            'sendSms': True,
            'sendEmail': True,
            'sendMessenger': True,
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
            'sendMessenger': True,
            'enabled': True,
        },
        {
            'id': 'rule-fire-smoke',
            'name': 'Báo động cháy khói (≥ 200 ppm)',
            'sensor': 'smokeLevel',
            'operator': '>=',
            'threshold': 200,
            'action': 'fire_alert',
            'sendSms': True,
            'sendEmail': True,
            'sendMessenger': True,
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
            'sendMessenger': True,
            'enabled': True,
        },
    ]


def create_user1_record(now: str | None = None) -> tuple[dict[str, Any], dict[str, Any]]:
    ts = now or now_iso()
    user_record = {
        'id': 'user-1',
        'username': 'user1',
        'name': 'user1',
        'email': 'user1@smarthome.vn',
        'passwordHash': hash_secret('123456'),
        'phone': '',
        'alertEmail': 'user1@smarthome.vn',
        'smsEnabled': False,
        'emailEnabled': True,
        'messengerPsid': '40571478702466906',
        'messengerEnabled': True,
        'pushEnabled': True,
        'expoPushTokens': [],
        'dataMode': 'clean',
        'createdAt': ts,
    }
    workspace = create_clean_workspace(
        username='user1',
        door_pin='1234',
        device_token='sh_user1_hw_token',
    )
    workspace['devices'] = create_user1_hardware_devices(ts)
    workspace['widgets'] = create_user1_hardware_widgets()
    workspace['automationRules'] = create_default_automation_rules()
    workspace['doorLock']['gpioPin'] = 'PD2 (IN1)'
    workspace['doorLock']['mustChangeDefaultPin'] = True
    workspace['hardware']['deviceName'] = 'BKIT-ARM4 SmartHome (user1)'
    workspace['hardware']['mcuType'] = 'STM32F407ZGT6'
    return user_record, workspace


def create_seed_database() -> dict[str, Any]:
    now = now_iso()
    user1, user1_ws = create_user1_record(now)
    return {
        'users': [
            {
                'id': 'user-demo-1',
                'username': 'demo',
                'name': 'Chủ nhà',
                'email': 'demo@smarthome.vn',
                'passwordHash': hash_secret('123456'),
                'phone': '+84901234567',
                'alertEmail': 'demo@smarthome.vn',
                'smsEnabled': True,
                'emailEnabled': True,
                'messengerPsid': '',
                'messengerEnabled': False,
                'pushEnabled': True,
                'expoPushTokens': [],
                'dataMode': 'demo',
                'createdAt': now,
            },
            user1,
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
            'alertSuppressedUntil': None,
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
        'queuedCommands': [],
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
                'widgetType': 'switch',
                'pin': 'PF11',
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
                'name': 'Báo động cháy khói (≥ 200 ppm)',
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
        'workspaces': {
            user1['id']: user1_ws,
        },
    }


class JsonStore:
    """State store supporting MongoDB Atlas persistence with local JSON fallback."""

    def __init__(
        self,
        file_path: str | Path | None = None,
        mongo_uri: str | None = None,
        mongo_db: str | None = None,
        mongo_collection: str | None = None,
    ) -> None:
        default_path = Path.cwd() / 'data' / 'db.json'
        self.file_path = Path(file_path) if file_path else default_path
        self._collection: Any = None
        self.mongo_db_name = ''
        self.mongo_collection_name = ''
        self.storage_backend = 'json'

        # Keep explicit test file paths completely isolated from MongoDB.
        resolved_uri = (
            ''
            if file_path is not None
            else (mongo_uri if mongo_uri is not None else os.getenv('MONGODB_URI', '').strip())
        )
        if resolved_uri:
            from pymongo import MongoClient

            self.mongo_db_name = (
                (mongo_db or os.getenv('MONGODB_DB', 'smarthome_db')).strip() or 'smarthome_db'
            )
            self.mongo_collection_name = (
                (mongo_collection or os.getenv('MONGODB_COLLECTION', 'smarthome_state')).strip()
                or 'smarthome_state'
            )
            client: Any = MongoClient(resolved_uri, serverSelectionTimeoutMS=8000)
            self._collection = client[self.mongo_db_name][self.mongo_collection_name]
            self.storage_backend = 'mongodb'

        self.data = self._load_or_seed()

    @staticmethod
    def _normalize_loaded_state(parsed: dict[str, Any]) -> bool:
        """Apply incremental defaults and ensure user1 matches hardware kit config."""
        seeded = create_seed_database()
        dirty = False
        for key in ('hardware', 'widgets', 'automationRules', 'eventLog', 'queuedCommands'):
            if key not in parsed:
                parsed[key] = seeded[key]
                dirty = True
        if 'workspaces' not in parsed or not isinstance(parsed.get('workspaces'), dict):
            parsed['workspaces'] = {}
            dirty = True
        if isinstance(parsed.get('doorLock'), dict):
            for k, v in seeded['doorLock'].items():
                parsed['doorLock'].setdefault(k, v)
        if isinstance(parsed.get('sensors'), dict):
            for k, v in seeded['sensors'].items():
                parsed['sensors'].setdefault(k, v)
        for u in parsed.get('users', []):
            if isinstance(u, dict):
                u.setdefault('messengerPsid', '')
                u.setdefault('messengerEnabled', False)
                u.setdefault('pushEnabled', True)
                u.setdefault('expoPushTokens', [])
                if u.get('id') == 'user-1' and not u.get('messengerPsid'):
                    u['messengerPsid'] = '40571478702466906'
                    u['messengerEnabled'] = True
                    dirty = True
        if not any(
            u.get('id') == 'user-1' or u.get('username') == 'user1'
            for u in parsed['users']
        ):
            user1, user1_ws = create_user1_record()
            parsed['users'].append(user1)
            parsed['workspaces'][user1['id']] = user1_ws
            dirty = True
        else:
            u1_ws = parsed.get('workspaces', {}).get('user-1')
            if isinstance(u1_ws, dict) and (
                not u1_ws.get('devices')
                and not u1_ws.get('widgets')
                and u1_ws.get('sensors', {}).get('lastHardwareSeenAt') is None
            ):
                _, fresh_u1_ws = create_user1_record()
                u1_ws['devices'] = fresh_u1_ws['devices']
                u1_ws['widgets'] = fresh_u1_ws['widgets']
                if not u1_ws.get('automationRules'):
                    u1_ws['automationRules'] = fresh_u1_ws['automationRules']
                u1_ws['hardware'] = {**u1_ws.get('hardware', {}), **fresh_u1_ws['hardware']}
                if u1_ws.get('doorLock', {}).get('lastActionBy') == 'Chưa mở lần nào':
                    u1_ws['doorLock'] = fresh_u1_ws['doorLock']
                dirty = True
        return dirty

    def _load_or_seed(self) -> dict[str, Any]:
        if self._collection is not None:
            doc = self._collection.find_one({'_id': 'primary'})
            if isinstance(doc, dict):
                doc.pop('_id', None)
                if 'users' in doc and 'devices' in doc:
                    if self._normalize_loaded_state(doc):
                        self._persist(doc)
                    return doc
            seeded = create_seed_database()
            self._persist(seeded)
            return seeded

        if self.file_path.exists():
            try:
                parsed = json.loads(self.file_path.read_text(encoding='utf-8'))
                if isinstance(parsed, dict) and 'users' in parsed and 'devices' in parsed:
                    if self._normalize_loaded_state(parsed):
                        self._persist(parsed)
                    return parsed
            except Exception:
                pass
        seeded = create_seed_database()
        self._persist(seeded)
        return seeded

    def _persist(self, payload: dict[str, Any], sync_remote: bool = True) -> None:
        if self._collection is not None:
            if not sync_remote:
                return
            clean_payload = {k: v for k, v in payload.items() if k != '_id'}
            self._collection.replace_one(
                {'_id': 'primary'},
                {'_id': 'primary', **clean_payload},
                upsert=True,
            )
            return
        self.file_path.parent.mkdir(parents=True, exist_ok=True)
        tmp_path = Path(f'{self.file_path}.tmp')
        tmp_path.write_text(json.dumps(payload, indent=2, ensure_ascii=False), encoding='utf-8')
        os.replace(tmp_path, self.file_path)

    def save(self, sync_remote: bool = True) -> None:
        self._persist(self.data, sync_remote=sync_remote)

    def find_user(self, identifier: str) -> dict[str, Any] | None:
        norm = identifier.strip().lower()
        if not norm:
            return None
        for u in self.data.get('users', []):
            if (
                u.get('email', '').lower() == norm
                or u.get('username', '').lower() == norm
                or u.get('id', '').lower() == norm
            ):
                return u
        return None

    def get_workspace(self, user_id: str | None = None) -> dict[str, Any]:
        workspaces = self.data.setdefault('workspaces', {})
        if user_id and user_id in workspaces:
            return workspaces[user_id]
        return self.data

    def resolve_hardware_user_id(
        self,
        device_token: str | None = None,
        target_user: str | None = None,
    ) -> str | None:
        token = (device_token or '').strip()
        if token:
            for uid, ws in self.data.get('workspaces', {}).items():
                if ws.get('hardware', {}).get('authToken') == token:
                    return uid
            if self.data.get('hardware', {}).get('authToken') == token:
                return 'user-demo-1'
        if target_user:
            user = self.find_user(target_user)
            if user:
                return user['id']
        return None

    @staticmethod
    def to_public_user(user: dict[str, Any]) -> dict[str, Any]:
        return {k: v for k, v in user.items() if k != 'passwordHash'}
