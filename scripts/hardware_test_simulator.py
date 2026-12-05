#!/usr/bin/env python3
"""Interactive & automated ESP8266/STM32 hardware simulator for testing SmartHome APK + Render backend."""

from __future__ import annotations

import argparse
import json
import sys
import time
import urllib.error
import urllib.request
from typing import Any

DEFAULT_API_BASE = 'https://smarthome-backend-i7q3.onrender.com'
DEFAULT_DEVICE_TOKEN = 'sh_user1_hw_token'


class HardwareSimulator:
    """Mimics STM32F407 + ESP8266 UART/HTTP bridge against the SmartHome Backend."""

    def __init__(self, base_url: str, device_token: str) -> None:
        self.base_url = base_url.rstrip('/')
        self.device_token = device_token
        self.light1 = False
        self.light2 = False
        self.door_open = False
        self.alarm_code = 0  # 0=SAFE, 1=WARN, 2=GAS, 3=FIRE, 4=FAULT
        self.evt_seq = 1
        self.door_pin = '1234'

    def _call(self, path: str, method: str = 'GET', body: dict[str, Any] | None = None) -> dict[str, Any]:
        headers = {
            'Accept': 'application/json',
            'x-device-token': self.device_token,
        }
        data = None
        if body is not None:
            headers['Content-Type'] = 'application/json'
            data = json.dumps(body).encode('utf-8')
        req = urllib.request.Request(self.base_url + path, data=data, headers=headers, method=method)
        try:
            with urllib.request.urlopen(req, timeout=20) as resp:
                return json.loads(resp.read().decode('utf-8'))
        except urllib.error.HTTPError as exc:
            detail = exc.read().decode('utf-8', errors='replace')
            raise RuntimeError(f'HTTP {exc.code} on {path}: {detail}') from exc

    def send_telemetry(self, payload: dict[str, Any], label: str = '') -> dict[str, Any]:
        res = self._call('/api/iot/telemetry', method='POST', body=payload)
        sensors = res.get('sensors', {})
        alert = res.get('triggeredAlert')
        tag = f'[{label}] ' if label else ''
        print(
            f"{tag}Telemetry OK -> alarm={sensors.get('alarmState')} "
            f"T={sensors.get('temperature')}°C H={sensors.get('humidity')}% "
            f"Smoke={sensors.get('smokeLevel')} Gas={sensors.get('gasLevel')} "
            f"Warmup={sensors.get('warmupRemainingSec')}s"
        )
        if alert:
            print(f"  -> Triggered Alert: {alert.get('message')}")
            for receipt in alert.get('notifications', []):
                print(
                    f"     * {receipt.get('channel')} ({receipt.get('mode')}): "
                    f"{receipt.get('status')} - {receipt.get('detail')}"
                )
        return res

    def send_uart_evt(self, code: str, source: str = '', label: str = '') -> dict[str, Any]:
        seq = self.evt_seq
        self.evt_seq += 1
        uart_line = f'EVT:{seq},{code},{source}' if source else f'EVT:{seq},{code}'
        return self.send_telemetry({'uartLine': uart_line}, label=label or uart_line)

    def send_state(self, label: str = 'STATE') -> dict[str, Any]:
        line = f'STATE:{int(self.light1)},{int(self.light2)},{int(self.door_open)},{self.alarm_code}'
        return self.send_telemetry({'uartLine': line}, label=label)

    def poll_and_handle_commands(self) -> int:
        res = self._call('/api/iot/commands', method='GET')
        commands = res.get('commands', [])
        if not commands:
            return 0

        ack_ids: list[str] = []
        results: list[dict[str, str]] = []
        state_dirty = False

        for cmd in commands:
            cid = str(cmd.get('id', ''))
            uart = str(cmd.get('uartLine', ''))
            ctype = str(cmd.get('type', ''))
            status = 'OK'
            print(f'<- Nhan lenh tu App/Server: id={cid} type={ctype} uart="{uart}"')

            if uart.startswith('CMD:'):
                parts = uart.split(',')
                action = parts[1] if len(parts) > 1 else ''
                if action == 'LIGHT' and len(parts) >= 4:
                    ch = parts[2]
                    val = parts[3] == '1'
                    if ch == '1':
                        self.light1 = val
                    elif ch == '2':
                        self.light2 = val
                    state_dirty = True
                elif action == 'MUTE':
                    print('   (STM32 da tat coi buzzer tai cho)')
                elif action == 'UNLOCK' and len(parts) >= 3:
                    pin = parts[2]
                    if self.door_pin == '1234':
                        status = 'ERR'
                        print('   (STM32 tu choi UNLOCK vi chua doi ma PIN mac dinh 1234)')
                    elif pin != self.door_pin:
                        status = 'ERR'
                        print(f'   (STM32 tu choi UNLOCK: sai PIN, ky vong {self.door_pin})')
                    else:
                        self.door_open = True
                        state_dirty = True
                        print('   (STM32 nha chot cua 3 giay -> OPEN)')
                elif action == 'SETPIN' and len(parts) >= 4:
                    old_p, new_p = parts[2], parts[3]
                    if old_p == self.door_pin and 4 <= len(new_p) <= 6 and new_p != '1234':
                        self.door_pin = new_p
                        print(f'   (STM32 da luu ma PIN moi: {new_p})')
                    else:
                        status = 'ERR'
                        print('   (STM32 tu choi SETPIN)')

            ack_ids.append(cid)
            results.append({'id': cid, 'status': status})

        self._call('/api/iot/commands/ack', method='POST', body={'commandIds': ack_ids, 'results': results})
        print(f'-> Da ACK {len(ack_ids)} lenh len server: {results}')
        if state_dirty:
            self.send_state('SYNC_AFTER_CMD')
            self.door_open = False
        return len(ack_ids)

    # --- Predefined Test Scenarios ---
    def scenario_normal(self) -> None:
        self.alarm_code = 0
        self.send_telemetry({'uartLine': 'ENV:285,620,22,18,0'}, label='1-NORMAL-ENV')
        self.send_state('1-NORMAL-STATE')

    def scenario_warmup(self) -> None:
        self.alarm_code = 0
        self.send_telemetry({'uartLine': 'ENV:275,640,,,120'}, label='2-MQ-WARMUP-120S')

    def scenario_warn(self) -> None:
        self.alarm_code = 1
        self.send_telemetry({'uartLine': 'ENV:465,480,130,135,0'}, label='3-EARLY-WARN')

    def scenario_fire(self) -> None:
        self.alarm_code = 3
        self.send_telemetry({'uartLine': 'ENV:605,390,95,350,0'}, label='4-FIRE-ALARM')

    def scenario_gas(self) -> None:
        self.alarm_code = 2
        self.send_telemetry({'uartLine': 'ENV:310,560,280,35,0'}, label='5-GAS-LEAK')

    def scenario_fire_escape(self) -> None:
        self.alarm_code = 3
        self.send_telemetry({'uartLine': 'ENV:505,410,110,310,0'}, label='6-FIRE-ESCAPE-DOOR')

    def scenario_sensor_fault(self) -> None:
        self.alarm_code = 4
        self.send_telemetry(
            {'sensorFault': True, 'sensorFaultDetail': 'SHTC3 khong doc duoc (mo phong mat ket noi I2C)'},
            label='7-SENSOR-FAULT',
        )

    def scenario_door_events(self) -> None:
        self.send_uart_evt('OPEN', 'CARD', '8A-RFID-OPEN')
        time.sleep(1.0)
        self.send_uart_evt('CARD', '', '8B-UNKNOWN-RFID')

    def scenario_safe(self) -> None:
        self.alarm_code = 0
        self.send_uart_evt('SAFE', '', '9-EVT-SAFE')
        self.send_telemetry({'uartLine': 'ENV:278,610,18,14,0', 'sensorFault': False}, label='9-NORMAL')

    def scenario_bridge_loop(self, duration_sec: int = 120) -> None:
        print(
            f'\n>>> Dang chay cau noi 2 chieu ESP8266 trong {duration_sec}s '
            '(bam Ctrl+C de dung)...'
        )
        print('    Hay thu bam Den 1, Den 2, Mo cua, Doi PIN, Tat coi tren App ngay bay gio!')
        start = time.time()
        last_env = 0.0
        step = 0
        try:
            while time.time() - start < duration_sec:
                self.poll_and_handle_commands()
                now = time.time()
                if now - last_env >= 3.0:
                    last_env = now
                    step += 1
                    t10 = 280 + (step % 5) * 2
                    h10 = 610 + (step % 4) * 5
                    gas = 20 + (step % 4) * 3
                    smoke = 16 + (step % 3) * 2
                    self.send_telemetry(
                        {'uartLine': f'ENV:{t10},{h10},{gas},{smoke},0'},
                        label='BRIDGE-ENV',
                    )
                time.sleep(1.2)
        except KeyboardInterrupt:
            print('\nDa dung vong lap cau noi.')


def run_interactive(sim: HardwareSimulator) -> None:
    menu = """
================ SMARTHOME HARDWARE TEST SIMULATOR ================
Target: {base} (token={tok})
  [1] Telemetry binh thuong (28.5°C, 62%, Khoi 18, Gas 22, SAFE)
  [2] MQ dang khoi dong (Warmup 120s)
  [3] Canh bao som WARN (Nhiet 46.5°C, Khoi 135, Gas 130)
  [4] BAO CHAY khan cap (60.5°C, Khoi 350 -> test Notify/Nen/Messenger)
  [5] RO RI KHI GAS (Gas 280 -> test Notify/Messenger)
  [6] Tu dong mo cua thoat hiem (Nhiet >= 45°C + Khoi >= 200)
  [7] Loi cam bien SHTC3 (FAULT)
  [8] Su kien cua (The RFID hop le OPEN + The la CARD)
  [9] Tro ve AN TOAN (SAFE)
  [10] Bat cau noi 2 chieu App <-> Server (poll lenh 120s)
  [11] Kiem tra / Ack lenh dang cho 1 lan
  [0] Thoat
===================================================================
""".format(base=sim.base_url, tok=sim.device_token)

    actions = {
        '1': sim.scenario_normal,
        '2': sim.scenario_warmup,
        '3': sim.scenario_warn,
        '4': sim.scenario_fire,
        '5': sim.scenario_gas,
        '6': sim.scenario_fire_escape,
        '7': sim.scenario_sensor_fault,
        '8': sim.scenario_door_events,
        '9': sim.scenario_safe,
        '10': lambda: sim.scenario_bridge_loop(120),
        '11': sim.poll_and_handle_commands,
    }

    while True:
        print(menu)
        choice = input('Chon kich ban (0-11): ').strip()
        if choice == '0':
            break
        fn = actions.get(choice)
        if not fn:
            print('Lua chon khong hop le.')
            continue
        try:
            fn()
        except Exception as exc:
            print(f'Loi khi gui kich ban: {exc}')


def main() -> int:
    parser = argparse.ArgumentParser(description='Mo phong phan cung ESP8266/STM32 test SmartHome App')
    parser.add_argument('--base-url', default=DEFAULT_API_BASE)
    parser.add_argument('--token', default=DEFAULT_DEVICE_TOKEN)
    parser.add_argument(
        '--scenario',
        choices=['normal', 'warmup', 'warn', 'fire', 'gas', 'escape', 'fault', 'door', 'safe', 'bridge', 'auto'],
        help='Chay thang 1 kich ban thay vi mo menu tuong tac',
    )
    parser.add_argument('--duration', type=int, default=120, help='Thoi gian chay --scenario bridge (giay)')
    args = parser.parse_args()

    sim = HardwareSimulator(args.base_url, args.token)
    if not args.scenario:
        run_interactive(sim)
        return 0

    if args.scenario == 'normal':
        sim.scenario_normal()
    elif args.scenario == 'warmup':
        sim.scenario_warmup()
    elif args.scenario == 'warn':
        sim.scenario_warn()
    elif args.scenario == 'fire':
        sim.scenario_fire()
    elif args.scenario == 'gas':
        sim.scenario_gas()
    elif args.scenario == 'escape':
        sim.scenario_fire_escape()
    elif args.scenario == 'fault':
        sim.scenario_sensor_fault()
    elif args.scenario == 'door':
        sim.scenario_door_events()
    elif args.scenario == 'safe':
        sim.scenario_safe()
    elif args.scenario == 'bridge':
        sim.scenario_bridge_loop(args.duration)
    elif args.scenario == 'auto':
        sim.scenario_normal()
        time.sleep(2)
        sim.scenario_warn()
        time.sleep(2)
        sim.scenario_fire()
        time.sleep(3)
        sim.scenario_safe()
    return 0


if __name__ == '__main__':
    sys.exit(main())
