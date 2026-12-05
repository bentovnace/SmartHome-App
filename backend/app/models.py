from __future__ import annotations

from typing import Literal, Optional
from pydantic import BaseModel, ConfigDict, Field

RoomKey = Literal['living_room', 'bedroom', 'kitchen', 'bathroom', 'entrance']
DeviceType = Literal['light', 'ac', 'fan', 'plug', 'speaker']


class RegisterRequest(BaseModel):
    name: str = ''
    email: str = Field(..., min_length=3, description='Email hoặc tên đăng nhập (tối thiểu 3 ký tự)')
    password: str = Field(..., min_length=6)
    phone: str = ''
    alertEmail: Optional[str] = None
    messengerPsid: str = ''
    expoPushToken: str = ''


class LoginRequest(BaseModel):
    email: str = Field(..., description='Email hoặc username (ví dụ: user1 hoặc demo@smarthome.vn)')
    password: str


class AdminUserCreateRequest(BaseModel):
    username: str = Field(default='', description='Tên đăng nhập ngắn gọn (ví dụ: user1, nha_bep)')
    email: str = Field(..., min_length=3, description='Email hoặc tên đăng nhập')
    password: str = Field(..., min_length=6)
    name: str = ''
    phone: str = ''
    alertEmail: Optional[str] = None
    cleanMode: bool = Field(
        default=True,
        description='True = Không tạo dữ liệu mockup, chỉ nhận dữ liệu phần cứng thật',
    )
    doorPin: str = Field(default='123456', pattern=r'^\d{4,6}$')
    smsEnabled: bool = False
    emailEnabled: bool = True
    messengerPsid: str = ''
    messengerEnabled: bool = False
    pushEnabled: bool = True


class AdminUserPatchRequest(BaseModel):
    name: Optional[str] = None
    phone: Optional[str] = None
    alertEmail: Optional[str] = None
    messengerPsid: Optional[str] = None
    messengerEnabled: Optional[bool] = None
    pushEnabled: Optional[bool] = None
    password: Optional[str] = Field(default=None, min_length=6)
    cleanMode: Optional[bool] = None
    simulatorEnabled: Optional[bool] = None
    regenerateDeviceToken: Optional[bool] = None


class ProfileUpdateRequest(BaseModel):
    name: Optional[str] = None
    phone: Optional[str] = None
    alertEmail: Optional[str] = None
    smsEnabled: Optional[bool] = None
    emailEnabled: Optional[bool] = None
    messengerPsid: Optional[str] = None
    messengerEnabled: Optional[bool] = None
    pushEnabled: Optional[bool] = None
    expoPushToken: Optional[str] = None


class PushTokenRequest(BaseModel):
    expoPushToken: str = Field(..., min_length=10)


class DeviceAutoRule(BaseModel):
    enabled: bool = False
    triggerTempHigh: Optional[float] = None
    turnOffOnFire: bool = False


class CreateDeviceRequest(BaseModel):
    name: str = Field(..., min_length=1)
    room: RoomKey = 'living_room'
    type: DeviceType = 'plug'
    gpioPin: Optional[str] = None
    powerWatts: Optional[int] = Field(default=None, ge=1, le=10000)
    autoRule: Optional[DeviceAutoRule] = None


class DevicePatchRequest(BaseModel):
    isOn: Optional[bool] = None
    level: Optional[int] = None
    name: Optional[str] = None
    room: Optional[RoomKey] = None
    type: Optional[DeviceType] = None
    gpioPin: Optional[str] = None
    powerWatts: Optional[int] = Field(default=None, ge=1, le=10000)
    autoRule: Optional[DeviceAutoRule] = None


class LockToggleRequest(BaseModel):
    isLocked: Optional[bool] = None
    pin: Optional[str] = None
    source: Optional[str] = 'APP'
    commandTimestamp: Optional[float] = None


class LockConfigRequest(BaseModel):
    pulseSeconds: int = Field(..., ge=1, le=5)


class RfidCardCreateRequest(BaseModel):
    uid: str = Field(..., min_length=4, max_length=20)
    label: str = Field(default='Thẻ RFID', min_length=1, max_length=40)


class ChangePinRequest(BaseModel):
    currentPin: str
    newPin: str


class FireSimulateRequest(BaseModel):
    reason: Optional[str] = None
    mode: Optional[Literal['fire', 'gas', 'warn', 'fault']] = 'fire'


class TelemetryIngestRequest(BaseModel):
    model_config = ConfigDict(
        json_schema_extra={
            'examples': [
                {
                    'targetUser': 'user1',
                    'temperature': 29.4,
                    'humidity': 61.2,
                    'gasLevel': 18,
                    'smokeLevel': 15,
                    'flameDetected': False,
                    'sensorFault': False,
                    'warmupRemainingSec': 0,
                    'deviceIp': '192.168.1.100',
                },
                {
                    'targetUser': 'user1',
                    'uartLine': 'ENV:294,612,18,15',
                },
            ]
        }
    )

    temperature: Optional[float] = Field(default=None, description='Nhiệt độ (°C)')
    humidity: Optional[float] = Field(default=None, description='Độ ẩm (%)')
    gasLevel: Optional[int] = Field(default=None, description='Nồng độ khí Gas (ppm)')
    smokeLevel: Optional[int] = Field(default=None, description='Nồng độ khói (ppm)')
    flameDetected: Optional[bool] = Field(default=None, description='Phát hiện tia lửa (true/false)')
    sensorFault: Optional[bool] = Field(default=None, description='Báo lỗi cảm biến')
    sensorFaultDetail: Optional[str] = Field(default=None, description='Chi tiết lỗi cảm biến')
    warmupRemainingSec: Optional[int] = Field(default=None, description='Thời gian làm nóng cảm biến (0-180s)')
    deviceIp: Optional[str] = Field(default=None, description='IP LAN nội bộ của ESP8266')
    uartLine: Optional[str] = Field(
        default=None,
        description='Chuỗi UART thô từ STM32 (ví dụ: ENV:294,612,18,15 hoặc STATE:1,0,0,0 hoặc EVT:1,OPEN,APP)',
    )
    light1: Optional[bool] = Field(default=None, description='Đồng bộ trạng thái công tắc 1 (Relay IN1)')
    light2: Optional[bool] = Field(default=None, description='Đồng bộ trạng thái công tắc 2 (Relay IN2)')
    doorLocked: Optional[bool] = Field(default=None, description='Đồng bộ trạng thái khóa cửa (true = đang khóa)')
    targetUser: Optional[str] = Field(
        default=None,
        description='Username hoặc email tài khoản nhận dữ liệu (ví dụ: user1). Không cần nếu đã gửi header x-device-token.',
    )
    deviceToken: Optional[str] = Field(
        default=None,
        description='Token phần cứng của tài khoản (tương đương header x-device-token)',
    )


class CommandAckResult(BaseModel):
    id: str
    status: Literal['OK', 'ERR', 'BUSY', 'TIMEOUT'] = 'OK'


class CommandAckRequest(BaseModel):
    commandIds: list[str] = Field(default_factory=list, description='Danh sách ID lệnh phần cứng đã thực thi')
    results: Optional[list[CommandAckResult]] = Field(
        default=None,
        description='Kết quả chi tiết từng lệnh từ STM32 (OK, ERR, BUSY, TIMEOUT)',
    )
    targetUser: Optional[str] = Field(default=None, description='Username hoặc email nếu không dùng x-device-token')


class UartCommandRequest(BaseModel):
    line: str = Field(..., min_length=3)
    issuedAt: Optional[float] = None


class SimulatorToggleRequest(BaseModel):
    enabled: Optional[bool] = None


WidgetType = Literal[
    'switch',
    'slider',
    'thermometer',
    'humidity_dial',
    'gas_gauge',
    'smoke_gauge',
    'door_lock',
    'fire_trigger',
]


class DashboardWidgetCreate(BaseModel):
    title: str = Field(..., min_length=1)
    widgetType: WidgetType
    pin: str = 'V0'
    deviceId: Optional[str] = None
    min: Optional[int] = 0
    max: Optional[int] = 100
    unit: Optional[str] = ''
    accentColor: Optional[str] = '#0BB5AD'
    size: Literal['half', 'full'] = 'half'


class DashboardWidgetPatch(BaseModel):
    title: Optional[str] = None
    widgetType: Optional[WidgetType] = None
    pin: Optional[str] = None
    deviceId: Optional[str] = None
    min: Optional[int] = None
    max: Optional[int] = None
    unit: Optional[str] = None
    accentColor: Optional[str] = None
    size: Optional[Literal['half', 'full']] = None


class HardwareUpdateRequest(BaseModel):
    deviceName: Optional[str] = None
    boardType: Optional[str] = None
    mcuType: Optional[str] = None
    authToken: Optional[str] = None
    regenerateToken: Optional[bool] = None
    heartbeatSec: Optional[int] = Field(default=None, ge=1, le=300)
    offlineTimeoutSec: Optional[int] = Field(default=None, ge=10, le=300)


RuleSensor = Literal['smokeLevel', 'gasLevel', 'temperature', 'humidity']
RuleOperator = Literal['>=', '<=']
RuleAction = Literal['fire_alert', 'turn_on_device', 'turn_off_device']


class AutomationRuleCreate(BaseModel):
    name: str = Field(..., min_length=1)
    sensor: RuleSensor
    operator: RuleOperator = '>='
    threshold: float
    action: RuleAction
    targetDeviceId: Optional[str] = None
    sendSms: bool = True
    sendEmail: bool = True
    sendMessenger: bool = True
    enabled: bool = True


class AutomationRulePatch(BaseModel):
    name: Optional[str] = None
    sensor: Optional[RuleSensor] = None
    operator: Optional[RuleOperator] = None
    threshold: Optional[float] = None
    action: Optional[RuleAction] = None
    targetDeviceId: Optional[str] = None
    sendSms: Optional[bool] = None
    sendEmail: Optional[bool] = None
    sendMessenger: Optional[bool] = None
    enabled: Optional[bool] = None
