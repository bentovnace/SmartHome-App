import type {
  AutomationRule,
  DashboardWidget,
  DeviceAutoRule,
  DeviceType,
  DoorLockState,
  FireAlertRecord,
  HardwareProfile,
  RoomKey,
  SmartDevice,
  SmartHomeSnapshot,
  SystemEventRecord,
  UserAccount,
} from '@/src/types/smarthome';

export const RENDER_BACKEND_URL = 'https://smarthome-backend-i7q3.onrender.com';

export function getDefaultBackendUrl(): string {
  const envUrl = process.env.EXPO_PUBLIC_BACKEND_URL?.trim().replace(/\/+$/, '');
  if (envUrl) {
    return envUrl;
  }
  return RENDER_BACKEND_URL;
}

export const DEFAULT_ESP8266_URL = 'http://192.168.1.100';

async function requestJson<T>(
  url: string,
  options: { method?: string; token?: string | null; body?: unknown; timeoutMs?: number } = {},
): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), options.timeoutMs ?? 25000);

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }

  try {
    const res = await fetch(url, {
      method: options.method || 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: controller.signal,
    });

    const data = (await res.json().catch(() => ({}))) as { detail?: string; error?: string } & T;
    if (!res.ok) {
      throw new Error(data.detail || data.error || `HTTP ${res.status}`);
    }
    return data as T;
  } finally {
    clearTimeout(timeout);
  }
}

export const BackendApi = {
  health(baseUrl: string) {
    return requestJson<{ status: string; service: string }>(`${baseUrl}/health`, {
      timeoutMs: 3500,
    });
  },

  login(baseUrl: string, email: string, password: string) {
    return requestJson<{ token: string; user: UserAccount }>(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      body: { email, password },
    });
  },

  register(
    baseUrl: string,
    payload: { name?: string; email: string; password: string; phone: string },
  ) {
    return requestJson<{ token: string; user: UserAccount }>(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      body: payload,
    });
  },

  getMe(baseUrl: string, token: string) {
    return requestJson<{ user: UserAccount }>(`${baseUrl}/api/auth/me`, { token });
  },

  updateProfile(
    baseUrl: string,
    token: string,
    payload: Partial<
      Pick<
        UserAccount,
        | 'name'
        | 'phone'
        | 'alertEmail'
        | 'smsEnabled'
        | 'emailEnabled'
        | 'messengerPsid'
        | 'messengerEnabled'
        | 'pushEnabled'
      > & { expoPushToken?: string }
    >,
  ) {
    return requestJson<{ user: UserAccount }>(`${baseUrl}/api/auth/profile`, {
      method: 'PATCH',
      token,
      body: payload,
    });
  },

  registerPushToken(baseUrl: string, token: string, expoPushToken: string) {
    return requestJson<{ user: UserAccount }>(`${baseUrl}/api/auth/push-token`, {
      method: 'POST',
      token,
      body: { expoPushToken },
    });
  },

  getSnapshot(baseUrl: string, token: string) {
    return requestJson<SmartHomeSnapshot>(`${baseUrl}/api/devices`, { token });
  },

  updateDevice(
    baseUrl: string,
    token: string,
    deviceId: string,
    patch: {
      isOn?: boolean;
      level?: number;
      name?: string;
      room?: Exclude<RoomKey, 'all'>;
      type?: DeviceType;
      gpioPin?: string;
      powerWatts?: number;
      autoRule?: DeviceAutoRule;
    },
  ) {
    return requestJson<{ device: SmartDevice }>(`${baseUrl}/api/devices/${deviceId}`, {
      method: 'PATCH',
      token,
      body: patch,
    });
  },

  createDevice(
    baseUrl: string,
    token: string,
    payload: {
      name: string;
      room: Exclude<RoomKey, 'all'>;
      type: DeviceType;
      gpioPin?: string;
      powerWatts?: number;
      autoRule?: DeviceAutoRule;
    },
  ) {
    return requestJson<{ device: SmartDevice }>(`${baseUrl}/api/devices`, {
      method: 'POST',
      token,
      body: payload,
    });
  },

  deleteDevice(baseUrl: string, token: string, deviceId: string) {
    return requestJson<{ deletedId: string }>(`${baseUrl}/api/devices/${deviceId}`, {
      method: 'DELETE',
      token,
    });
  },

  toggleLock(
    baseUrl: string,
    token: string,
    payload: { isLocked?: boolean; pin?: string; source?: string; commandTimestamp?: number },
  ) {
    return requestJson<{ doorLock: DoorLockState; eventLog?: SystemEventRecord[] }>(
      `${baseUrl}/api/lock/toggle`,
      {
        method: 'POST',
        token,
        body: payload,
      },
    );
  },

  changeLockPin(baseUrl: string, token: string, currentPin: string, newPin: string) {
    return requestJson<{ message: string; doorLock: DoorLockState }>(
      `${baseUrl}/api/lock/change-pin`,
      {
        method: 'POST',
        token,
        body: { currentPin, newPin },
      },
    );
  },

  updateLockConfig(baseUrl: string, token: string, pulseSeconds: number) {
    return requestJson<{ doorLock: DoorLockState }>(`${baseUrl}/api/lock/config`, {
      method: 'PATCH',
      token,
      body: { pulseSeconds },
    });
  },

  addRfidCard(baseUrl: string, token: string, uid: string, label: string) {
    return requestJson<{ doorLock: DoorLockState }>(`${baseUrl}/api/lock/rfid`, {
      method: 'POST',
      token,
      body: { uid, label },
    });
  },

  deleteRfidCard(baseUrl: string, token: string, uid: string) {
    return requestJson<{ doorLock: DoorLockState; deletedUid: string }>(
      `${baseUrl}/api/lock/rfid/${encodeURIComponent(uid)}`,
      {
        method: 'DELETE',
        token,
      },
    );
  },

  simulateFire(
    baseUrl: string,
    token: string,
    reason?: string,
    mode: 'fire' | 'gas' | 'fault' = 'fire',
  ) {
    return requestJson<{ alert: FireAlertRecord; sensors?: SmartHomeSnapshot['sensors'] }>(
      `${baseUrl}/api/alerts/fire/simulate`,
      {
        method: 'POST',
        token,
        body: { reason, mode },
      },
    );
  },

  resolveFire(baseUrl: string, token: string) {
    return requestJson<{
      sensors: SmartHomeSnapshot['sensors'];
      alerts: FireAlertRecord[];
      eventLog?: SystemEventRecord[];
    }>(`${baseUrl}/api/alerts/fire/resolve`, {
      method: 'POST',
      token,
    });
  },

  muteBuzzer(baseUrl: string, token: string) {
    return requestJson<{ sensors: SmartHomeSnapshot['sensors'] }>(`${baseUrl}/api/alerts/mute`, {
      method: 'POST',
      token,
    });
  },

  unmuteBuzzer(baseUrl: string, token: string) {
    return requestJson<{ sensors: SmartHomeSnapshot['sensors'] }>(`${baseUrl}/api/alerts/unmute`, {
      method: 'POST',
      token,
    });
  },

  sendUartCommand(baseUrl: string, token: string, line: string) {
    return requestJson<{ response: string }>(`${baseUrl}/api/iot/command`, {
      method: 'POST',
      token,
      body: { line, issuedAt: Date.now() / 1000 },
    });
  },

  relayEspTelemetry(
    baseUrl: string,
    telemetry: {
      temperature: number;
      humidity: number;
      smokeLevel: number;
      gasLevel?: number;
      flameDetected?: boolean;
      uartLine?: string;
    },
  ) {
    return requestJson(`${baseUrl}/api/iot/telemetry`, {
      method: 'POST',
      body: telemetry,
      timeoutMs: 3000,
    });
  },

  updateHardware(
    baseUrl: string,
    token: string,
    patch: Partial<HardwareProfile> & { regenerateToken?: boolean },
  ) {
    return requestJson<{ hardware: HardwareProfile }>(`${baseUrl}/api/dashboard/hardware`, {
      method: 'PUT',
      token,
      body: patch,
    });
  },

  createWidget(baseUrl: string, token: string, payload: Omit<DashboardWidget, 'id'>) {
    return requestJson<{ widget: DashboardWidget }>(`${baseUrl}/api/dashboard/widgets`, {
      method: 'POST',
      token,
      body: payload,
    });
  },

  updateWidget(
    baseUrl: string,
    token: string,
    widgetId: string,
    patch: Partial<Omit<DashboardWidget, 'id'>>,
  ) {
    return requestJson<{ widget: DashboardWidget }>(
      `${baseUrl}/api/dashboard/widgets/${widgetId}`,
      {
        method: 'PATCH',
        token,
        body: patch,
      },
    );
  },

  moveWidget(baseUrl: string, token: string, widgetId: string, direction: 'up' | 'down') {
    return requestJson<{ widgets: DashboardWidget[] }>(
      `${baseUrl}/api/dashboard/widgets/${widgetId}/move`,
      {
        method: 'POST',
        token,
        body: { direction },
      },
    );
  },

  deleteWidget(baseUrl: string, token: string, widgetId: string) {
    return requestJson<{ deletedId: string }>(`${baseUrl}/api/dashboard/widgets/${widgetId}`, {
      method: 'DELETE',
      token,
    });
  },

  createRule(baseUrl: string, token: string, payload: Omit<AutomationRule, 'id'>) {
    return requestJson<{ rule: AutomationRule }>(`${baseUrl}/api/dashboard/rules`, {
      method: 'POST',
      token,
      body: payload,
    });
  },

  updateRule(
    baseUrl: string,
    token: string,
    ruleId: string,
    patch: Partial<Omit<AutomationRule, 'id'>>,
  ) {
    return requestJson<{ rule: AutomationRule }>(`${baseUrl}/api/dashboard/rules/${ruleId}`, {
      method: 'PATCH',
      token,
      body: patch,
    });
  },

  deleteRule(baseUrl: string, token: string, ruleId: string) {
    return requestJson<{ deletedId: string }>(`${baseUrl}/api/dashboard/rules/${ruleId}`, {
      method: 'DELETE',
      token,
    });
  },
};

export interface Esp8266StatusResponse {
  temperature: number;
  humidity: number;
  smokeLevel: number;
  flameDetected: boolean;
  fireAlertActive: boolean;
  doorLocked: boolean;
  devices: { id: string; isOn: boolean }[];
}

export const Esp8266DirectApi = {
  getStatus(espUrl: string) {
    return requestJson<Esp8266StatusResponse>(`${espUrl}/status`, { timeoutMs: 3000 });
  },

  setRelay(espUrl: string, id: string, isOn: boolean, level?: number) {
    return requestJson<Esp8266StatusResponse>(`${espUrl}/relay`, {
      method: 'POST',
      body: { id, isOn, level },
      timeoutMs: 3000,
    });
  },

  toggleLock(espUrl: string, isLocked: boolean, pin?: string) {
    return requestJson<{ doorLocked: boolean }>(`${espUrl}/lock`, {
      method: 'POST',
      body: { isLocked, pin },
      timeoutMs: 3000,
    });
  },

  changePin(espUrl: string, currentPin: string, newPin: string) {
    return requestJson<{ message: string }>(`${espUrl}/lock/pin`, {
      method: 'POST',
      body: { currentPin, newPin },
      timeoutMs: 3000,
    });
  },

  resolveAlert(espUrl: string) {
    return requestJson<{ fireAlertActive: boolean }>(`${espUrl}/alert/resolve`, {
      method: 'POST',
      timeoutMs: 3000,
    });
  },
};
