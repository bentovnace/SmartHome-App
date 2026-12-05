export type RoomKey = 'all' | 'living_room' | 'bedroom' | 'kitchen' | 'bathroom' | 'entrance';

export type DeviceType = 'light' | 'ac' | 'fan' | 'plug' | 'speaker';

export type ConnectionMode = 'backend' | 'esp8266_direct' | 'mock';

export interface DeviceAutoRule {
  enabled: boolean;
  triggerTempHigh?: number | null;
  turnOffOnFire: boolean;
}

export type DoorState = 'IDLE' | 'OPEN' | 'REST' | 'LOCKED';
export type DoorUnlockSource = 'CARD' | 'CODE' | 'KEY' | 'APP' | 'FIRE';
export type AlarmState = 'SAFE' | 'WARN' | 'ALARM_GAS' | 'ALARM_FIRE' | 'FAULT';

export interface RfidCard {
  uid: string;
  label: string;
  addedAt: string;
}

export interface SystemEventRecord {
  id: string;
  code: string;
  source: string;
  message: string;
  timestamp: string;
}

export interface SmartDevice {
  id: string;
  name: string;
  room: Exclude<RoomKey, 'all'>;
  type: DeviceType;
  gpioPin?: string;
  relayChannel?: number;
  isOn: boolean;
  level?: number;
  powerWatts: number;
  todayKwh: number;
  autoRule?: DeviceAutoRule;
  updatedAt: string;
}

export interface DoorLockState {
  id: string;
  name: string;
  room: 'entrance';
  gpioPin?: string;
  isLocked: boolean;
  doorState: DoorState;
  pulseSeconds: number;
  restSeconds: number;
  failedAttempts: number;
  appLockedUntil?: number | null;
  restUntil?: number | null;
  pulseUntil?: number | null;
  mustChangeDefaultPin?: boolean;
  pinLength: number;
  lastChangedAt: string;
  lastActionBy: string;
  lastSource?: DoorUnlockSource | string;
  rfidCards?: RfidCard[];
}

export interface TelemetryPoint {
  timestamp: string;
  temperature: number;
  humidity: number;
  smokeLevel: number;
  gasLevel?: number;
  powerKwh: number;
}

export interface SensorSnapshot {
  temperature: number;
  humidity: number;
  gasLevel: number;
  smokeLevel: number;
  flameDetected: boolean;
  alarmState: AlarmState;
  fireAlertActive: boolean;
  buzzerMuted?: boolean;
  sensorFault?: boolean;
  sensorFaultDetail?: string;
  warmupRemainingSec?: number;
  fireEscapeTriggered?: boolean;
  alertSuppressedUntil?: number | null;
  lastHardwareSeenAt?: string;
  source: 'simulator' | 'hardware' | 'esp8266_direct' | 'mock';
  updatedAt: string;
}

export interface NotificationReceipt {
  channel: 'email' | 'sms' | 'messenger' | 'push';
  recipient: string;
  mode: 'live' | 'mock';
  status: 'sent' | 'failed';
  detail: string;
  sentAt: string;
}

export interface FireAlertRecord {
  id: string;
  type: 'fire' | 'smoke' | 'manual_test' | 'safe' | 'pin_lock';
  severity: 'critical' | 'warning';
  message: string;
  temperature: number;
  humidity: number;
  smokeLevel: number;
  gasLevel?: number;
  resolved: boolean;
  createdAt: string;
  resolvedAt?: string;
  notifications: NotificationReceipt[];
}

export interface UserAccount {
  id: string;
  name: string;
  email: string;
  phone: string;
  alertEmail: string;
  smsEnabled: boolean;
  emailEnabled: boolean;
  messengerPsid?: string;
  messengerEnabled?: boolean;
  pushEnabled?: boolean;
  expoPushTokens?: string[];
  createdAt: string;
}

export type DashboardWidgetType =
  | 'switch'
  | 'slider'
  | 'thermometer'
  | 'humidity_dial'
  | 'gas_gauge'
  | 'smoke_gauge'
  | 'door_lock'
  | 'fire_trigger';

export interface DashboardWidget {
  id: string;
  title: string;
  widgetType: DashboardWidgetType;
  pin: string;
  deviceId?: string | null;
  min?: number;
  max?: number;
  unit?: string;
  accentColor?: string;
  size: 'half' | 'full';
}

export interface HardwareProfile {
  deviceName: string;
  boardType: string;
  mcuType?: string;
  uartBaud?: number;
  offlineTimeoutSec?: number;
  authToken: string;
  heartbeatSec: number;
}

export type RuleSensor = 'smokeLevel' | 'gasLevel' | 'temperature' | 'humidity';
export type RuleOperator = '>=' | '<=';
export type RuleAction = 'fire_alert' | 'turn_on_device' | 'turn_off_device';

export interface AutomationRule {
  id: string;
  name: string;
  sensor: RuleSensor;
  operator: RuleOperator;
  threshold: number;
  action: RuleAction;
  targetDeviceId?: string | null;
  sendSms: boolean;
  sendEmail: boolean;
  sendMessenger?: boolean;
  enabled: boolean;
}

export interface SmartHomeSnapshot {
  devices: SmartDevice[];
  doorLock: DoorLockState;
  sensors: SensorSnapshot;
  telemetryHistory: TelemetryPoint[];
  alerts: FireAlertRecord[];
  eventLog?: SystemEventRecord[];
  hardware?: HardwareProfile;
  widgets?: DashboardWidget[];
  automationRules?: AutomationRule[];
}
