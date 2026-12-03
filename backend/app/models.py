from __future__ import annotations

from typing import Literal, Optional
from pydantic import BaseModel, Field

RoomKey = Literal['living_room', 'bedroom', 'kitchen', 'bathroom', 'entrance']
DeviceType = Literal['light', 'ac', 'fan', 'plug', 'speaker']


class RegisterRequest(BaseModel):
    name: str = ''
    email: str = Field(..., min_length=3)
    password: str = Field(..., min_length=6)
    phone: str = ''
    alertEmail: Optional[str] = None


class LoginRequest(BaseModel):
    email: str
    password: str


class ProfileUpdateRequest(BaseModel):
    name: Optional[str] = None
    phone: Optional[str] = None
    alertEmail: Optional[str] = None
    smsEnabled: Optional[bool] = None
    emailEnabled: Optional[bool] = None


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
    temperature: Optional[float] = None
    humidity: Optional[float] = None
    gasLevel: Optional[int] = None
    smokeLevel: Optional[int] = None
    flameDetected: Optional[bool] = None
    sensorFault: Optional[bool] = None
    sensorFaultDetail: Optional[str] = None
    warmupRemainingSec: Optional[int] = None
    deviceIp: Optional[str] = None
    uartLine: Optional[str] = None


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
    enabled: Optional[bool] = None
