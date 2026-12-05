import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useSmartHome } from '@/src/store/SmartHomeContext';
import { useColors } from '@/src/hooks/useColors';

export function FireAlertBanner() {
  const { sensors, isKitOffline, muteBuzzer, resolveFireAlert } = useSmartHome();
  const colors = useColors();
  const router = useRouter();
  const { t } = useTranslation();

  const hasWarmup = (sensors.warmupRemainingSec ?? 0) > 0;
  const hasFault = Boolean(sensors.sensorFault) || sensors.alarmState === 'FAULT';
  const hasAlarm = Boolean(sensors.fireAlertActive);
  const suppressRemainMin =
    sensors.alertSuppressedUntil && sensors.alertSuppressedUntil * 1000 > Date.now()
      ? Math.max(1, Math.ceil((sensors.alertSuppressedUntil * 1000 - Date.now()) / 60000))
      : 0;

  if (!isKitOffline && !hasAlarm && !hasFault && !hasWarmup && suppressRemainMin <= 0) return null;

  return (
    <View style={{ gap: 8, marginBottom: 12 }}>
      {suppressRemainMin > 0 && !hasAlarm && (
        <View style={[styles.banner, { backgroundColor: '#0F766E', marginBottom: 0 }]}>
          <View style={styles.left}>
            <View style={styles.iconBox}>
              <Ionicons name="notifications-off-outline" size={20} color="#0F766E" />
            </View>
            <View style={styles.textCol}>
              <Text style={styles.title}>ĐÃ ĐẶT VỀ AN TOÀN (CÒN {suppressRemainMin} PHÚT)</Text>
              <Text style={styles.subtitle}>
                Đang tạm tắt tất cả thông báo & báo động dù cảm biến còn vượt ngưỡng.
              </Text>
            </View>
          </View>
        </View>
      )}
      {isKitOffline && (
        <View style={[styles.banner, { backgroundColor: '#B45309', marginBottom: 0 }]}>
          <View style={styles.left}>
            <View style={styles.iconBox}>
              <Ionicons name="cloud-offline-outline" size={20} color="#B45309" />
            </View>
            <View style={styles.textCol}>
              <Text style={styles.title}>MẤT KẾT NỐI THIẾT BỊ (&gt; 60s)</Text>
              <Text style={styles.subtitle}>
                Cửa, đèn & cảnh báo tại chỗ vẫn hoạt động độc lập.
              </Text>
            </View>
          </View>
        </View>
      )}

      {hasFault && (
        <View style={[styles.banner, { backgroundColor: '#D97706', marginBottom: 0 }]}>
          <TouchableOpacity
            style={styles.left}
            activeOpacity={0.85}
            onPress={() => router.push('/(tabs)/alerts')}
          >
            <View style={styles.iconBox}>
              <Ionicons name="warning" size={20} color="#D97706" />
            </View>
            <View style={styles.textCol}>
              <Text style={styles.title}>CẢNH BÁO LỖI CẢM BIẾN</Text>
              <Text style={styles.subtitle} numberOfLines={2}>
                {sensors.sensorFaultDetail || 'Mất tín hiệu cảm biến hoặc giá trị ngoài dải.'}
              </Text>
            </View>
          </TouchableOpacity>
        </View>
      )}

      {hasWarmup && (
        <View style={[styles.banner, { backgroundColor: '#0284C7', marginBottom: 0 }]}>
          <View style={styles.left}>
            <View style={styles.iconBox}>
              <Ionicons name="hourglass-outline" size={20} color="#0284C7" />
            </View>
            <View style={styles.textCol}>
              <Text style={styles.title}>
                CẢM BIẾN ĐANG KHỞI ĐỘNG ({sensors.warmupRemainingSec}s)
              </Text>
              <Text style={styles.subtitle}>Chưa xét ngưỡng khí gas/khói trong 3 phút đầu.</Text>
            </View>
          </View>
        </View>
      )}

      {hasAlarm && (
        <View style={[styles.banner, { backgroundColor: colors.error, marginBottom: 0 }]}>
          <TouchableOpacity
            style={styles.left}
            activeOpacity={0.85}
            onPress={() => router.push('/(tabs)/alerts')}
          >
            <View style={styles.iconBox}>
              <Ionicons name="flame" size={22} color={colors.error} />
            </View>
            <View style={styles.textCol}>
              <Text style={styles.title}>
                {sensors.alarmState === 'ALARM_GAS'
                  ? 'BÁO ĐỘNG RÒ RỈ KHÍ GAS!'
                  : t('alerts.dangerTitle')}
              </Text>
              <Text style={styles.subtitle} numberOfLines={2}>
                {sensors.temperature.toFixed(1)}°C • Khói {sensors.smokeLevel} ppm • Gas{' '}
                {sensors.gasLevel} ppm
              </Text>
            </View>
          </TouchableOpacity>

          <View style={{ gap: 6 }}>
            {!sensors.buzzerMuted && (
              <TouchableOpacity
                style={styles.resolveBtn}
                onPress={() => muteBuzzer().catch(() => {})}
                activeOpacity={0.8}
              >
                <Text style={[styles.resolveText, { color: colors.error }]}>Tắt còi (MUTE)</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity
              style={[styles.resolveBtn, { backgroundColor: '#FEE2E2' }]}
              onPress={() => resolveFireAlert().catch(() => {})}
              activeOpacity={0.8}
            >
              <Text style={[styles.resolveText, { color: '#991B1B' }]}>Về an toàn</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    borderRadius: 18,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
    shadowColor: '#EF4444',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 5,
  },
  left: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: 10,
    marginRight: 8,
  },
  iconBox: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  textCol: {
    flex: 1,
  },
  title: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  subtitle: {
    color: '#FEE2E2',
    fontSize: 11,
    marginTop: 2,
  },
  resolveBtn: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
  },
  resolveText: {
    fontSize: 12,
    fontWeight: '700',
  },
});
