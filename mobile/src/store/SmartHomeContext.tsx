import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AppState } from 'react-native';
import i18n from '@/src/config/i18n';
import {
  configureForegroundNotifications,
  presentLocalFireNotification,
  registerForPushNotificationsAsync,
  startFireAlarmFeedback,
  stopFireAlarmFeedback,
} from '@/src/services/pushNotifications';
import { createMockSnapshot, DEMO_USER } from '@/src/services/mockData';
import {
  BackendApi,
  DEFAULT_ESP8266_URL,
  Esp8266DirectApi,
  getDefaultBackendUrl,
} from '@/src/services/smartHomeClient';
import type {
  AutomationRule,
  ConnectionMode,
  DashboardWidget,
  DeviceAutoRule,
  DeviceType,
  DoorLockState,
  FireAlertRecord,
  HardwareProfile,
  RoomKey,
  SensorSnapshot,
  SmartDevice,
  SmartHomeSnapshot,
  SystemEventRecord,
  TelemetryPoint,
  UserAccount,
} from '@/src/types/smarthome';

const STORAGE_KEYS = {
  TOKEN: 'smarthome.token',
  USER: 'smarthome.user',
  MODE: 'smarthome.connectionMode',
  BACKEND_URL: 'smarthome.backendUrl',
  ESP_URL: 'smarthome.espUrl',
  LANG: 'smarthome.lang',
  DARK: 'smarthome.darkMode',
};

export interface ToastMessage {
  id: number;
  text: string;
  tone: 'info' | 'success' | 'error';
}

interface SmartHomeContextValue {
  hydrated: boolean;
  user: UserAccount | null;
  token: string | null;
  connectionMode: ConnectionMode;
  backendUrl: string;
  esp8266Url: string;
  wsConnected: boolean;
  language: 'vi' | 'en';
  darkMode: boolean;
  devices: SmartDevice[];
  doorLock: DoorLockState;
  sensors: SensorSnapshot;
  telemetryHistory: TelemetryPoint[];
  alerts: FireAlertRecord[];
  eventLog: SystemEventRecord[];
  isKitOffline: boolean;
  hardware: HardwareProfile;
  widgets: DashboardWidget[];
  automationRules: AutomationRule[];
  toast: ToastMessage | null;
  expoPushToken: string | null;
  pushPermissionGranted: boolean;
  showToast: (text: string, tone?: ToastMessage['tone']) => void;
  registerDevicePushNotifications: () => Promise<string | null>;
  login: (email: string, password: string) => Promise<void>;
  register: (payload: {
    name?: string;
    email: string;
    password: string;
    phone: string;
  }) => Promise<void>;
  logout: () => Promise<void>;
  updateProfile: (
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
  ) => Promise<void>;
  toggleDevice: (deviceId: string, nextOn?: boolean) => Promise<void>;
  updateDeviceLevel: (deviceId: string, level: number) => Promise<void>;
  addDevice: (payload: {
    name: string;
    room: Exclude<RoomKey, 'all'>;
    type: DeviceType;
    gpioPin?: string;
    powerWatts?: number;
    autoRule?: DeviceAutoRule;
  }) => Promise<SmartDevice>;
  configureDevice: (
    deviceId: string,
    patch: {
      name?: string;
      room?: Exclude<RoomKey, 'all'>;
      type?: DeviceType;
      gpioPin?: string;
      powerWatts?: number;
      autoRule?: DeviceAutoRule;
    },
  ) => Promise<SmartDevice>;
  applyScene: (scene: 'home' | 'away' | 'night') => Promise<void>;
  removeDevice: (deviceId: string) => Promise<void>;
  toggleDoorLock: (nextLocked?: boolean, pin?: string, source?: string) => Promise<void>;
  changeDoorPin: (currentPin: string, newPin: string) => Promise<void>;
  resolveFireAlert: () => Promise<void>;
  muteBuzzer: () => Promise<void>;
  unmuteBuzzer: () => Promise<void>;
  refreshSnapshot: () => Promise<void>;
  configureConnection: (
    mode: ConnectionMode,
    nextBackendUrl: string,
    nextEspUrl: string,
  ) => Promise<string>;
  updateHardware: (
    patch: Partial<HardwareProfile> & { regenerateToken?: boolean },
  ) => Promise<HardwareProfile>;
  addWidget: (payload: Omit<DashboardWidget, 'id'>) => Promise<DashboardWidget>;
  updateWidget: (widgetId: string, patch: Partial<Omit<DashboardWidget, 'id'>>) => Promise<void>;
  moveWidget: (widgetId: string, direction: 'up' | 'down') => Promise<void>;
  removeWidget: (widgetId: string) => Promise<void>;
  addRule: (payload: Omit<AutomationRule, 'id'>) => Promise<AutomationRule>;
  updateRule: (ruleId: string, patch: Partial<Omit<AutomationRule, 'id'>>) => Promise<void>;
  removeRule: (ruleId: string) => Promise<void>;
  setLanguage: (lang: 'vi' | 'en') => Promise<void>;
  setDarkMode: (enabled: boolean) => Promise<void>;
}

const SmartHomeContext = createContext<SmartHomeContextValue | undefined>(undefined);

export function SmartHomeProvider({ children }: { children: React.ReactNode }) {
  const initialSnapshot = useMemo(() => createMockSnapshot(), []);

  const [hydrated, setHydrated] = useState(false);
  const [user, setUser] = useState<UserAccount | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [connectionMode, setConnectionMode] = useState<ConnectionMode>('backend');
  const [backendUrl, setBackendUrl] = useState<string>(getDefaultBackendUrl());
  const [esp8266Url, setEsp8266Url] = useState<string>(DEFAULT_ESP8266_URL);
  const [wsConnected, setWsConnected] = useState(false);
  const [language, setLanguageState] = useState<'vi' | 'en'>('vi');
  const [darkMode, setDarkModeState] = useState(false);

  const [devices, setDevices] = useState<SmartDevice[]>(initialSnapshot.devices);
  const [doorLock, setDoorLock] = useState<DoorLockState>(initialSnapshot.doorLock);
  const [sensors, setSensors] = useState<SensorSnapshot>(initialSnapshot.sensors);
  const [telemetryHistory, setTelemetryHistory] = useState<TelemetryPoint[]>(
    initialSnapshot.telemetryHistory,
  );
  const [alerts, setAlerts] = useState<FireAlertRecord[]>(initialSnapshot.alerts);
  const [eventLog, setEventLog] = useState<SystemEventRecord[]>(initialSnapshot.eventLog || []);
  const [nowTick, setNowTick] = useState<number>(() => Date.now());
  const [hardware, setHardware] = useState<HardwareProfile>(
    initialSnapshot.hardware || {
      deviceName: 'SmartHome Hub',
      boardType: 'STM32F407 + ESP8266',
      mcuType: 'STM32F407VET6',
      uartBaud: 115200,
      offlineTimeoutSec: 60,
      authToken: 'sh_demo_bkit_arm4_token',
      heartbeatSec: 2,
    },
  );
  const [widgets, setWidgets] = useState<DashboardWidget[]>(initialSnapshot.widgets || []);
  const [automationRules, setAutomationRules] = useState<AutomationRule[]>(
    initialSnapshot.automationRules || [],
  );
  const [mockPin, setMockPin] = useState<string>('1234');
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [expoPushToken, setExpoPushToken] = useState<string | null>(null);
  const [pushPermissionGranted, setPushPermissionGranted] = useState<boolean>(false);

  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastEspFireForwardedRef = useRef<boolean>(false);
  const lastSyncedPushTokenRef = useRef<string | null>(null);
  const pushEnabledRef = useRef<boolean>(true);
  const prevFireActiveRef = useRef<boolean>(false);
  const lastNotifiedAlertIdRef = useRef<string | null>(null);

  useEffect(() => {
    pushEnabledRef.current = user?.pushEnabled ?? true;
  }, [user?.pushEnabled]);

  useEffect(() => {
    if (!hydrated || !user || !sensors.fireAlertActive || sensors.buzzerMuted) {
      stopFireAlarmFeedback();
      return;
    }
    startFireAlarmFeedback();
    return () => {
      stopFireAlarmFeedback();
    };
  }, [hydrated, sensors.buzzerMuted, sensors.fireAlertActive, user]);

  const showToast = useCallback((text: string, tone: ToastMessage['tone'] = 'info') => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ id: Date.now(), text, tone });
    toastTimerRef.current = setTimeout(() => setToast(null), 3500);
  }, []);

  const appendLocalEvent = useCallback((code: string, source: string, message: string) => {
    setEventLog((prev) => [
      {
        id: `evt-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
        code,
        source,
        message,
        timestamp: new Date().toISOString(),
      },
      ...prev,
    ].slice(0, 100));
  }, []);

  const notifyFireIfTransitioned = useCallback(
    (nextSensors: SensorSnapshot, alertRecord?: FireAlertRecord) => {
      if (!nextSensors.fireAlertActive) {
        prevFireActiveRef.current = false;
        return;
      }
      const alertId = alertRecord?.id ?? null;
      const isNewTransition = !prevFireActiveRef.current;
      const isNewAlertId = alertId !== null && alertId !== lastNotifiedAlertIdRef.current;
      if (!isNewTransition && !isNewAlertId) {
        return;
      }
      prevFireActiveRef.current = true;
      if (alertId) {
        lastNotifiedAlertIdRef.current = alertId;
      }
      const msg =
        alertRecord?.message ||
        (nextSensors.alarmState === 'ALARM_GAS'
          ? `Rò rỉ khí Gas (mức ${nextSensors.gasLevel}/500)`
          : `Cảnh báo cháy (${nextSensors.temperature.toFixed(1)}°C • Khói ${nextSensors.smokeLevel})`);
      showToast(msg, 'error');
      if (pushEnabledRef.current) {
        presentLocalFireNotification(
          '[KHẨN CẤP] Cảnh báo cháy SmartHome',
          `${msg} (${nextSensors.temperature.toFixed(1)}°C • Khói ${nextSensors.smokeLevel})`,
          { type: 'fire_alert', alertId: alertId ?? 'snapshot' },
        ).catch(() => {});
      }
    },
    [showToast],
  );

  const applySnapshot = useCallback(
    (snapshot: SmartHomeSnapshot) => {
      setDevices(snapshot.devices);
      setDoorLock(snapshot.doorLock);
      setSensors(snapshot.sensors);
      setTelemetryHistory(snapshot.telemetryHistory);
      setAlerts(snapshot.alerts);
      if (Array.isArray(snapshot.eventLog)) setEventLog(snapshot.eventLog);
      if (snapshot.hardware) setHardware(snapshot.hardware);
      if (Array.isArray(snapshot.widgets)) setWidgets(snapshot.widgets);
      if (Array.isArray(snapshot.automationRules)) setAutomationRules(snapshot.automationRules);
      const activeAlert = snapshot.alerts.find((a) => !a.resolved && a.type !== 'safe');
      notifyFireIfTransitioned(snapshot.sensors, activeAlert);
    },
    [notifyFireIfTransitioned],
  );

  // Hydrate persisted preferences & auth session
  useEffect(() => {
    (async () => {
      try {
        const [savedToken, savedUser, savedMode, savedBackend, savedEsp, savedLang, savedDark] =
          await Promise.all([
            AsyncStorage.getItem(STORAGE_KEYS.TOKEN),
            AsyncStorage.getItem(STORAGE_KEYS.USER),
            AsyncStorage.getItem(STORAGE_KEYS.MODE),
            AsyncStorage.getItem(STORAGE_KEYS.BACKEND_URL),
            AsyncStorage.getItem(STORAGE_KEYS.ESP_URL),
            AsyncStorage.getItem(STORAGE_KEYS.LANG),
            AsyncStorage.getItem(STORAGE_KEYS.DARK),
          ]);

        const isLegacyLocalUrl =
          !savedBackend ||
          savedBackend.includes('10.0.2.2') ||
          savedBackend.includes('localhost');
        if (!isLegacyLocalUrl && savedBackend) {
          setBackendUrl(savedBackend);
        }
        if (savedToken === 'mock-token') {
          setConnectionMode('backend');
          await AsyncStorage.multiRemove([
            STORAGE_KEYS.TOKEN,
            STORAGE_KEYS.USER,
            STORAGE_KEYS.MODE,
            STORAGE_KEYS.BACKEND_URL,
          ]);
        } else if (savedMode === 'backend' || savedMode === 'esp8266_direct') {
          setConnectionMode(savedMode);
        }
        if (savedEsp) setEsp8266Url(savedEsp);
        if (savedLang === 'vi' || savedLang === 'en') {
          setLanguageState(savedLang);
          await i18n.changeLanguage(savedLang);
        }
        if (savedDark === 'true') setDarkModeState(true);
        if (savedToken && savedToken !== 'mock-token' && savedUser) {
          setToken(savedToken);
          setUser(JSON.parse(savedUser) as UserAccount);
        }
      } catch {
        // Ignore storage read errors
      } finally {
        setHydrated(true);
      }
    })();
  }, []);

  const refreshSnapshot = useCallback(async () => {
    if (connectionMode === 'mock') return;

    if (connectionMode === 'backend') {
      if (!token) return;
      try {
        const snapshot = await BackendApi.getSnapshot(backendUrl, token);
        applySnapshot(snapshot);
      } catch {
        // Keep current state if backend temporarily unreachable
      }
      return;
    }

    if (connectionMode === 'esp8266_direct') {
      try {
        const status = await Esp8266DirectApi.getStatus(esp8266Url);
        const now = new Date().toISOString();

        setSensors((prev) => ({
          ...prev,
          temperature: status.temperature,
          humidity: status.humidity,
          gasLevel: (status as { gasLevel?: number }).gasLevel ?? prev.gasLevel ?? 18,
          smokeLevel: status.smokeLevel,
          flameDetected: status.flameDetected,
          alarmState: status.fireAlertActive ? 'ALARM_FIRE' : 'SAFE',
          fireAlertActive: status.fireAlertActive,
          lastHardwareSeenAt: now,
          source: 'esp8266_direct',
          updatedAt: now,
        }));

        setDoorLock((prev) => ({
          ...prev,
          isLocked: status.doorLocked,
          lastChangedAt: now,
        }));

        if (Array.isArray(status.devices)) {
          setDevices((prev) =>
            prev.map((d) => {
              const match = status.devices.find((ed) => ed.id === d.id);
              return match ? { ...d, isOn: match.isOn, updatedAt: now } : d;
            }),
          );
        }

        setTelemetryHistory((prev) => {
          const next = [
            ...prev,
            {
              timestamp: now,
              temperature: status.temperature,
              humidity: status.humidity,
              smokeLevel: status.smokeLevel,
              powerKwh: 1.5,
            },
          ];
          return next.slice(-24);
        });

        // Forward fire alert to Python backend so SMS/Email can still be sent!
        if (status.fireAlertActive && !lastEspFireForwardedRef.current) {
          lastEspFireForwardedRef.current = true;
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
          showToast('CẢNH BÁO CHÁY KHẨN CẤP từ phần cứng!', 'error');
          if (pushEnabledRef.current) {
            presentLocalFireNotification(
              '[KHẨN CẤP] Cảnh báo an toàn SmartHome',
              `Nhiệt độ ${status.temperature.toFixed(1)}°C • Khói ${status.smokeLevel}/500`,
            ).catch(() => {});
          }
          BackendApi.relayEspTelemetry(backendUrl, {
            temperature: status.temperature,
            humidity: status.humidity,
            smokeLevel: status.smokeLevel,
            flameDetected: status.flameDetected,
          }).catch(() => {});
        } else if (!status.fireAlertActive) {
          lastEspFireForwardedRef.current = false;
        }
      } catch {
        // ESP8266 may be offline on another network
      }
    }
  }, [applySnapshot, backendUrl, connectionMode, esp8266Url, showToast, token]);

  // WebSocket stream when in Python Backend mode
  useEffect(() => {
    if (!hydrated || !user || connectionMode !== 'backend') {
      setWsConnected(false);
      return;
    }

    refreshSnapshot();

    const wsQuery = token && token !== 'mock-token' ? `?token=${encodeURIComponent(token)}` : '';
    const wsUrl = backendUrl.replace(/^http/, 'ws') + '/ws' + wsQuery;
    let ws: WebSocket | null = null;
    let closedByCleanup = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    const connect = () => {
      try {
        ws = new WebSocket(wsUrl);
        ws.onopen = () => setWsConnected(true);
        ws.onclose = () => {
          setWsConnected(false);
          if (!closedByCleanup) {
            reconnectTimer = setTimeout(connect, 4000);
          }
        };
        ws.onerror = () => setWsConnected(false);
        ws.onmessage = (event) => {
          try {
            const msg = JSON.parse(String(event.data)) as { event: string; data: unknown };
            if (msg.event === 'snapshot') {
              applySnapshot(msg.data as SmartHomeSnapshot);
            } else if (msg.event === 'telemetry') {
              const payload = msg.data as {
                sensors: SensorSnapshot;
                history: TelemetryPoint[];
              };
              setSensors(payload.sensors);
              if (Array.isArray(payload.history)) {
                setTelemetryHistory(payload.history);
              }
              notifyFireIfTransitioned(payload.sensors);
            } else if (msg.event === 'device_updated') {
              const updated = msg.data as SmartDevice;
              setDevices((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
            } else if (msg.event === 'device_added') {
              const added = msg.data as SmartDevice;
              setDevices((prev) =>
                prev.some((d) => d.id === added.id) ? prev : [...prev, added],
              );
            } else if (msg.event === 'device_deleted') {
              const deleted = msg.data as { id: string };
              setDevices((prev) => prev.filter((d) => d.id !== deleted.id));
            } else if (msg.event === 'lock_updated') {
              setDoorLock(msg.data as DoorLockState);
            } else if (msg.event === 'event_log') {
              if (Array.isArray(msg.data)) {
                setEventLog(msg.data as SystemEventRecord[]);
              }
            } else if (msg.event === 'fire_alert') {
              const alert = msg.data as FireAlertRecord;
              setAlerts((prev) => [alert, ...prev.filter((a) => a.id !== alert.id)]);
              if (alert.type !== 'safe') {
                Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
                lastNotifiedAlertIdRef.current = alert.id;
                prevFireActiveRef.current = true;
                showToast(alert.message, 'error');
                if (pushEnabledRef.current) {
                  presentLocalFireNotification(
                    '[KHẨN CẤP] Cảnh báo cháy SmartHome',
                    `${alert.message} (${alert.temperature.toFixed(1)}°C • Khói ${alert.smokeLevel}/500)`,
                    { type: 'fire_alert', alertId: alert.id },
                  ).catch(() => {});
                }
              }
            } else if (msg.event === 'fire_resolved') {
              const payload = msg.data as {
                sensors: SensorSnapshot;
                alerts: FireAlertRecord[];
                eventLog?: SystemEventRecord[];
              };
              prevFireActiveRef.current = false;
              setSensors(payload.sensors);
              setAlerts(payload.alerts);
              if (Array.isArray(payload.eventLog)) setEventLog(payload.eventLog);
            } else if (msg.event === 'dashboard_updated') {
              const payload = msg.data as {
                hardware?: HardwareProfile;
                widgets?: DashboardWidget[];
                automationRules?: AutomationRule[];
              };
              if (payload.hardware) setHardware(payload.hardware);
              if (Array.isArray(payload.widgets)) setWidgets(payload.widgets);
              if (Array.isArray(payload.automationRules)) {
                setAutomationRules(payload.automationRules);
              }
            }
          } catch {
            // Ignore malformed message
          }
        };
      } catch {
        setWsConnected(false);
      }
    };

    connect();

    return () => {
      closedByCleanup = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      ws?.close();
    };
  }, [applySnapshot, backendUrl, connectionMode, hydrated, notifyFireIfTransitioned, refreshSnapshot, showToast, token, user]);

  // Fallback HTTP sync & foreground resume refresh in Backend mode so alarms never drop when WS stalls
  useEffect(() => {
    if (!hydrated || !user || connectionMode !== 'backend') return;
    const intervalMs = wsConnected ? 10000 : 4000;
    const pollTimer = setInterval(() => {
      refreshSnapshot();
    }, intervalMs);
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        refreshSnapshot();
      }
    });
    return () => {
      clearInterval(pollTimer);
      sub.remove();
    };
  }, [connectionMode, hydrated, refreshSnapshot, user, wsConnected]);

  // 1-second local clock tick for offline (>60s) detection & door countdown timers
  useEffect(() => {
    if (!hydrated || !user) return;
    const secTimer = setInterval(() => {
      setNowTick(Date.now());
      if (connectionMode === 'mock') {
        const nowSec = Date.now() / 1000;
        setDoorLock((prev) => {
          if (prev.appLockedUntil && nowSec >= prev.appLockedUntil) {
            return {
              ...prev,
              appLockedUntil: null,
              failedAttempts: 0,
              doorState: prev.doorState === 'LOCKED' ? 'IDLE' : prev.doorState,
            };
          }
          if (prev.pulseUntil && nowSec >= prev.pulseUntil) {
            return {
              ...prev,
              isLocked: true,
              pulseUntil: null,
              restUntil: nowSec + (prev.restSeconds || 5),
              doorState: 'REST',
            };
          }
          if (prev.restUntil && nowSec >= prev.restUntil) {
            return {
              ...prev,
              restUntil: null,
              doorState: prev.appLockedUntil ? 'LOCKED' : 'IDLE',
            };
          }
          return prev;
        });
      }
    }, 1000);
    return () => clearInterval(secTimer);
  }, [connectionMode, hydrated, user]);

  // Polling loop for Direct ESP8266 or Offline Mockup Simulator
  useEffect(() => {
    if (!hydrated || !user || connectionMode === 'backend') return;

    if (connectionMode === 'esp8266_direct') {
      refreshSnapshot();
      const timer = setInterval(refreshSnapshot, 2500);
      return () => clearInterval(timer);
    }

    // Mockup live fluctuation
    const timer = setInterval(() => {
      const now = new Date().toISOString();
      setSensors((prev) => {
        const isGas = prev.alarmState === 'ALARM_GAS';
        const nextTemp = prev.fireAlertActive
          ? isGas
            ? Number((31.5 + Math.random() * 2).toFixed(1))
            : Number((58 + Math.random() * 4).toFixed(1))
          : Number(
              Math.min(34, Math.max(22, prev.temperature + (Math.random() - 0.5) * 0.5)).toFixed(1),
            );
        const nextHum = prev.fireAlertActive
          ? Number(Math.max(28, prev.humidity - 0.4).toFixed(1))
          : Number(
              Math.min(80, Math.max(42, prev.humidity + (Math.random() - 0.5) * 1.2)).toFixed(1),
            );
        const nextSmoke = prev.fireAlertActive
          ? isGas
            ? Math.round(40 + Math.random() * 15)
            : Math.round(350 + Math.random() * 50)
          : Math.round(9 + Math.random() * 12);
        const nextGas = prev.fireAlertActive
          ? isGas
            ? Math.round(330 + Math.random() * 50)
            : Math.round(80 + Math.random() * 30)
          : Math.round(14 + Math.random() * 14);

        const next: SensorSnapshot = {
          ...prev,
          temperature: nextTemp,
          humidity: nextHum,
          smokeLevel: nextSmoke,
          gasLevel: nextGas,
          lastHardwareSeenAt: now,
          source: 'mock',
          updatedAt: now,
        };

        setTelemetryHistory((hist) =>
          [
            ...hist,
            {
              timestamp: now,
              temperature: next.temperature,
              humidity: next.humidity,
              smokeLevel: next.smokeLevel,
              gasLevel: next.gasLevel,
              powerKwh: 1.4,
            },
          ].slice(-24),
        );

        return next;
      });
    }, 2000);

    return () => clearInterval(timer);
  }, [connectionMode, hydrated, refreshSnapshot, user]);

  const login = useCallback(
    async (email: string, password: string) => {
      const trimmedEmail = email.trim().toLowerCase();
      if (!trimmedEmail || !password) {
        throw new Error('Vui lòng nhập email và mật khẩu.');
      }

      if (connectionMode === 'mock') {
        if (trimmedEmail === 'demo@smarthome.vn' && password === '123456') {
          setUser(DEMO_USER);
          setToken('mock-token');
          await AsyncStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(DEMO_USER));
          await AsyncStorage.setItem(STORAGE_KEYS.TOKEN, 'mock-token');
          return;
        }
        const localUser: UserAccount = {
          ...DEMO_USER,
          id: `user-${Date.now()}`,
          email: trimmedEmail,
          alertEmail: trimmedEmail,
          name: trimmedEmail.split('@')[0],
        };
        setUser(localUser);
        setToken('mock-token');
        await AsyncStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(localUser));
        await AsyncStorage.setItem(STORAGE_KEYS.TOKEN, 'mock-token');
        return;
      }

      try {
        setDevices([]);
        setTelemetryHistory([]);
        setAlerts([]);
        setEventLog([]);
        setWidgets([]);
        setAutomationRules([]);
        const res = await BackendApi.login(backendUrl, trimmedEmail, password);
        setToken(res.token);
        setUser(res.user);
        await AsyncStorage.setItem(STORAGE_KEYS.TOKEN, res.token);
        await AsyncStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(res.user));
      } catch (err) {
        // Fallback if user logs in with demo credentials while backend is not started yet
        if (trimmedEmail === 'demo@smarthome.vn' && password === '123456') {
          setConnectionMode('mock');
          setUser(DEMO_USER);
          setToken('mock-token');
          await AsyncStorage.setItem(STORAGE_KEYS.MODE, 'mock');
          await AsyncStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(DEMO_USER));
          await AsyncStorage.setItem(STORAGE_KEYS.TOKEN, 'mock-token');
          showToast('Chưa kết nối được Backend Python — đã tự động chuyển sang Mockup!', 'info');
          return;
        }
        throw err;
      }
    },
    [backendUrl, connectionMode, showToast],
  );

  const register = useCallback(
    async (payload: { name?: string; email: string; password: string; phone: string }) => {
      const normalizedEmail = payload.email.trim().toLowerCase();
      const resolvedName = (payload.name || '').trim() || normalizedEmail.split('@')[0] || 'User';

      if (connectionMode === 'mock') {
        const localUser: UserAccount = {
          id: `user-${Date.now()}`,
          name: resolvedName,
          email: normalizedEmail,
          phone: payload.phone.trim(),
          alertEmail: normalizedEmail,
          smsEnabled: Boolean(payload.phone.trim()),
          emailEnabled: true,
          createdAt: new Date().toISOString(),
        };
        setUser(localUser);
        setToken('mock-token');
        await AsyncStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(localUser));
        await AsyncStorage.setItem(STORAGE_KEYS.TOKEN, 'mock-token');
        return;
      }

      setDevices([]);
      setTelemetryHistory([]);
      setAlerts([]);
      setEventLog([]);
      setWidgets([]);
      setAutomationRules([]);
      const res = await BackendApi.register(backendUrl, { ...payload, name: resolvedName });
      setToken(res.token);
      setUser(res.user);
      await AsyncStorage.setItem(STORAGE_KEYS.TOKEN, res.token);
      await AsyncStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(res.user));
    },
    [backendUrl, connectionMode],
  );

  const logout = useCallback(async () => {
    setUser(null);
    setToken(null);
    setDevices([]);
    setTelemetryHistory([]);
    setAlerts([]);
    setEventLog([]);
    setWidgets([]);
    setAutomationRules([]);
    await AsyncStorage.multiRemove([STORAGE_KEYS.TOKEN, STORAGE_KEYS.USER]);
  }, []);

  const registerDevicePushNotifications = useCallback(async () => {
    configureForegroundNotifications();
    const result = await registerForPushNotificationsAsync();
    setPushPermissionGranted(result.granted);
    if (result.token) {
      setExpoPushToken(result.token);
      if (
        connectionMode === 'backend' &&
        token &&
        token !== 'mock-token' &&
        lastSyncedPushTokenRef.current !== result.token
      ) {
        try {
          const res = await BackendApi.registerPushToken(backendUrl, token, result.token);
          lastSyncedPushTokenRef.current = result.token;
          setUser(res.user);
          await AsyncStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(res.user));
        } catch {
          // Will retry on next session
        }
      }
    }
    return result.token;
  }, [backendUrl, connectionMode, token]);

  const userId = user?.id;
  const userPushEnabled = user?.pushEnabled;
  useEffect(() => {
    if (!hydrated || !userId || userPushEnabled === false) return;
    registerDevicePushNotifications().catch(() => {});
  }, [hydrated, userId, userPushEnabled, registerDevicePushNotifications]);

  const updateProfile = useCallback(
    async (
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
    ) => {
      if (connectionMode !== 'mock' && token && token !== 'mock-token') {
        const res = await BackendApi.updateProfile(backendUrl, token, payload);
        setUser(res.user);
        await AsyncStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(res.user));
        showToast('Đã lưu thông tin cảnh báo cháy lên Python Backend', 'success');
        return;
      }

      setUser((prev) => {
        if (!prev) return prev;
        const next = { ...prev, ...payload };
        AsyncStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(next)).catch(() => {});
        return next;
      });
      showToast('Đã lưu thông tin cảnh báo cháy', 'success');
    },
    [backendUrl, connectionMode, showToast, token],
  );

  const toggleDevice = useCallback(
    async (deviceId: string, nextOn?: boolean) => {
      const target = devices.find((d) => d.id === deviceId);
      if (!target) return;
      const desired = typeof nextOn === 'boolean' ? nextOn : !target.isOn;

      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      setDevices((prev) =>
        prev.map((d) =>
          d.id === deviceId ? { ...d, isOn: desired, updatedAt: new Date().toISOString() } : d,
        ),
      );

      try {
        if (connectionMode === 'backend' && token && token !== 'mock-token') {
          const res = await BackendApi.updateDevice(backendUrl, token, deviceId, { isOn: desired });
          setDevices((prev) => prev.map((d) => (d.id === deviceId ? res.device : d)));
        } else if (connectionMode === 'esp8266_direct') {
          await Esp8266DirectApi.setRelay(esp8266Url, deviceId, desired, target.level);
        }
      } catch (err) {
        // Rollback on failure
        setDevices((prev) =>
          prev.map((d) => (d.id === deviceId ? { ...d, isOn: target.isOn } : d)),
        );
        showToast(err instanceof Error ? err.message : 'Không thể điều khiển thiết bị', 'error');
      }
    },
    [backendUrl, connectionMode, devices, esp8266Url, showToast, token],
  );

  const updateDeviceLevel = useCallback(
    async (deviceId: string, level: number) => {
      setDevices((prev) =>
        prev.map((d) =>
          d.id === deviceId ? { ...d, level, updatedAt: new Date().toISOString() } : d,
        ),
      );

      try {
        if (connectionMode === 'backend' && token && token !== 'mock-token') {
          const res = await BackendApi.updateDevice(backendUrl, token, deviceId, { level });
          setDevices((prev) => prev.map((d) => (d.id === deviceId ? res.device : d)));
        } else if (connectionMode === 'esp8266_direct') {
          const target = devices.find((d) => d.id === deviceId);
          await Esp8266DirectApi.setRelay(esp8266Url, deviceId, target?.isOn ?? true, level);
        }
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Không thể cập nhật mức thiết bị', 'error');
      }
    },
    [backendUrl, connectionMode, devices, esp8266Url, showToast, token],
  );

  const addDevice = useCallback(
    async (payload: {
      name: string;
      room: Exclude<RoomKey, 'all'>;
      type: DeviceType;
      gpioPin?: string;
      powerWatts?: number;
      autoRule?: DeviceAutoRule;
    }): Promise<SmartDevice> => {
      const cleanName = payload.name.trim();
      if (!cleanName) {
        throw new Error('Vui lòng nhập tên thiết bị.');
      }

      if (connectionMode === 'backend' && token && token !== 'mock-token') {
        const res = await BackendApi.createDevice(backendUrl, token, {
          ...payload,
          name: cleanName,
        });
        setDevices((prev) =>
          prev.some((d) => d.id === res.device.id) ? prev : [...prev, res.device],
        );
        showToast(`Đã thêm thiết bị "${res.device.name}"`, 'success');
        return res.device;
      }

      const defaultWatts: Record<DeviceType, number> = {
        light: 15,
        ac: 950,
        fan: 45,
        speaker: 20,
        plug: 120,
      };
      const defaultLevels: Partial<Record<DeviceType, number>> = {
        light: 80,
        ac: 25,
        fan: 2,
        speaker: 50,
      };
      const created: SmartDevice = {
        id: `dev-${Date.now()}`,
        name: cleanName,
        room: payload.room,
        type: payload.type,
        gpioPin: payload.gpioPin?.trim() || undefined,
        isOn: false,
        level: defaultLevels[payload.type],
        powerWatts: payload.powerWatts ?? defaultWatts[payload.type],
        todayKwh: 0,
        autoRule: payload.autoRule,
        updatedAt: new Date().toISOString(),
      };
      setDevices((prev) => [...prev, created]);
      showToast(`Đã thêm thiết bị "${created.name}"`, 'success');
      return created;
    },
    [backendUrl, connectionMode, showToast, token],
  );

  const configureDevice = useCallback(
    async (
      deviceId: string,
      patch: {
        name?: string;
        room?: Exclude<RoomKey, 'all'>;
        type?: DeviceType;
        gpioPin?: string;
        powerWatts?: number;
        autoRule?: DeviceAutoRule;
      },
    ): Promise<SmartDevice> => {
      const target = devices.find((d) => d.id === deviceId);
      if (!target) {
        throw new Error('Không tìm thấy thiết bị.');
      }

      if (connectionMode === 'backend' && token && token !== 'mock-token') {
        const res = await BackendApi.updateDevice(backendUrl, token, deviceId, patch);
        setDevices((prev) => prev.map((d) => (d.id === deviceId ? res.device : d)));
        showToast(`Đã cập nhật thiết lập "${res.device.name}"`, 'success');
        return res.device;
      }

      const updated: SmartDevice = {
        ...target,
        ...patch,
        name: patch.name?.trim() || target.name,
        gpioPin: patch.gpioPin !== undefined ? patch.gpioPin.trim() || undefined : target.gpioPin,
        updatedAt: new Date().toISOString(),
      };
      setDevices((prev) => prev.map((d) => (d.id === deviceId ? updated : d)));
      showToast(`Đã cập nhật thiết lập "${updated.name}"`, 'success');
      return updated;
    },
    [backendUrl, connectionMode, devices, showToast, token],
  );

  const removeDevice = useCallback(
    async (deviceId: string) => {
      const target = devices.find((d) => d.id === deviceId);
      if (!target) return;

      if (connectionMode === 'backend' && token && token !== 'mock-token') {
        await BackendApi.deleteDevice(backendUrl, token, deviceId);
      }
      setDevices((prev) => prev.filter((d) => d.id !== deviceId));
      showToast(`Đã xóa thiết bị "${target.name}"`, 'info');
    },
    [backendUrl, connectionMode, devices, showToast, token],
  );

  const toggleDoorLock = useCallback(
    async (nextLocked?: boolean, pin?: string, source = 'APP') => {
      const desired = typeof nextLocked === 'boolean' ? nextLocked : !doorLock.isLocked;
      if (connectionMode === 'backend' && token && token !== 'mock-token') {
        const res = await BackendApi.toggleLock(backendUrl, token, {
          isLocked: desired,
          pin,
          source,
          commandTimestamp: Date.now() / 1000,
        });
        setDoorLock(res.doorLock);
        if (Array.isArray(res.eventLog)) setEventLog(res.eventLog);
        showToast(desired ? 'Đã khóa cửa chính' : `Đã mở cửa chính (${res.doorLock.pulseSeconds}s)`, 'success');
        return;
      }

      if (connectionMode === 'esp8266_direct') {
        const res = await Esp8266DirectApi.toggleLock(esp8266Url, desired, pin);
        setDoorLock((prev) => ({
          ...prev,
          isLocked: res.doorLocked,
          doorState: res.doorLocked ? 'IDLE' : 'OPEN',
          lastChangedAt: new Date().toISOString(),
          lastActionBy: user?.name || 'ESP8266 Direct',
          lastSource: source,
        }));
        appendLocalEvent('OPEN', source, `Mở cửa chính • Nguồn: ${source}`);
        showToast(res.doorLocked ? 'ESP8266: Đã khóa cửa' : 'ESP8266: Đã mở cửa', 'success');
        return;
      }

      const nowSec = Date.now() / 1000;
      if (!desired) {
        if (doorLock.appLockedUntil && nowSec < doorLock.appLockedUntil) {
          const rem = Math.ceil(doorLock.appLockedUntil - nowSec);
          throw new Error(`Đã khóa mở từ app do sai mã 5 lần (còn ${rem}s).`);
        }
        if (doorLock.restUntil && nowSec < doorLock.restUntil) {
          const rem = Math.ceil(doorLock.restUntil - nowSec);
          throw new Error(`Cửa vừa đóng, vui lòng đợi ${rem}s.`);
        }
        if (source === 'APP') {
          if (!pin || !pin.trim()) {
            throw new Error('Mở cửa từ app bắt buộc phải nhập mã PIN cửa.');
          }
          if (pin.trim() !== mockPin) {
            const nextAttempts = (doorLock.failedAttempts || 0) + 1;
            const lockedUntil = nextAttempts >= 5 ? nowSec + 60 : null;
            setDoorLock((prev) => ({
              ...prev,
              failedAttempts: nextAttempts,
              appLockedUntil: lockedUntil,
              doorState: lockedUntil ? 'LOCKED' : prev.doorState,
            }));
            appendLocalEvent(
              lockedUntil ? 'PINLOCK' : 'PINFAIL',
              'APP',
              lockedUntil
                ? 'Sai mã cửa từ app 5 lần liên tiếp: khóa 60s'
                : `Sai mã cửa từ app (lần ${nextAttempts}/5)`,
            );
            throw new Error(
              lockedUntil
                ? 'Sai mã 5 lần! Đã khóa mở cửa từ app trong 60 giây.'
                : `Mã PIN khóa cửa không đúng (${nextAttempts}/5 lần).`,
            );
          }
        }
        const pulseSec = doorLock.pulseSeconds || 3;
        setDoorLock((prev) => ({
          ...prev,
          isLocked: false,
          doorState: 'OPEN',
          failedAttempts: 0,
          appLockedUntil: null,
          pulseUntil: nowSec + pulseSec,
          restUntil: null,
          lastChangedAt: new Date().toISOString(),
          lastActionBy: user?.name || 'Chủ nhà',
          lastSource: source,
        }));
        appendLocalEvent('OPEN', source, `Mở cửa chính (${pulseSec}s) • Nguồn: ${source}`);
        showToast(`Đã mở cửa chính (${pulseSec}s)`, 'success');
      } else {
        setDoorLock((prev) => ({
          ...prev,
          isLocked: true,
          doorState: 'IDLE',
          pulseUntil: null,
          lastChangedAt: new Date().toISOString(),
          lastActionBy: user?.name || 'Chủ nhà',
          lastSource: source,
        }));
        showToast('Đã khóa cửa chính', 'success');
      }
    },
    [
      appendLocalEvent,
      backendUrl,
      connectionMode,
      doorLock.appLockedUntil,
      doorLock.failedAttempts,
      doorLock.isLocked,
      doorLock.pulseSeconds,
      doorLock.restUntil,
      esp8266Url,
      mockPin,
      showToast,
      token,
      user?.name,
    ],
  );

  const changeDoorPin = useCallback(
    async (currentPin: string, newPin: string) => {
      if (!/^\d{4,6}$/.test(newPin)) {
        throw new Error('Mã PIN mới phải gồm 4 đến 6 chữ số.');
      }

      if (connectionMode === 'backend' && token && token !== 'mock-token') {
        const res = await BackendApi.changeLockPin(backendUrl, token, currentPin, newPin);
        setDoorLock(res.doorLock);
        appendLocalEvent('SETPIN', 'APP', 'Đổi mã cửa thành công (băm có salt)');
        showToast(res.message, 'success');
        return;
      }

      if (connectionMode === 'esp8266_direct') {
        await Esp8266DirectApi.changePin(esp8266Url, currentPin, newPin);
        setDoorLock((prev) => ({
          ...prev,
          pinLength: newPin.length,
          mustChangeDefaultPin: false,
          lastChangedAt: new Date().toISOString(),
          lastActionBy: user?.name || 'ESP8266 Direct',
        }));
        appendLocalEvent('SETPIN', 'APP', 'ESP8266: Đổi mã cửa thành công');
        showToast('ESP8266: Đã cập nhật mã PIN khóa cửa', 'success');
        return;
      }

      if (currentPin !== mockPin) {
        throw new Error('Mã PIN hiện tại không chính xác.');
      }
      if (currentPin === newPin) {
        throw new Error('Mã PIN mới phải khác mã PIN hiện tại.');
      }
      setMockPin(newPin);
      setDoorLock((prev) => ({
        ...prev,
        pinLength: newPin.length,
        mustChangeDefaultPin: false,
        failedAttempts: 0,
        appLockedUntil: null,
        lastChangedAt: new Date().toISOString(),
        lastActionBy: user?.name || 'Chủ nhà',
      }));
      appendLocalEvent('SETPIN', 'APP', 'Đổi mã cửa thành công (băm có salt)');
      showToast('Đã đổi mật khẩu khóa cửa thành công', 'success');
    },
    [appendLocalEvent, backendUrl, connectionMode, esp8266Url, mockPin, showToast, token, user?.name],
  );

  const muteBuzzer = useCallback(async () => {
    if (connectionMode === 'backend' && token && token !== 'mock-token') {
      const res = await BackendApi.muteBuzzer(backendUrl, token);
      setSensors(res.sensors);
    } else {
      setSensors((prev) => ({ ...prev, buzzerMuted: true }));
    }
    appendLocalEvent('MUTE', 'APP', 'Tắt còi cảnh báo (vẫn giữ trạng thái báo động)');
    showToast('Đã tắt còi báo động — Trạng thái cảnh báo vẫn giữ cho đến khi an toàn', 'info');
  }, [appendLocalEvent, backendUrl, connectionMode, showToast, token]);

  const unmuteBuzzer = useCallback(async () => {
    if (connectionMode === 'backend' && token && token !== 'mock-token') {
      const res = await BackendApi.unmuteBuzzer(backendUrl, token);
      setSensors(res.sensors);
    } else {
      setSensors((prev) => ({ ...prev, buzzerMuted: false }));
    }
    appendLocalEvent('UNMUTE', 'APP', 'Đã bật lại còi cảnh báo');
    showToast('Đã bật lại còi cảnh báo', 'info');
  }, [appendLocalEvent, backendUrl, connectionMode, showToast, token]);

  const resolveFireAlert = useCallback(async () => {
    if (connectionMode === 'backend' && token && token !== 'mock-token') {
      const res = await BackendApi.resolveFire(backendUrl, token);
      setSensors(res.sensors);
      setAlerts(res.alerts);
      if (Array.isArray(res.eventLog)) setEventLog(res.eventLog);
      showToast('Đã tắt còi và đưa hệ thống về AN TOÀN', 'success');
      return;
    }

    if (connectionMode === 'esp8266_direct') {
      await Esp8266DirectApi.resolveAlert(esp8266Url).catch(() => {});
    }

    const now = new Date().toISOString();
    setSensors((prev) => ({
      ...prev,
      temperature: 27.6,
      humidity: 58.2,
      gasLevel: 18,
      smokeLevel: 12,
      flameDetected: false,
      alarmState: 'SAFE',
      fireAlertActive: false,
      buzzerMuted: false,
      sensorFault: false,
      sensorFaultDetail: '',
      updatedAt: now,
    }));
    setAlerts((prev) =>
      prev.map((a) => (a.resolved ? a : { ...a, resolved: true, resolvedAt: now })),
    );
    appendLocalEvent('SAFE', 'SYSTEM', 'Hệ thống trở về AN TOÀN');
    showToast('Hệ thống đã an toàn', 'success');
  }, [appendLocalEvent, backendUrl, connectionMode, esp8266Url, showToast, token]);

  const configureConnection = useCallback(
    async (mode: ConnectionMode, nextBackendUrl: string, nextEspUrl: string) => {
      const cleanBackend = nextBackendUrl.trim().replace(/\/+$/, '') || getDefaultBackendUrl();
      const cleanEsp = nextEspUrl.trim().replace(/\/+$/, '') || DEFAULT_ESP8266_URL;

      let message = 'Đã lưu chế độ giả lập Offline.';
      if (mode === 'backend') {
        await BackendApi.health(cleanBackend);
        message = `Kết nối Python Backend thành công (${cleanBackend})`;
      } else if (mode === 'esp8266_direct') {
        const status = await Esp8266DirectApi.getStatus(cleanEsp);
        message = `Kết nối ESP8266 thành công (${status.temperature}°C, ${status.humidity}%)`;
      }

      setConnectionMode(mode);
      setBackendUrl(cleanBackend);
      setEsp8266Url(cleanEsp);

      await Promise.all([
        AsyncStorage.setItem(STORAGE_KEYS.MODE, mode),
        AsyncStorage.setItem(STORAGE_KEYS.BACKEND_URL, cleanBackend),
        AsyncStorage.setItem(STORAGE_KEYS.ESP_URL, cleanEsp),
      ]);

      showToast(message, 'success');
      return message;
    },
    [showToast],
  );

  const setLanguage = useCallback(async (lang: 'vi' | 'en') => {
    setLanguageState(lang);
    await i18n.changeLanguage(lang);
    await AsyncStorage.setItem(STORAGE_KEYS.LANG, lang);
  }, []);

  const setDarkMode = useCallback(async (enabled: boolean) => {
    setDarkModeState(enabled);
    await AsyncStorage.setItem(STORAGE_KEYS.DARK, String(enabled));
  }, []);

  const updateHardware = useCallback(
    async (patch: Partial<HardwareProfile> & { regenerateToken?: boolean }) => {
      if (connectionMode === 'backend' && token && token !== 'mock-token') {
        const res = await BackendApi.updateHardware(backendUrl, token, patch);
        setHardware(res.hardware);
        showToast('Đã cập nhật cấu hình phần cứng ESP8266', 'success');
        return res.hardware;
      }
      const next: HardwareProfile = {
        ...hardware,
        ...patch,
        authToken: patch.regenerateToken
          ? `sh_${Math.random().toString(36).slice(2, 12)}`
          : patch.authToken || hardware.authToken,
      };
      setHardware(next);
      showToast('Đã cập nhật cấu hình phần cứng ESP8266', 'success');
      return next;
    },
    [backendUrl, connectionMode, hardware, showToast, token],
  );

  const addWidget = useCallback(
    async (payload: Omit<DashboardWidget, 'id'>) => {
      if (connectionMode === 'backend' && token && token !== 'mock-token') {
        const res = await BackendApi.createWidget(backendUrl, token, payload);
        setWidgets((prev) =>
          prev.some((w) => w.id === res.widget.id) ? prev : [...prev, res.widget],
        );
        showToast(`Đã thêm Widget "${res.widget.title}"`, 'success');
        return res.widget;
      }
      const created: DashboardWidget = { ...payload, id: `w-${Date.now()}` };
      setWidgets((prev) => [...prev, created]);
      showToast(`Đã thêm Widget "${created.title}"`, 'success');
      return created;
    },
    [backendUrl, connectionMode, showToast, token],
  );

  const updateWidget = useCallback(
    async (widgetId: string, patch: Partial<Omit<DashboardWidget, 'id'>>) => {
      if (connectionMode === 'backend' && token && token !== 'mock-token') {
        const res = await BackendApi.updateWidget(backendUrl, token, widgetId, patch);
        setWidgets((prev) => prev.map((w) => (w.id === widgetId ? res.widget : w)));
        showToast('Đã cập nhật Widget', 'success');
        return;
      }
      setWidgets((prev) => prev.map((w) => (w.id === widgetId ? { ...w, ...patch } : w)));
      showToast('Đã cập nhật Widget', 'success');
    },
    [backendUrl, connectionMode, showToast, token],
  );

  const moveWidget = useCallback(
    async (widgetId: string, direction: 'up' | 'down') => {
      if (connectionMode === 'backend' && token && token !== 'mock-token') {
        const res = await BackendApi.moveWidget(backendUrl, token, widgetId, direction);
        setWidgets(res.widgets);
        return;
      }
      setWidgets((prev) => {
        const idx = prev.findIndex((w) => w.id === widgetId);
        if (idx < 0) return prev;
        const target = direction === 'up' ? idx - 1 : idx + 1;
        if (target < 0 || target >= prev.length) return prev;
        const copy = [...prev];
        [copy[idx], copy[target]] = [copy[target], copy[idx]];
        return copy;
      });
    },
    [backendUrl, connectionMode, token],
  );

  const removeWidget = useCallback(
    async (widgetId: string) => {
      if (connectionMode === 'backend' && token && token !== 'mock-token') {
        await BackendApi.deleteWidget(backendUrl, token, widgetId);
      }
      setWidgets((prev) => prev.filter((w) => w.id !== widgetId));
      showToast('Đã xóa Widget khỏi bảng điều khiển', 'info');
    },
    [backendUrl, connectionMode, showToast, token],
  );

  const addRule = useCallback(
    async (payload: Omit<AutomationRule, 'id'>) => {
      if (connectionMode === 'backend' && token && token !== 'mock-token') {
        const res = await BackendApi.createRule(backendUrl, token, payload);
        setAutomationRules((prev) =>
          prev.some((r) => r.id === res.rule.id) ? prev : [...prev, res.rule],
        );
        showToast(`Đã thêm quy tắc "${res.rule.name}"`, 'success');
        return res.rule;
      }
      const created: AutomationRule = { ...payload, id: `rule-${Date.now()}` };
      setAutomationRules((prev) => [...prev, created]);
      showToast(`Đã thêm quy tắc "${created.name}"`, 'success');
      return created;
    },
    [backendUrl, connectionMode, showToast, token],
  );

  const updateRule = useCallback(
    async (ruleId: string, patch: Partial<Omit<AutomationRule, 'id'>>) => {
      if (connectionMode === 'backend' && token && token !== 'mock-token') {
        const res = await BackendApi.updateRule(backendUrl, token, ruleId, patch);
        setAutomationRules((prev) => prev.map((r) => (r.id === ruleId ? res.rule : r)));
        return;
      }
      setAutomationRules((prev) => prev.map((r) => (r.id === ruleId ? { ...r, ...patch } : r)));
    },
    [backendUrl, connectionMode, token],
  );

  const removeRule = useCallback(
    async (ruleId: string) => {
      if (connectionMode === 'backend' && token && token !== 'mock-token') {
        await BackendApi.deleteRule(backendUrl, token, ruleId);
      }
      setAutomationRules((prev) => prev.filter((r) => r.id !== ruleId));
      showToast('Đã xóa quy tắc tự động', 'info');
    },
    [backendUrl, connectionMode, showToast, token],
  );

  const lastSeenMs = sensors.lastHardwareSeenAt
    ? new Date(sensors.lastHardwareSeenAt).getTime()
    : new Date(sensors.updatedAt).getTime();
  const offlineTimeoutMs = (hardware.offlineTimeoutSec ?? 60) * 1000;
  const isKitOffline =
    Number.isFinite(lastSeenMs) && nowTick - lastSeenMs > offlineTimeoutMs;

  const value: SmartHomeContextValue = {
    hydrated,
    user,
    token,
    connectionMode,
    backendUrl,
    esp8266Url,
    wsConnected,
    language,
    darkMode,
    devices,
    doorLock,
    sensors,
    telemetryHistory,
    alerts,
    eventLog,
    isKitOffline,
    hardware,
    widgets,
    automationRules,
    toast,
    expoPushToken,
    pushPermissionGranted,
    showToast,
    registerDevicePushNotifications,
    login,
    register,
    logout,
    updateProfile,
    toggleDevice,
    updateDeviceLevel,
    addDevice,
    configureDevice,
    applyScene: async (scene: 'home' | 'away' | 'night') => {
      const updates = devices.map((d) => {
        if (scene === 'away') {
          return { id: d.id, isOn: false };
        }
        if (scene === 'night') {
          const keepOn = d.room === 'bedroom' && (d.type === 'ac' || d.type === 'fan');
          return { id: d.id, isOn: keepOn };
        }
        const turnOn = d.id === 'dev-light-1' || (d.room === 'living_room' && d.type === 'light');
        return { id: d.id, isOn: turnOn };
      });
      await Promise.all(updates.map((u) => toggleDevice(u.id, u.isOn)));
      if (scene === 'away' || scene === 'night') {
        await toggleDoorLock(true).catch(() => {});
      }
      showToast(
        scene === 'away'
          ? 'Ngữ cảnh Ra ngoài: Đã tắt đèn & khóa cửa'
          : scene === 'night'
            ? 'Ngữ cảnh Ngủ đêm: Đã tắt đèn 1 & khóa cửa'
            : 'Ngữ cảnh Về nhà: Đã bật Đèn 1',
        'success',
      );
    },
    removeDevice,
    toggleDoorLock,
    changeDoorPin,
    resolveFireAlert,
    muteBuzzer,
    unmuteBuzzer,
    refreshSnapshot,
    configureConnection,
    updateHardware,
    addWidget,
    updateWidget,
    moveWidget,
    removeWidget,
    addRule,
    updateRule,
    removeRule,
    setLanguage,
    setDarkMode,
  };

  return <SmartHomeContext.Provider value={value}>{children}</SmartHomeContext.Provider>;
}

export function useSmartHome(): SmartHomeContextValue {
  const ctx = useContext(SmartHomeContext);
  if (!ctx) {
    throw new Error('useSmartHome must be used inside SmartHomeProvider');
  }
  return ctx;
}
