import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { useColors } from '@/src/hooks/useColors';
import { useSmartHome } from '@/src/store/SmartHomeContext';
import { Toggle } from '@/src/shared/components/Toggle';
import type { DeviceType, RoomKey, SmartDevice } from '@/src/types/smarthome';

const ROOM_OPTIONS: Exclude<RoomKey, 'all'>[] = [
  'living_room',
  'bedroom',
  'kitchen',
  'bathroom',
  'entrance',
];

const TYPE_OPTIONS: { type: DeviceType; icon: keyof typeof Ionicons.glyphMap }[] = [
  { type: 'light', icon: 'bulb-outline' },
  { type: 'ac', icon: 'snow-outline' },
  { type: 'fan', icon: 'aperture-outline' },
  { type: 'plug', icon: 'flash-outline' },
  { type: 'speaker', icon: 'volume-medium-outline' },
];

const GPIO_PRESETS = ['PD2 (IN1)', 'PF11 (IN2)', 'PD6 (IN3)', 'PF8', 'D1', 'D2', 'D5'];

interface AddDeviceModalProps {
  visible: boolean;
  defaultRoom?: RoomKey;
  editingDevice?: SmartDevice | null;
  onClose: () => void;
}

export function AddDeviceModal({
  visible,
  defaultRoom,
  editingDevice,
  onClose,
}: AddDeviceModalProps) {
  const { t } = useTranslation();
  const colors = useColors();
  const { addDevice, configureDevice, showToast } = useSmartHome();

  const isEditing = Boolean(editingDevice);

  const [name, setName] = useState('');
  const [room, setRoom] = useState<Exclude<RoomKey, 'all'>>('living_room');
  const [deviceType, setDeviceType] = useState<DeviceType>('light');
  const [gpioPin, setGpioPin] = useState('');
  const [wattsText, setWattsText] = useState('');
  const [autoEnabled, setAutoEnabled] = useState(false);
  const [turnOffOnFire, setTurnOffOnFire] = useState(true);
  const [triggerTempText, setTriggerTempText] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!visible) return;
    if (editingDevice) {
      setName(editingDevice.name);
      setRoom(editingDevice.room);
      setDeviceType(editingDevice.type);
      setGpioPin(editingDevice.gpioPin || '');
      setWattsText(String(editingDevice.powerWatts));
      setAutoEnabled(Boolean(editingDevice.autoRule?.enabled));
      setTurnOffOnFire(editingDevice.autoRule?.turnOffOnFire ?? true);
      setTriggerTempText(
        editingDevice.autoRule?.triggerTempHigh
          ? String(editingDevice.autoRule.triggerTempHigh)
          : '',
      );
    } else {
      setName('');
      setRoom(defaultRoom && defaultRoom !== 'all' ? defaultRoom : 'living_room');
      setDeviceType('light');
      setGpioPin('');
      setWattsText('');
      setAutoEnabled(false);
      setTurnOffOnFire(true);
      setTriggerTempText('');
    }
  }, [defaultRoom, editingDevice, visible]);

  const handleSave = async () => {
    if (!name.trim()) {
      showToast('Vui lòng nhập tên thiết bị.', 'error');
      return;
    }
    const parsedWatts = wattsText.trim() ? Number(wattsText.trim()) : undefined;
    if (wattsText.trim() && (Number.isNaN(parsedWatts) || (parsedWatts ?? 0) <= 0)) {
      showToast('Công suất (W) phải là số dương.', 'error');
      return;
    }

    const parsedTriggerTemp = triggerTempText.trim() ? Number(triggerTempText.trim()) : null;
    if (triggerTempText.trim() && Number.isNaN(parsedTriggerTemp ?? NaN)) {
      showToast('Ngưỡng nhiệt độ không hợp lệ.', 'error');
      return;
    }

    const autoRule = {
      enabled: autoEnabled,
      turnOffOnFire,
      triggerTempHigh: parsedTriggerTemp,
    };

    setSaving(true);
    try {
      if (editingDevice) {
        await configureDevice(editingDevice.id, {
          name: name.trim(),
          room,
          type: deviceType,
          gpioPin: gpioPin.trim(),
          powerWatts: parsedWatts,
          autoRule,
        });
      } else {
        await addDevice({
          name: name.trim(),
          room,
          type: deviceType,
          gpioPin: gpioPin.trim() || undefined,
          powerWatts: parsedWatts,
          autoRule,
        });
      }
      onClose();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Không thể lưu thiết bị', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={[styles.backdrop, { backgroundColor: colors.overlay }]}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={styles.header}>
            <View style={styles.headerLeft}>
              <View style={[styles.headerBadge, { backgroundColor: colors.primaryLight }]}>
                <Ionicons
                  name={isEditing ? 'options-outline' : 'add-circle-outline'}
                  size={20}
                  color={colors.primary}
                />
              </View>
              <Text style={[styles.title, { color: colors.textDark }]}>
                {isEditing ? 'Thiết lập thiết bị' : t('device.addTitle')}
              </Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={22} color={colors.textMuted} />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
            <View style={styles.field}>
              <Text style={[styles.label, { color: colors.textMuted }]}>
                {t('device.deviceName')}
              </Text>
              <TextInput
                style={[
                  styles.input,
                  {
                    borderColor: colors.border,
                    backgroundColor: colors.surfaceAlt,
                    color: colors.textDark,
                  },
                ]}
                value={name}
                onChangeText={setName}
                placeholder={t('device.deviceNamePlaceholder')}
                placeholderTextColor={colors.textMuted}
              />
            </View>

            <View style={styles.field}>
              <Text style={[styles.label, { color: colors.textMuted }]}>{t('device.room')}</Text>
              <View style={styles.chipsWrap}>
                {ROOM_OPTIONS.map((r) => {
                  const active = room === r;
                  return (
                    <TouchableOpacity
                      key={r}
                      onPress={() => setRoom(r)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? colors.primary : colors.surfaceAlt,
                          borderColor: active ? colors.primary : colors.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          { color: active ? '#FFFFFF' : colors.textDark },
                        ]}
                      >
                        {t(`rooms.${r}`)}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            <View style={styles.field}>
              <Text style={[styles.label, { color: colors.textMuted }]}>{t('device.type')}</Text>
              <View style={styles.chipsWrap}>
                {TYPE_OPTIONS.map((opt) => {
                  const active = deviceType === opt.type;
                  return (
                    <TouchableOpacity
                      key={opt.type}
                      onPress={() => setDeviceType(opt.type)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? colors.primary : colors.surfaceAlt,
                          borderColor: active ? colors.primary : colors.border,
                        },
                      ]}
                    >
                      <Ionicons
                        name={opt.icon}
                        size={15}
                        color={active ? '#FFFFFF' : colors.textDark}
                      />
                      <Text
                        style={[
                          styles.chipText,
                          { color: active ? '#FFFFFF' : colors.textDark },
                        ]}
                      >
                        {t(`device.types.${opt.type}`)}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            <View style={styles.field}>
              <Text style={[styles.label, { color: colors.textMuted }]}>
                {t('device.gpioOptional')}
              </Text>
              <View style={styles.chipsWrap}>
                {GPIO_PRESETS.map((pin) => {
                  const active = gpioPin.toUpperCase() === pin;
                  return (
                    <TouchableOpacity
                      key={pin}
                      onPress={() => setGpioPin(active ? '' : pin)}
                      style={[
                        styles.pinChip,
                        {
                          backgroundColor: active ? colors.navy : colors.surfaceAlt,
                          borderColor: active ? colors.navy : colors.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          { color: active ? '#FFFFFF' : colors.textDark },
                        ]}
                      >
                        {pin}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            <View style={styles.field}>
              <Text style={[styles.label, { color: colors.textMuted }]}>
                {t('device.wattsOptional')}
              </Text>
              <TextInput
                style={[
                  styles.input,
                  {
                    borderColor: colors.border,
                    backgroundColor: colors.surfaceAlt,
                    color: colors.textDark,
                  },
                ]}
                value={wattsText}
                onChangeText={setWattsText}
                keyboardType="number-pad"
                placeholder="20"
                placeholderTextColor={colors.textMuted}
              />
            </View>

            {/* Device Automation & Fire Safety Setup */}
            <View
              style={[
                styles.ruleBox,
                { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
              ]}
            >
              <View style={styles.ruleRow}>
                <View style={{ flex: 1, paddingRight: 8 }}>
                  <Text style={[styles.ruleTitle, { color: colors.textDark }]}>
                    Tự động hóa thông minh
                  </Text>
                  <Text style={[styles.ruleSub, { color: colors.textMuted }]}>
                    Bật kịch bản an toàn theo nhiệt độ / báo cháy
                  </Text>
                </View>
                <Toggle checked={autoEnabled} onChange={setAutoEnabled} />
              </View>

              {autoEnabled && (
                <View style={styles.ruleBody}>
                  <View style={styles.ruleRow}>
                    <Text style={[styles.ruleLabel, { color: colors.textDark }]}>
                      Tự ngắt nguồn khi có báo cháy
                    </Text>
                    <Toggle checked={turnOffOnFire} onChange={setTurnOffOnFire} />
                  </View>

                  <View style={{ marginTop: 8 }}>
                    <Text style={[styles.label, { color: colors.textMuted }]}>
                      Tự bật khi nhiệt độ vượt (°C, tùy chọn)
                    </Text>
                    <TextInput
                      style={[
                        styles.input,
                        {
                          borderColor: colors.border,
                          backgroundColor: colors.surface,
                          color: colors.textDark,
                        },
                      ]}
                      value={triggerTempText}
                      onChangeText={setTriggerTempText}
                      keyboardType="decimal-pad"
                      placeholder="Ví dụ: 32"
                      placeholderTextColor={colors.textMuted}
                    />
                  </View>
                </View>
              )}
            </View>
          </ScrollView>

          <View style={styles.actions}>
            <TouchableOpacity
              style={[
                styles.btn,
                { backgroundColor: colors.surfaceAlt, borderColor: colors.border, borderWidth: 1 },
              ]}
              onPress={onClose}
            >
              <Text style={[styles.btnText, { color: colors.textDark }]}>{t('device.cancel')}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.btn, { backgroundColor: colors.primary }]}
              onPress={handleSave}
              disabled={saving}
            >
              {saving ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={[styles.btnText, { color: '#FFFFFF' }]}>{t('device.saveDevice')}</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'center',
    padding: 18,
  },
  card: {
    borderRadius: 24,
    padding: 20,
    borderWidth: 1,
    maxHeight: '90%',
    maxWidth: 460,
    width: '100%',
    alignSelf: 'center',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  headerBadge: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontSize: 18, fontWeight: '800' },
  closeBtn: { padding: 4 },
  field: { marginBottom: 13 },
  label: { fontSize: 12, fontWeight: '600', marginBottom: 6 },
  input: {
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 14,
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 11,
    borderWidth: 1,
  },
  pinChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
  },
  chipText: { fontSize: 12, fontWeight: '700' },
  ruleBox: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 12,
    marginBottom: 8,
  },
  ruleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  ruleTitle: { fontSize: 13, fontWeight: '700' },
  ruleSub: { fontSize: 11, marginTop: 2 },
  ruleBody: {
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: 'rgba(148, 163, 184, 0.25)',
  },
  ruleLabel: { fontSize: 13, fontWeight: '600', flex: 1, paddingRight: 8 },
  actions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 10,
  },
  btn: {
    flex: 1,
    height: 46,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnText: { fontSize: 14, fontWeight: '700' },
});
