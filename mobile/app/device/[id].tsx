import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import Svg, { Circle } from 'react-native-svg';
import { useColors } from '@/src/hooks/useColors';
import { useSmartHome } from '@/src/store/SmartHomeContext';
import { AddDeviceModal } from '@/src/shared/components/AddDeviceModal';
import { ConfirmDeleteModal } from '@/src/shared/components/ConfirmDeleteModal';
import { Toggle } from '@/src/shared/components/Toggle';

export default function DeviceDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { t } = useTranslation();
  const colors = useColors();
  const { devices, toggleDevice, updateDeviceLevel, removeDevice, showToast } = useSmartHome();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [setupOpen, setSetupOpen] = useState(false);

  const device = devices.find((d) => d.id === id);

  if (!device) {
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
        <View style={styles.center}>
          <Text style={[styles.notFound, { color: colors.textDark }]}>Không tìm thấy thiết bị</Text>
          <TouchableOpacity
            style={[styles.backPill, { backgroundColor: colors.primary }]}
            onPress={() => router.back()}
          >
            <Text style={{ color: '#FFFFFF', fontWeight: '700' }}>Quay lại</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  const maxLevel = device.type === 'ac' ? 30 : device.type === 'fan' ? 3 : 100;
  const minLevel = device.type === 'ac' ? 16 : device.type === 'fan' ? 1 : 0;
  const currentLevel = device.level ?? (device.isOn ? maxLevel : minLevel);
  const ratio = Math.max(0, Math.min(1, (currentLevel - minLevel) / Math.max(1, maxLevel - minLevel)));

  const radius = 82;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - ratio);

  const presets =
    device.type === 'ac'
      ? [20, 24, 26, 28]
      : device.type === 'fan'
        ? [1, 2, 3]
        : [25, 50, 75, 100];

  const levelUnit = device.type === 'ac' ? '°C' : device.type === 'fan' ? '' : '%';
  const levelTitle =
    device.type === 'ac'
      ? t('device.targetTemp')
      : device.type === 'fan'
        ? t('device.fanSpeed')
        : t('device.brightness');

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={styles.content}>
        {/* Top bar */}
        <View style={styles.topBar}>
          <TouchableOpacity
            onPress={() => router.back()}
            style={[styles.backBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
          >
            <Ionicons name="arrow-back" size={20} color={colors.textDark} />
          </TouchableOpacity>
          <View style={{ alignItems: 'center' }}>
            <Text style={[styles.title, { color: colors.textDark }]}>{device.name}</Text>
            <Text style={[styles.subtitle, { color: colors.textMuted }]}>
              {t(`rooms.${device.room}`)}
            </Text>
          </View>
          <TouchableOpacity
            onPress={() => setConfirmOpen(true)}
            style={[styles.backBtn, { backgroundColor: colors.errorBg, borderColor: colors.error + '44' }]}
          >
            <Ionicons name="trash-outline" size={19} color={colors.error} />
          </TouchableOpacity>
        </View>

        {/* Power Switch Card */}
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={styles.powerRow}>
            <View style={styles.powerLeft}>
              <View style={[styles.iconBox, { backgroundColor: colors.primaryLight }]}>
                <Ionicons name="power" size={22} color={colors.primary} />
              </View>
              <View>
                <Text style={[styles.powerLabel, { color: colors.textDark }]}>
                  {t('device.power')} : {device.isOn ? t('device.on') : t('device.off')}
                </Text>
                <Text style={[styles.powerSub, { color: colors.textMuted }]}>
                  {t(`rooms.${device.room}`)}
                </Text>
              </View>
            </View>
            <Toggle checked={device.isOn} onChange={(val) => toggleDevice(device.id, val)} />
          </View>
        </View>

        {/* Oklahome Circular Dial Card */}
        {typeof device.level === 'number' && (
          <View
            style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}
          >
            <View style={styles.dialContainer}>
              <Svg width={200} height={200} viewBox="0 0 200 200">
                <Circle
                  cx="100"
                  cy="100"
                  r={radius}
                  stroke={colors.border}
                  strokeWidth={16}
                  fill="none"
                />
                <Circle
                  cx="100"
                  cy="100"
                  r={radius}
                  stroke={device.isOn ? colors.primary : colors.textMuted}
                  strokeWidth={16}
                  fill="none"
                  strokeDasharray={`${circumference} ${circumference}`}
                  strokeDashoffset={strokeDashoffset}
                  strokeLinecap="round"
                  rotation="-90"
                  origin="100, 100"
                />
              </Svg>
              <View style={styles.dialCenter}>
                <Text style={[styles.dialValue, { color: colors.textDark }]}>
                  {device.type === 'fan' ? `Mức ${currentLevel}` : `${currentLevel}${levelUnit}`}
                </Text>
                <Text style={[styles.dialLabel, { color: colors.textMuted }]}>{levelTitle}</Text>
              </View>
            </View>

            <View style={styles.stepRow}>
              <TouchableOpacity
                style={[styles.stepBtn, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}
                onPress={() =>
                  updateDeviceLevel(
                    device.id,
                    Math.max(minLevel, currentLevel - (device.type === 'light' ? 10 : 1)),
                  )
                }
              >
                <Ionicons name="remove" size={20} color={colors.textDark} />
              </TouchableOpacity>

              <View style={styles.presetsRow}>
                {presets.map((val) => {
                  const active = currentLevel === val;
                  return (
                    <TouchableOpacity
                      key={val}
                      onPress={() => updateDeviceLevel(device.id, val)}
                      style={[
                        styles.presetChip,
                        {
                          backgroundColor: active ? colors.primary : colors.surfaceAlt,
                          borderColor: active ? colors.primary : colors.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.presetText,
                          { color: active ? '#FFFFFF' : colors.textDark },
                        ]}
                      >
                        {val}
                        {levelUnit}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <TouchableOpacity
                style={[styles.stepBtn, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}
                onPress={() =>
                  updateDeviceLevel(
                    device.id,
                    Math.min(maxLevel, currentLevel + (device.type === 'light' ? 10 : 1)),
                  )
                }
              >
                <Ionicons name="add" size={20} color={colors.textDark} />
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* Detail Consumption & ESP8266 Pin Card */}
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[styles.sectionTitle, { color: colors.textDark }]}>Chi tiết kỹ thuật</Text>
          <View style={styles.detailRow}>
            <Text style={[styles.detailKey, { color: colors.textMuted }]}>
              {t('device.powerUsage')}
            </Text>
            <Text style={[styles.detailVal, { color: colors.textDark }]}>
              {device.isOn ? `${device.powerWatts} W` : '0 W'}
            </Text>
          </View>
          <View style={styles.detailRow}>
            <Text style={[styles.detailKey, { color: colors.textMuted }]}>
              {t('device.todayUsage')}
            </Text>
            <Text style={[styles.detailVal, { color: colors.textDark }]}>
              {device.todayKwh.toFixed(2)} kWh
            </Text>
          </View>
          <View style={styles.detailRow}>
            <Text style={[styles.detailKey, { color: colors.textMuted }]}>
              {t('device.gpioPin')}
            </Text>
            <Text style={[styles.detailVal, { color: colors.primary }]}>
              {device.gpioPin || 'Chưa gán'}
            </Text>
          </View>
          <View style={styles.detailRow}>
            <Text style={[styles.detailKey, { color: colors.textMuted }]}>
              Tự động hóa an toàn
            </Text>
            <Text style={[styles.detailVal, { color: colors.textDark }]}>
              {device.autoRule?.enabled
                ? device.autoRule.turnOffOnFire
                  ? 'Tự ngắt khi cháy'
                  : 'Đang bật'
                : 'Chưa bật'}
            </Text>
          </View>
        </View>

        <TouchableOpacity
          style={[styles.setupBtn, { backgroundColor: colors.primary }]}
          onPress={() => setSetupOpen(true)}
        >
          <Ionicons name="options-outline" size={18} color="#FFFFFF" />
          <Text style={[styles.deleteBtnText, { color: '#FFFFFF' }]}>
            Thiết lập cấu hình thiết bị
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.deleteBtn, { backgroundColor: colors.errorBg }]}
          onPress={() => setConfirmOpen(true)}
        >
          <Ionicons name="trash-outline" size={18} color={colors.error} />
          <Text style={[styles.deleteBtnText, { color: colors.error }]}>
            {t('device.deleteBtn')}
          </Text>
        </TouchableOpacity>
      </ScrollView>

      <AddDeviceModal
        visible={setupOpen}
        editingDevice={device}
        onClose={() => setSetupOpen(false)}
      />

      <ConfirmDeleteModal
        visible={confirmOpen}
        deviceName={device.name}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={() => {
          setConfirmOpen(false);
          removeDevice(device.id)
            .then(() => router.back())
            .catch((err) => {
              showToast(err instanceof Error ? err.message : 'Không thể xóa thiết bị', 'error');
            });
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  notFound: { fontSize: 16, fontWeight: '700' },
  backPill: { paddingHorizontal: 18, paddingVertical: 10, borderRadius: 12 },
  content: { padding: 18, paddingBottom: 32 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 18,
  },
  backBtn: {
    width: 42,
    height: 42,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontSize: 17, fontWeight: '800' },
  subtitle: { fontSize: 12, marginTop: 2 },
  card: {
    borderRadius: 22,
    padding: 18,
    borderWidth: 1,
    marginBottom: 14,
  },
  powerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  powerLeft: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  iconBox: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  powerLabel: { fontSize: 15, fontWeight: '700' },
  powerSub: { fontSize: 12, marginTop: 2 },
  dialContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 8,
  },
  dialCenter: {
    position: 'absolute',
    alignItems: 'center',
  },
  dialValue: { fontSize: 28, fontWeight: '800' },
  dialLabel: { fontSize: 12, marginTop: 2 },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
    gap: 8,
  },
  stepBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  presetsRow: {
    flexDirection: 'row',
    gap: 6,
    flexWrap: 'wrap',
    justifyContent: 'center',
    flex: 1,
  },
  presetChip: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
  },
  presetText: { fontSize: 12, fontWeight: '700' },
  sectionTitle: { fontSize: 15, fontWeight: '800', marginBottom: 12 },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 8,
  },
  detailKey: { fontSize: 13 },
  detailVal: { fontSize: 14, fontWeight: '700' },
  deleteBtn: {
    height: 48,
    borderRadius: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 8,
  },
  setupBtn: {
    height: 48,
    borderRadius: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 4,
  },
  deleteBtnText: { fontSize: 15, fontWeight: '700' },
});
