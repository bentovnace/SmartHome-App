from __future__ import annotations

from pathlib import Path
from fastapi.testclient import TestClient
import pytest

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
        json={'currentPin': '123456', 'newPin': '2468'},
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

    # 2. user1 login by short username works & has ZERO mockup data
    u1_login = client.post('/api/auth/login', json={'email': 'user1', 'password': '123456'})
    assert u1_login.status_code == 200
    u1_token = u1_login.json()['token']
    u1_headers = {'Authorization': f'Bearer {u1_token}'}

    u1_snap = client.get('/api/devices', headers=u1_headers).json()
    assert u1_snap['devices'] == []
    assert u1_snap['telemetryHistory'] == []
    assert u1_snap['alerts'] == []
    assert u1_snap['eventLog'] == []
    assert u1_snap['widgets'] == []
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

    # 4. Create device on user1 -> hardware polls /api/iot/commands & acknowledges
    dev_res = client.post(
        '/api/devices',
        headers=u1_headers,
        json={'name': 'Quạt phòng khách', 'room': 'living_room', 'type': 'fan', 'gpioPin': 'PD2'},
    )
    assert dev_res.status_code == 201
    dev_id = dev_res.json()['device']['id']

    toggle = client.patch(f'/api/devices/{dev_id}', headers=u1_headers, json={'isOn': True})
    assert toggle.status_code == 200

    cmds_res = client.get('/api/iot/commands', headers={'x-device-token': 'sh_user1_hw_token'})
    assert cmds_res.status_code == 200
    cmds = cmds_res.json()['commands']
    assert len(cmds) >= 1
    assert cmds[-1]['isOn'] is True

    ack_res = client.post(
        '/api/iot/commands/ack',
        headers={'x-device-token': 'sh_user1_hw_token'},
        json={'commandIds': [c['id'] for c in cmds]},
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
