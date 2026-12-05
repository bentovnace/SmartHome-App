import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { NativeModules, Platform, Vibration } from 'react-native';

export const FIRE_ALERT_CHANNEL_ID = 'fire-alerts-v2';
const FIRE_VIBRATION_PATTERN = [0, 600, 250, 600, 250, 600];

let handlerConfigured = false;

export function configureForegroundNotifications(): void {
  if (handlerConfigured || Platform.OS === 'web') return;
  handlerConfigured = true;
  try {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: true,
      }),
    });
  } catch {
    // Ignore in unsupported environments (e.g., Jest / headless)
  }
}

export async function setupAndroidFireChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;
  try {
    await Notifications.setNotificationChannelAsync(FIRE_ALERT_CHANNEL_ID, {
      name: 'Cảnh báo cháy khẩn cấp',
      importance: Notifications.AndroidImportance.MAX,
      enableVibrate: true,
      enableLights: true,
      vibrationPattern: FIRE_VIBRATION_PATTERN,
      lightColor: '#EF4444',
      sound: 'default',
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
      audioAttributes: {
        usage: Notifications.AndroidAudioUsage.ALARM,
        contentType: Notifications.AndroidAudioContentType.SONIFICATION,
      },
      bypassDnd: true,
    });
  } catch {
    // Ignore channel setup errors on unsupported runtimes
  }
}

export function startFireAlarmFeedback(): void {
  if (Platform.OS === 'web') return;
  try {
    Vibration.vibrate(FIRE_VIBRATION_PATTERN, true);
  } catch {
    // Ignore vibration errors
  }
  try {
    (NativeModules.AlarmSound as { startAlarm?: () => void } | undefined)?.startAlarm?.();
  } catch {
    // Ignore native audio errors
  }
}

export function stopFireAlarmFeedback(): void {
  if (Platform.OS === 'web') return;
  try {
    Vibration.cancel();
  } catch {
    // Ignore vibration cancel errors
  }
  try {
    (NativeModules.AlarmSound as { stopAlarm?: () => void } | undefined)?.stopAlarm?.();
  } catch {
    // Ignore native audio stop errors
  }
}

export async function registerForPushNotificationsAsync(): Promise<{
  token: string | null;
  granted: boolean;
}> {
  if (Platform.OS === 'web') {
    return { token: null, granted: false };
  }

  try {
    await setupAndroidFireChannel();
    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;
    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }
    if (finalStatus !== 'granted') {
      return { token: null, granted: false };
    }

    const projectId =
      Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
    const response = await Notifications.getExpoPushTokenAsync(
      projectId ? { projectId } : undefined,
    );
    return { token: response.data || null, granted: true };
  } catch {
    return { token: null, granted: true };
  }
}

export async function presentLocalFireNotification(
  title: string,
  body: string,
  data?: Record<string, unknown>,
): Promise<void> {
  if (Platform.OS === 'web') {
    if (
      typeof window !== 'undefined' &&
      'Notification' in window &&
      window.Notification.permission === 'granted'
    ) {
      try {
        new window.Notification(title, { body });
      } catch {
        // Ignore browser notification errors
      }
    }
    return;
  }

  try {
    await setupAndroidFireChannel();
    await Notifications.scheduleNotificationAsync({
      content: {
        title,
        body,
        sound: 'default',
        vibrate: FIRE_VIBRATION_PATTERN,
        priority: Notifications.AndroidNotificationPriority.MAX,
        data: data ?? { type: 'fire_alert' },
      },
      trigger: Platform.OS === 'android' ? { channelId: FIRE_ALERT_CHANNEL_ID } : null,
    });
  } catch {
    // Ignore local notification errors
  }
}
