from __future__ import annotations

import os
from pathlib import Path
from fastapi.testclient import TestClient
import pytest

# Isolate pytest collection & fixtures from any MONGODB_URI in local backend/.env
os.environ['MONGODB_URI'] = ''

from app.main import create_app


@pytest.fixture()
def client(tmp_path: Path) -> TestClient:
    db_file = tmp_path / 'db.json'
    app = create_app(db_path=db_file, enable_simulator_loop=False)
    with TestClient(app) as test_client:
        yield test_client


def get_demo_token(client: TestClient) -> str:
    res = client.post('/api/auth/login', json={'email': 'demo@smarthome.vn', 'password': '123456'})
    assert res.status_code == 200
    return res.json()['token']


def test_health(client: TestClient) -> None:
    res = client.get('/health')
    assert res.status_code == 200
    assert res.json()['status'] == 'ok'


def test_register_and_login(client: TestClient) -> None:
    reg = client.post(
        '/api/auth/register',
        json={
            'email': 'khach@example.com',
            'password': 'password123',
            'phone': '+84987654321',
        },
    )
    assert reg.status_code == 201
    assert reg.json()['user']['email'] == 'khach@example.com'
    assert reg.json()['user']['name'] == 'khach'

    bad = client.post('/api/auth/login', json={'email': 'khach@example.com', 'password': 'wrong'})
    assert bad.status_code == 401

    good = client.post(
        '/api/auth/login',
        json={'email': 'khach@example.com', 'password': 'password123'},
    )
    assert good.status_code == 200
    assert good.json()['token']


def test_toggle_device_and_level(client: TestClient) -> None:
    token = get_demo_token(client)
    headers = {'Authorization': f'Bearer {token}'}

    snapshot = client.get('/api/devices', headers=headers)
    assert snapshot.status_code == 200
    first = snapshot.json()['devices'][0]

    patched = client.patch(
        f"/api/devices/{first['id']}",
        headers=headers,
        json={
            'isOn': not first['isOn'],
            'level': 90,
            'name': 'Đèn phòng khách VIP',
            'gpioPin': 'D5',
            'powerWatts': 24,
            'autoRule': {'enabled': True, 'triggerTempHigh': 32.0, 'turnOffOnFire': True},
        },
    )
    assert patched.status_code == 200
    assert patched.json()['device']['isOn'] is (not first['isOn'])
    assert patched.json()['device']['level'] == 90
    assert patched.json()['device']['name'] == 'Đèn phòng khách VIP'
    assert patched.json()['device']['gpioPin'] == 'D5'
    assert patched.json()['device']['powerWatts'] == 24
    assert patched.json()['device']['autoRule']['turnOffOnFire'] is True


def test_create_and_delete_device(client: TestClient) -> None:
    token = get_demo_token(client)
    headers = {'Authorization': f'Bearer {token}'}

    created = client.post(
        '/api/devices',
        headers=headers,
        json={
            'name': 'Đèn ban công',
            'room': 'living_room',
            'type': 'light',
            'gpioPin': 'D9',
            'powerWatts': 12,
        },
    )
    assert created.status_code == 201
    new_device = created.json()['device']
    assert new_device['name'] == 'Đèn ban công'
    assert new_device['gpioPin'] == 'D9'

    snapshot = client.get('/api/devices', headers=headers)
    assert any(d['id'] == new_device['id'] for d in snapshot.json()['devices'])

    deleted = client.delete(f"/api/devices/{new_device['id']}", headers=headers)
    assert deleted.status_code == 200
    assert deleted.json()['deletedId'] == new_device['id']

    missing = client.delete(f"/api/devices/{new_device['id']}", headers=headers)
    assert missing.status_code == 404


def test_door_lock_change_pin_and_unlock(client: TestClient) -> None:
    token = get_demo_token(client)
    headers = {'Authorization': f'Bearer {token}'}

    bad = client.post(
        '/api/lock/change-pin',
        headers=headers,
        json={'currentPin': '999999', 'newPin': '2468'},
    )
    assert bad.status_code == 403

    ok = client.post(
        '/api/lock/change-pin',
        headers=headers,
        json={'currentPin': '1234', 'newPin': '2468'},
    )
    assert ok.status_code == 200
    assert ok.json()['doorLock']['pinLength'] == 4
    assert ok.json()['doorLock']['mustChangeDefaultPin'] is False

    # DOOR-10: Unlock from APP requires PIN
    no_pin = client.post(
        '/api/lock/toggle',
        headers=headers,
        json={'isLocked': False},
    )
    assert no_pin.status_code == 400

    # DOOR-11: Command older than 10s must be rejected
    stale = client.post(
        '/api/lock/toggle',
        headers=headers,
        json={'isLocked': False, 'pin': '2468', 'commandTimestamp': 1000.0},
    )
    assert stale.status_code == 408

    unlock = client.post(
        '/api/lock/toggle',
        headers=headers,
        json={'isLocked': False, 'pin': '2468'},
    )
    assert unlock.status_code == 200
    assert unlock.json()['doorLock']['isLocked'] is False
    assert unlock.json()['doorLock']['doorState'] == 'OPEN'

    # Test wrong PIN 5 times lockout (DOOR-10)
    for idx in range(5):
        wrong = client.post(
            '/api/lock/toggle',
            headers=headers,
            json={'isLocked': False, 'pin': '0000'},
        )
        assert wrong.status_code == 403
    locked_out = client.post(
        '/api/lock/toggle',
        headers=headers,
        json={'isLocked': False, 'pin': '2468'},
    )
    assert locked_out.status_code == 423


def test_rfid_management_and_lock_config(client: TestClient) -> None:
    token = get_demo_token(client)
    headers = {'Authorization': f'Bearer {token}'}

    cfg = client.patch('/api/lock/config', headers=headers, json={'pulseSeconds': 4})
    assert cfg.status_code == 200
    assert cfg.json()['doorLock']['pulseSeconds'] == 4

    added = client.post('/api/lock/rfid', headers=headers, json={'uid': 'DEADBEEF', 'label': 'Thẻ khách'})
    assert added.status_code == 201
    assert any(c['uid'] == 'DEADBEEF' for c in added.json()['doorLock']['rfidCards'])

    removed = client.delete('/api/lock/rfid/DEADBEEF', headers=headers)
    assert removed.status_code == 200
    assert all(c['uid'] != 'DEADBEEF' for c in removed.json()['doorLock']['rfidCards'])


def test_fire_simulate_mute_notifications_and_resolve(client: TestClient) -> None:
    token = get_demo_token(client)
    headers = {'Authorization': f'Bearer {token}'}

    sim = client.post('/api/alerts/fire/simulate', headers=headers, json={'reason': 'Test cháy', 'mode': 'fire'})
    assert sim.status_code == 201
    alert = sim.json()['alert']
    assert alert['resolved'] is False
    channels = {n['channel']: n['status'] for n in alert['notifications']}
    assert channels.get('email') == 'sent'
    assert channels.get('sms') == 'sent'
    assert 'messenger' not in channels

    # UI-06: Muting buzzer does NOT clear fireAlertActive
    muted = client.post('/api/alerts/mute', headers=headers)
    assert muted.status_code == 200
    assert muted.json()['sensors']['buzzerMuted'] is True
    assert muted.json()['sensors']['fireAlertActive'] is True

    res = client.post('/api/alerts/fire/resolve', headers=headers)
    assert res.status_code == 200
    assert res.json()['sensors']['fireAlertActive'] is False
    assert res.json()['sensors']['alarmState'] == 'SAFE'


def test_bkit_arm4_uart_env_and_fire_escape(client: TestClient) -> None:
    token = get_demo_token(client)
    headers = {'Authorization': f'Bearer {token}'}

    # ENV:<t*10>,<h*10>,<gas>,<smoke> -> 46.5°C (>=45°C), 52.0% RH, 90 gas, 275 smoke
    res = client.post(
        '/api/iot/telemetry',
        json={'uartLine': 'ENV:465,520,90,275'},
    )
    assert res.status_code == 200
    data = res.json()
    assert data['sensors']['temperature'] == 46.5
    assert data['sensors']['humidity'] == 52.0
    assert data['sensors']['gasLevel'] == 90
    assert data['sensors']['smokeLevel'] == 275
    assert data['sensors']['fireAlertActive'] is True
    assert data['sensors']['fireEscapeTriggered'] is True

    lock_res = client.get('/api/lock', headers=headers).json()
    assert lock_res['doorLock']['lastSource'] == 'FIRE'


def test_dashboard_widgets_hardware_and_automation_rules(client: TestClient) -> None:
    token = get_demo_token(client)
    headers = {'Authorization': f'Bearer {token}'}

    cfg = client.get('/api/dashboard/config', headers=headers)
    assert cfg.status_code == 200
    assert cfg.json()['hardware']['authToken'].startswith('sh_')
    assert 'STM32F407' in cfg.json()['hardware']['boardType']
    assert len(cfg.json()['widgets']) >= 6

    hw = client.put(
        '/api/dashboard/hardware',
        headers=headers,
        json={'deviceName': 'BKIT-ARM4 Phòng khách', 'regenerateToken': True},
    )
    assert hw.status_code == 200
    assert hw.json()['hardware']['deviceName'] == 'BKIT-ARM4 Phòng khách'
    assert hw.json()['hardware']['authToken'].startswith('sh_')

    w_res = client.post(
        '/api/dashboard/widgets',
        headers=headers,
        json={
            'title': 'Đèn 2 Relay',
            'widgetType': 'switch',
            'pin': 'PF11',
            'deviceId': 'dev-light-2',
            'size': 'half',
        },
    )
    assert w_res.status_code == 201
    widget_id = w_res.json()['widget']['id']

    w_patch = client.patch(
        f'/api/dashboard/widgets/{widget_id}',
        headers=headers,
        json={'pin': 'V9', 'title': 'Đèn hành lang'},
    )
    assert w_patch.status_code == 200
    assert w_patch.json()['widget']['pin'] == 'V9'

    w_del = client.delete(f'/api/dashboard/widgets/{widget_id}', headers=headers)
    assert w_del.status_code == 200

    # Create automation rule: turn ON Đèn 2 when temp >= 29
    r_res = client.post(
        '/api/dashboard/rules',
        headers=headers,
        json={
            'name': 'Tự bật Đèn 2 khi nóng',
            'sensor': 'temperature',
            'operator': '>=',
            'threshold': 29,
            'action': 'turn_on_device',
            'targetDeviceId': 'dev-light-2',
            'enabled': True,
        },
    )
    assert r_res.status_code == 201

    client.post(
        '/api/iot/telemetry',
        json={'temperature': 30.5, 'humidity': 55.0, 'gasLevel': 20, 'smokeLevel': 15},
    )
    snap = client.get('/api/devices', headers=headers).json()
    light2 = next(d for d in snap['devices'] if d['id'] == 'dev-light-2')
    assert light2['isOn'] is True


def test_user1_clean_mode_hardware_isolation_admin_and_swagger(client: TestClient) -> None:
    # 1. Verify Admin portal, Swagger docs, OpenAPI schema, and Hardware Guide
    assert client.get('/admin').status_code == 200
    assert client.get('/docs').status_code == 200
    assert client.get('/hardware-guide').status_code == 200
    openapi = client.get('/openapi.json').json()
    assert '/api/iot/telemetry' in openapi['paths']
    assert '/api/iot/commands' in openapi['paths']

    # 2. user1 login by short username works & has hardware-matched defaults without mock telemetry
    u1_login = client.post('/api/auth/login', json={'email': 'user1', 'password': '123456'})
    assert u1_login.status_code == 200
    assert u1_login.json()['user']['messengerPsid'] == '40571478702466906'
    assert u1_login.json()['user']['messengerEnabled'] is True
    u1_token = u1_login.json()['token']
    u1_headers = {'Authorization': f'Bearer {u1_token}'}

    u1_snap = client.get('/api/devices', headers=u1_headers).json()
    assert len(u1_snap['devices']) == 2
    assert u1_snap['devices'][0]['relayChannel'] == 1
    assert u1_snap['devices'][1]['relayChannel'] == 2
    assert len(u1_snap['widgets']) == 8
    assert u1_snap['doorLock']['mustChangeDefaultPin'] is True
    assert u1_snap['doorLock']['pinLength'] == 4
    assert u1_snap['telemetryHistory'] == []
    assert u1_snap['alerts'] == []
    assert u1_snap['eventLog'] == []
    assert u1_snap['sensors']['temperature'] == 0.0
    assert u1_snap['sensors']['humidity'] == 0.0
    assert u1_snap['sensors']['gasLevel'] == 0
    assert u1_snap['sensors']['smokeLevel'] == 0
    assert u1_snap['sensors']['lastHardwareSeenAt'] is None

    # 3. Hardware pushes real data using user1 device token -> updates ONLY user1
    hw_push = client.post(
        '/api/iot/telemetry',
        headers={'x-device-token': 'sh_user1_hw_token'},
        json={'temperature': 31.2, 'humidity': 62.5, 'gasLevel': 24, 'smokeLevel': 19},
    )
    assert hw_push.status_code == 200
    assert hw_push.json()['targetUserId'] == 'user-1'

    u1_after = client.get('/api/devices', headers=u1_headers).json()
    assert u1_after['sensors']['temperature'] == 31.2
    assert u1_after['sensors']['humidity'] == 62.5
    assert u1_after['sensors']['source'] == 'hardware'
    assert len(u1_after['telemetryHistory']) == 1

    # 4. Toggle Đèn 1 on user1 -> hardware polls /api/iot/commands & acknowledges
    light1_id = u1_snap['devices'][0]['id']
    toggle = client.patch(f'/api/devices/{light1_id}', headers=u1_headers, json={'isOn': True})
    assert toggle.status_code == 200

    cmds_res = client.get('/api/iot/commands', headers={'x-device-token': 'sh_user1_hw_token'})
    assert cmds_res.status_code == 200
    cmds = cmds_res.json()['commands']
    assert len(cmds) >= 1
    assert cmds[-1]['isOn'] is True
    assert cmds[-1]['uartLine'] == f"CMD:{cmds[-1]['id']},LIGHT,1,1"

    ack_res = client.post(
        '/api/iot/commands/ack',
        headers={'x-device-token': 'sh_user1_hw_token'},
        json={
            'commandIds': [c['id'] for c in cmds],
            'results': [{'id': c['id'], 'status': 'OK'} for c in cmds],
        },
    )
    assert ack_res.status_code == 200
    assert ack_res.json()['acknowledged'] == len(cmds)

    # 5. Admin API creates and deletes clean user
    created = client.post(
        '/api/admin/users',
        json={
            'username': 'user2',
            'email': 'user2@smarthome.vn',
            'password': 'password123',
            'name': 'User 2 Real HW',
            'cleanMode': True,
        },
    )
    assert created.status_code == 201
    created_id = created.json()['user']['id']
    listed = client.get('/api/admin/users').json()['users']
    assert any(u['id'] == created_id and u['dataMode'] == 'clean' for u in listed)
    assert client.delete(f'/api/admin/users/{created_id}').status_code == 200


def test_user1_stm32_esp8266_full_integration(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.delenv('MESSENGER_PAGE_ACCESS_TOKEN', raising=False)
    u1_token = client.post('/api/auth/login', json={'email': 'user1', 'password': '123456'}).json()['token']
    u1_headers = {'Authorization': f'Bearer {u1_token}'}
    hw_headers = {'x-device-token': 'sh_user1_hw_token'}

    # 1. Change default PIN 1234 -> 2580 -> enqueues SETPIN command
    pin_res = client.post(
        '/api/lock/change-pin',
        headers=u1_headers,
        json={'currentPin': '1234', 'newPin': '2580'},
    )
    assert pin_res.status_code == 200
    assert pin_res.json()['doorLock']['mustChangeDefaultPin'] is False

    cmds = client.get('/api/iot/commands', headers=hw_headers).json()['commands']
    assert len(cmds) == 1
    assert cmds[0]['uartLine'] == f"CMD:{cmds[0]['id']},SETPIN,1234,2580"
    client.post('/api/iot/commands/ack', headers=hw_headers, json={'commandIds': [cmds[0]['id']]})

    # 2. Unlock door with 2580 -> enqueues UNLOCK with PIN; if STM32 returns ERR, door reverts to locked
    unlock_res = client.post(
        '/api/lock/toggle',
        headers=u1_headers,
        json={'isLocked': False, 'pin': '2580'},
    )
    assert unlock_res.status_code == 200
    cmds = client.get('/api/iot/commands', headers=hw_headers).json()['commands']
    assert cmds[0]['uartLine'] == f"CMD:{cmds[0]['id']},UNLOCK,2580"

    client.post(
        '/api/iot/commands/ack',
        headers=hw_headers,
        json={'commandIds': [cmds[0]['id']], 'results': [{'id': cmds[0]['id'], 'status': 'ERR'}]},
    )
    lock_after_err = client.get('/api/lock', headers=u1_headers).json()
    assert lock_after_err['doorLock']['isLocked'] is True
    assert any(e['code'] == 'DOOR_ERR' for e in lock_after_err['eventLog'])

    # 3. Stale command (>10s) is automatically pruned before ESP receives it
    ws = client.app.state.store.get_workspace('user-1')
    ws['queuedCommands'].append({
        'id': 'cmd-stale-1',
        'type': 'DOOR',
        'uartLine': 'CMD:cmd-stale-1,UNLOCK,2580',
        'createdAtTs': 1.0,
    })
    cmds_after_prune = client.get('/api/iot/commands', headers=hw_headers).json()['commands']
    assert cmds_after_prune == []

    # 4. STM32 hardware events & state updates user1 seamlessly
    client.post('/api/iot/telemetry', headers=hw_headers, json={'uartLine': 'STATE:1,0,0,0'})
    client.post('/api/iot/telemetry', headers=hw_headers, json={'uartLine': 'EVT:1,OPEN,CARD'})
    client.post('/api/iot/telemetry', headers=hw_headers, json={'uartLine': 'EVT:2,FIRE'})
    snap = client.get('/api/devices', headers=u1_headers).json()
    assert snap['devices'][0]['isOn'] is True
    assert snap['devices'][1]['isOn'] is False
    assert snap['doorLock']['lastSource'] == 'CARD'
    assert snap['sensors']['fireAlertActive'] is True

    client.post('/api/iot/telemetry', headers=hw_headers, json={'uartLine': 'EVT:3,SAFE'})
    snap_safe = client.get('/api/devices', headers=u1_headers).json()
    assert snap_safe['sensors']['fireAlertActive'] is False
    assert snap_safe['sensors']['alarmState'] == 'SAFE'


def test_messenger_and_push_notifications_dispatch(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    reg = client.post(
        '/api/auth/register',
        json={
            'email': 'firealert_user@example.com',
            'password': 'password123',
            'phone': '',
        },
    )
    assert reg.status_code == 201
    token = reg.json()['token']
    uid = reg.json()['user']['id']
    headers = {'Authorization': f'Bearer {token}'}

    prof = client.patch(
        '/api/auth/profile',
        headers=headers,
        json={
            'messengerPsid': '40571478702466906',
            'messengerEnabled': True,
            'pushEnabled': True,
            'emailEnabled': False,
        },
    )
    assert prof.status_code == 200
    assert prof.json()['user']['messengerPsid'] == '40571478702466906'
    assert prof.json()['user']['messengerEnabled'] is True

    push_res = client.post(
        '/api/auth/push-token',
        headers=headers,
        json={'expoPushToken': 'ExponentPushToken[test-device-12345]'},
    )
    assert push_res.status_code == 200
    assert 'ExponentPushToken[test-device-12345]' in push_res.json()['user']['expoPushTokens']

    hw_token = client.app.state.store.get_workspace(uid)['hardware']['authToken']
    hw_headers = {'x-device-token': hw_token}

    # Mock mode when MESSENGER_PAGE_ACCESS_TOKEN is empty + mocked Expo Push response
    monkeypatch.delenv('MESSENGER_PAGE_ACCESS_TOKEN', raising=False)
    posted_urls: list[str] = []

    class FakeResp:
        def __init__(self, status_code: int, payload: dict):
            self.status_code = status_code
            self._payload = payload
            self.text = str(payload)

        def json(self) -> dict:
            return self._payload

    async def fake_post(self, url: str, **_kwargs):
        posted_urls.append(url)
        if 'graph.facebook.com' in url:
            return FakeResp(200, {'message_id': 'm_test_123'})
        return FakeResp(200, {'data': {'status': 'ok', 'id': 'push_ticket_1'}})

    import httpx

    monkeypatch.setattr(httpx.AsyncClient, 'post', fake_post)

    res1 = client.post('/api/iot/telemetry', headers=hw_headers, json={'uartLine': 'ENV:590,450,90,320'})
    assert res1.status_code == 200
    alert1 = res1.json()['triggeredAlert']
    assert alert1 is not None
    receipts1 = {r['channel']: r for r in alert1['notifications']}
    assert receipts1['messenger']['mode'] == 'mock'
    assert receipts1['messenger']['status'] == 'sent'
    assert receipts1['push']['status'] == 'sent'
    assert any('exp.host' in u for u in posted_urls)

    # Reset to SAFE, then test live Messenger Graph API call with token set
    client.post('/api/iot/telemetry', headers=hw_headers, json={'uartLine': 'EVT:2,SAFE'})
    posted_urls.clear()
    monkeypatch.setenv('MESSENGER_PAGE_ACCESS_TOKEN', 'test-page-token')

    res2 = client.post('/api/iot/telemetry', headers=hw_headers, json={'uartLine': 'ENV:610,400,95,350'})
    assert res2.status_code == 200
    alert2 = res2.json()['triggeredAlert']
    assert alert2 is not None
    receipts2 = {r['channel']: r for r in alert2['notifications']}
    assert receipts2['messenger']['mode'] == 'live'
    assert receipts2['messenger']['status'] == 'sent'
    assert 'm_test_123' in receipts2['messenger']['detail']
    assert any('graph.facebook.com/v21.0/me/messages' in u for u in posted_urls)
    assert any('exp.host' in u for u in posted_urls)


def test_mongodb_store_persistence_and_migration(monkeypatch: pytest.MonkeyPatch) -> None:
    import copy
    import pymongo
    from app.store import JsonStore

    fake_collections: dict[str, dict[str, dict]] = {}

    class FakeCollection:
        def __init__(self, key: str) -> None:
            self._docs = fake_collections.setdefault(key, {})

        def find_one(self, flt: dict):
            doc = self._docs.get(flt.get('_id'))
            return copy.deepcopy(doc) if isinstance(doc, dict) else None

        def replace_one(self, flt: dict, payload: dict, upsert: bool = False):
            if upsert or flt.get('_id') in self._docs:
                self._docs[flt['_id']] = copy.deepcopy(payload)

    class FakeClient:
        def __init__(self, *_args, **_kwargs) -> None:
            pass

        def __getitem__(self, db_name: str):
            class FakeDb:
                def __getitem__(_self, coll_name: str):
                    return FakeCollection(f'{db_name}.{coll_name}')

            return FakeDb()

    monkeypatch.setattr(pymongo, 'MongoClient', FakeClient)

    store1 = JsonStore(
        file_path=None,
        mongo_uri='mongodb+srv://user:pass@cluster.example.net/',
        mongo_db='smarthome_db',
        mongo_collection='smarthome_state',
    )
    assert store1.storage_backend == 'mongodb'
    assert store1.mongo_db_name == 'smarthome_db'
    assert store1.mongo_collection_name == 'smarthome_state'
    u1 = store1.find_user('user1')
    assert u1 is not None
    assert u1['messengerPsid'] == '40571478702466906'
    assert u1['messengerEnabled'] is True

    # Simulator-only non-remote save skips remote write; normal save persists to MongoDB
    u1['name'] = 'Nhà User 1'
    store1.save(sync_remote=False)
    store_reloaded_before = JsonStore(
        file_path=None,
        mongo_uri='mongodb+srv://user:pass@cluster.example.net/',
        mongo_db='smarthome_db',
        mongo_collection='smarthome_state',
    )
    assert store_reloaded_before.find_user('user1')['name'] == 'user1'

    store1.find_user('user1')['name'] = 'Nhà User 1'
    store1.save()
    store2 = JsonStore(
        file_path=None,
        mongo_uri='mongodb+srv://user:pass@cluster.example.net/',
        mongo_db='smarthome_db',
        mongo_collection='smarthome_state',
    )
    assert store2.find_user('user1')['name'] == 'Nhà User 1'


def test_hardware_pin_bidirectional_sync_unmute_and_timeout_revert(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    import threading
    import time

    monkeypatch.delenv('MESSENGER_PAGE_ACCESS_TOKEN', raising=False)
    login_res = client.post('/api/auth/login', json={'email': 'user1', 'password': '123456'}).json()
    u1_token = login_res.get('access_token') or login_res.get('token') or login_res.get('accessToken')
    assert u1_token
    u1_headers = {'Authorization': f'Bearer {u1_token}'}
    hw_headers = {'x-device-token': 'sh_user1_hw_token'}

    # Bring hardware online for user1 with safe baseline readings
    client.post('/api/iot/telemetry', headers=hw_headers, json={'uartLine': 'ENV:312,663,20,25,0'})

    # Hardware EEPROM already has 4321 while backend started with 1234
    stop_poll = threading.Event()
    pin_in_kit = {'val': '4321'}

    def esp_worker() -> None:
        while not stop_poll.is_set():
            cmds = client.get('/api/iot/commands', headers=hw_headers).json()['commands']
            if cmds:
                results = []
                for c in cmds:
                    assert len(c['id']) <= 40
                    uart = c.get('uartLine', '')
                    assert f"CMD:{c['id']}," in uart
                    if uart.startswith(f"CMD:{c['id']},SETPIN,"):
                        _, _, old_p, new_p = uart.split(',')
                        if old_p == pin_in_kit['val']:
                            pin_in_kit['val'] = new_p
                            status = 'OK'
                        else:
                            status = 'ERR'
                    elif uart.startswith(f"CMD:{c['id']},UNLOCK,"):
                        pin_try = uart.split(',')[2]
                        status = 'OK' if pin_try == pin_in_kit['val'] else 'ERR'
                    else:
                        status = 'OK'
                    results.append({'id': c['id'], 'status': status})
                client.post(
                    '/api/iot/commands/ack',
                    headers=hw_headers,
                    json={'commandIds': [c['id'] for c in cmds], 'results': results},
                )
            time.sleep(0.05)

    worker = threading.Thread(target=esp_worker, daemon=True)
    worker.start()
    try:
        # 1. Unlocking with backend default 1234 fails because STM32 rejects 1234
        wrong_res = client.post(
            '/api/lock/toggle',
            headers=u1_headers,
            json={'isLocked': False, 'pin': '1234'},
        )
        assert wrong_res.status_code == 403

        # 2. Unlocking with hardware PIN 4321 succeeds via STM32 ACK and syncs backend PIN
        ok_res = client.post(
            '/api/lock/toggle',
            headers=u1_headers,
            json={'isLocked': False, 'pin': '4321'},
        )
        assert ok_res.status_code == 200
        assert ok_res.json()['doorLock']['isLocked'] is False
        assert ok_res.json()['doorLock']['mustChangeDefaultPin'] is False

        # 3. Changing PIN with wrong currentPin fails and does NOT overwrite DB PIN
        bad_pin = client.post(
            '/api/lock/change-pin',
            headers=u1_headers,
            json={'currentPin': '9999', 'newPin': '5678'},
        )
        assert bad_pin.status_code == 403

        # 4. Changing PIN 4321 -> 5678 succeeds ONLY after STM32 ACKs OK
        pin_res = client.post(
            '/api/lock/change-pin',
            headers=u1_headers,
            json={'currentPin': '4321', 'newPin': '5678'},
        )
        assert pin_res.status_code == 200
        assert pin_in_kit['val'] == '5678'
        assert pin_res.json()['doorLock']['mustChangeDefaultPin'] is False
    finally:
        stop_poll.set()
        worker.join(timeout=2.0)

    # 5. Kit -> App change-pin (User-Agent: ESP8266HTTPClient) saves immediately without enqueuing SETPIN back down
    kit_sync = client.post(
        '/api/lock/change-pin',
        headers={**u1_headers, 'User-Agent': 'ESP8266HTTPClient'},
        json={'currentPin': '5678', 'newPin': '2468'},
    )
    assert kit_sync.status_code == 200
    assert kit_sync.json()['success'] is True
    cmds_after_kit = client.get('/api/iot/commands', headers=hw_headers).json()['commands']
    assert not any('SETPIN' in c.get('uartLine', '') for c in cmds_after_kit)

    # 6. Fire -> MUTE -> UNMUTE -> SAFE (only mutes buzzer, no 30m suppression)
    fire_push = client.post('/api/iot/telemetry', headers=hw_headers, json={'uartLine': 'ENV:312,663,105,290,0'})
    assert fire_push.json()['sensors']['fireAlertActive'] is True

    muted = client.post('/api/alerts/mute', headers=u1_headers)
    assert muted.status_code == 200
    assert muted.json()['sensors']['buzzerMuted'] is True

    unmuted = client.post('/api/alerts/unmute', headers=u1_headers)
    assert unmuted.status_code == 200
    assert unmuted.json()['sensors']['buzzerMuted'] is False
    cmds = client.get('/api/iot/commands', headers=hw_headers).json()['commands']
    assert any(',UNMUTE' in c.get('uartLine', '') for c in cmds)
    client.post('/api/iot/commands/ack', headers=hw_headers, json={'commandIds': [c['id'] for c in cmds]})

    resolved = client.post('/api/alerts/fire/resolve', headers=u1_headers)
    assert resolved.status_code == 200
    assert resolved.json()['sensors']['fireAlertActive'] is False
    safe_cmds = client.get('/api/iot/commands', headers=hw_headers).json()['commands']
    assert any(',SAFE' in c.get('uartLine', '') for c in safe_cmds)
    client.post('/api/iot/commands/ack', headers=hw_headers, json={'commandIds': [c['id'] for c in safe_cmds]})

    # Since 30m suppression is removed, subsequent telemetry above threshold triggers normally again
    retrigger = client.post('/api/iot/telemetry', headers=hw_headers, json={'uartLine': 'ENV:610,500,250,350,0'})
    assert retrigger.json()['sensors']['fireAlertActive'] is True

    # 7. Stale DEVICE command returning TIMEOUT on ESP reconnect reverts device state
    snap = client.get('/api/devices', headers=u1_headers).json()
    l1 = snap['devices'][0]
    was_on = l1['isOn']
    client.patch(f"/api/devices/{l1['id']}", headers=u1_headers, json={'isOn': not was_on})
    dev_cmds = client.get('/api/iot/commands', headers=hw_headers).json()['commands']
    assert len(dev_cmds) >= 1
    client.post(
        '/api/iot/commands/ack',
        headers=hw_headers,
        json={
            'commandIds': [dev_cmds[-1]['id']],
            'results': [{'id': dev_cmds[-1]['id'], 'status': 'TIMEOUT'}],
        },
    )
    snap_after = client.get('/api/devices', headers=u1_headers).json()
    assert snap_after['devices'][0]['isOn'] is was_on
