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
import { useColors } from '@/src/hooks/useColors';
import { useSmartHome } from '@/src/store/SmartHomeContext';
import type { DashboardWidget, DashboardWidgetType } from '@/src/types/smarthome';

const WIDGET_TYPES: {
  type: DashboardWidgetType;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  defaultSize: 'half' | 'full';
  defaultPin: string;
}[] = [
  { type: 'switch', label: 'Nút công tắc', icon: 'power-outline', defaultSize: 'half', defaultPin: 'D1' },
  { type: 'slider', label: 'Thanh Slider', icon: 'options-outline', defaultSize: 'full', defaultPin: 'V2' },
  { type: 'thermometer', label: 'Nhiệt độ', icon: 'thermometer-outline', defaultSize: 'full', defaultPin: 'T1' },
  { type: 'humidity_dial', label: 'Độ ẩm', icon: 'water-outline', defaultSize: 'full', defaultPin: 'H1' },
  { type: 'smoke_gauge', label: 'Khói', icon: 'flame-outline', defaultSize: 'half', defaultPin: 'S1' },
  { type: 'gas_gauge', label: 'Khí Gas', icon: 'cloud-outline', defaultSize: 'half', defaultPin: 'G1' },
  { type: 'door_lock', label: 'Khóa cửa', icon: 'lock-closed-outline', defaultSize: 'half', defaultPin: 'D3' },
  { type: 'fire_trigger', label: 'Báo cháy', icon: 'warning-outline', defaultSize: 'half', defaultPin: 'A1' },
];

const PIN_OPTIONS = ['D1', 'D2', 'D3', 'A1', 'T1', 'H1', 'S1', 'G1', 'V0', 'V1', 'V2'];
const COLOR_OPTIONS = ['#0BB5AD', '#0EA5E9', '#F59E0B', '#EF4444', '#142B3B', '#8B5CF6'];

interface WidgetConfigModalProps {
  visible: boolean;
  editingWidget?: DashboardWidget | null;
  onClose: () => void;
}

export function WidgetConfigModal({ visible, editingWidget, onClose }: WidgetConfigModalProps) {
  const colors = useColors();
  const { devices, addWidget, updateWidget, showToast } = useSmartHome();

  const [title, setTitle] = useState('');
  const [widgetType, setWidgetType] = useState<DashboardWidgetType>('switch');
  const [pin, setPin] = useState('D1');
  const [deviceId, setDeviceId] = useState<string>('');
  const [minText, setMinText] = useState('0');
  const [maxText, setMaxText] = useState('100');
  const [unit, setUnit] = useState('%');
  const [accentColor, setAccentColor] = useState('#0BB5AD');
  const [size, setSize] = useState<'half' | 'full'>('half');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!visible) return;
    if (editingWidget) {
      setTitle(editingWidget.title);
      setWidgetType(editingWidget.widgetType);
      setPin(editingWidget.pin);
      setDeviceId(editingWidget.deviceId || '');
      setMinText(String(editingWidget.min ?? 0));
      setMaxText(String(editingWidget.max ?? 100));
      setUnit(editingWidget.unit ?? '');
      setAccentColor(editingWidget.accentColor || '#0BB5AD');
      setSize(editingWidget.size);
    } else {
      setTitle('');
      setWidgetType('switch');
      setPin('D1');
      setDeviceId(devices[0]?.id || '');
      setMinText('0');
      setMaxText('100');
      setUnit('%');
      setAccentColor('#0BB5AD');
      setSize('half');
    }
  }, [devices, editingWidget, visible]);

  const handleSelectType = (meta: (typeof WIDGET_TYPES)[number]) => {
    setWidgetType(meta.type);
    if (!editingWidget) {
      setSize(meta.defaultSize);
      setPin(meta.defaultPin);
      if (!title.trim()) {
        setTitle(meta.label);
      }
    }
  };

  const handleSave = async () => {
    if (!title.trim()) {
      showToast('Vui lòng nhập tiêu đề Widget.', 'error');
      return;
    }

    const payload: Omit<DashboardWidget, 'id'> = {
      title: title.trim(),
      widgetType,
      pin: pin.trim().toUpperCase() || 'V0',
      deviceId: widgetType === 'switch' || widgetType === 'slider' ? deviceId || null : null,
      min: Number(minText) || 0,
      max: Number(maxText) || 100,
      unit: unit.trim(),
      accentColor,
      size,
    };

    setSaving(true);
    try {
      if (editingWidget) {
        await updateWidget(editingWidget.id, payload);
      } else {
        await addWidget(payload);
      }
      onClose();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Không thể lưu Widget', 'error');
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
              <View style={[styles.badge, { backgroundColor: colors.primaryLight }]}>
                <Ionicons name="apps-outline" size={18} color={colors.primary} />
              </View>
              <Text style={[styles.title, { color: colors.textDark }]}>
                {editingWidget ? 'Cấu hình Widget' : 'Thêm Widget mới'}
              </Text>
            </View>
            <TouchableOpacity onPress={onClose}>
              <Ionicons name="close" size={22} color={colors.textMuted} />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
            <View style={styles.field}>
              <Text style={[styles.label, { color: colors.textMuted }]}>Loại Widget</Text>
              <View style={styles.chipsWrap}>
                {WIDGET_TYPES.map((item) => {
                  const active = widgetType === item.type;
                  return (
                    <TouchableOpacity
                      key={item.type}
                      onPress={() => handleSelectType(item)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? colors.primary : colors.surfaceAlt,
                          borderColor: active ? colors.primary : colors.border,
                        },
                      ]}
                    >
                      <Ionicons
                        name={item.icon}
                        size={14}
                        color={active ? '#FFFFFF' : colors.textDark}
                      />
                      <Text
                        style={[
                          styles.chipText,
                          { color: active ? '#FFFFFF' : colors.textDark },
                        ]}
                      >
                        {item.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            <View style={styles.field}>
              <Text style={[styles.label, { color: colors.textMuted }]}>Tiêu đề hiển thị</Text>
              <TextInput
                style={[
                  styles.input,
                  {
                    borderColor: colors.border,
                    backgroundColor: colors.surfaceAlt,
                    color: colors.textDark,
                  },
                ]}
                value={title}
                onChangeText={setTitle}
                placeholder="Ví dụ: Đèn sân vườn"
                placeholderTextColor={colors.textMuted}
              />
            </View>

            <View style={styles.field}>
              <Text style={[styles.label, { color: colors.textMuted }]}>
                Gán chân ESP8266 / Virtual Pin
              </Text>
              <View style={styles.chipsWrap}>
                {PIN_OPTIONS.map((p) => {
                  const active = pin === p;
                  return (
                    <TouchableOpacity
                      key={p}
                      onPress={() => setPin(p)}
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
                        {p}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {(widgetType === 'switch' || widgetType === 'slider') && (
              <View style={styles.field}>
                <Text style={[styles.label, { color: colors.textMuted }]}>
                  Liên kết thiết bị điều khiển
                </Text>
                <View style={styles.chipsWrap}>
                  {devices.map((dev) => {
                    const active = deviceId === dev.id;
                    return (
                      <TouchableOpacity
                        key={dev.id}
                        onPress={() => {
                          setDeviceId(dev.id);
                          if (dev.gpioPin && !editingWidget) setPin(dev.gpioPin);
                          if (!editingWidget) setTitle(dev.name);
                        }}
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
                          {dev.name}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            )}

            {widgetType === 'slider' && (
              <View style={styles.row3}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.label, { color: colors.textMuted }]}>Min</Text>
                  <TextInput
                    style={[
                      styles.input,
                      {
                        borderColor: colors.border,
                        backgroundColor: colors.surfaceAlt,
                        color: colors.textDark,
                      },
                    ]}
                    value={minText}
                    onChangeText={setMinText}
                    keyboardType="number-pad"
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.label, { color: colors.textMuted }]}>Max</Text>
                  <TextInput
                    style={[
                      styles.input,
                      {
                        borderColor: colors.border,
                        backgroundColor: colors.surfaceAlt,
                        color: colors.textDark,
                      },
                    ]}
                    value={maxText}
                    onChangeText={setMaxText}
                    keyboardType="number-pad"
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.label, { color: colors.textMuted }]}>Đơn vị</Text>
                  <TextInput
                    style={[
                      styles.input,
                      {
                        borderColor: colors.border,
                        backgroundColor: colors.surfaceAlt,
                        color: colors.textDark,
                      },
                    ]}
                    value={unit}
                    onChangeText={setUnit}
                    placeholder="%"
                  />
                </View>
              </View>
            )}

            <View style={styles.field}>
              <Text style={[styles.label, { color: colors.textMuted }]}>Kích thước & Màu sắc</Text>
              <View style={styles.sizeColorRow}>
                {(['half', 'full'] as const).map((sz) => {
                  const active = size === sz;
                  return (
                    <TouchableOpacity
                      key={sz}
                      onPress={() => setSize(sz)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? colors.navy : colors.surfaceAlt,
                          borderColor: active ? colors.navy : colors.border,
                        },
                      ]}
                    >
                      <Text style={[styles.chipText, { color: active ? '#FFFFFF' : colors.textDark }]}>
                        {sz === 'half' ? 'Ô 1/2' : 'Ô Toàn hàng'}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
                <View style={styles.colorsRow}>
                  {COLOR_OPTIONS.map((hex) => (
                    <TouchableOpacity
                      key={hex}
                      onPress={() => setAccentColor(hex)}
                      style={[
                        styles.colorDot,
                        { backgroundColor: hex },
                        accentColor === hex && styles.colorDotActive,
                      ]}
                    />
                  ))}
                </View>
              </View>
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
              <Text style={[styles.btnText, { color: colors.textDark }]}>Hủy</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.btn, { backgroundColor: colors.primary }]}
              onPress={handleSave}
              disabled={saving}
            >
              {saving ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={[styles.btnText, { color: '#FFFFFF' }]}>Lưu Widget</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'center', padding: 16 },
  card: {
    borderRadius: 24,
    padding: 20,
    borderWidth: 1,
    maxHeight: '90%',
    maxWidth: 480,
    width: '100%',
    alignSelf: 'center',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  badge: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontSize: 17, fontWeight: '800' },
  field: { marginBottom: 14 },
  label: { fontSize: 12, fontWeight: '600', marginBottom: 6 },
  input: {
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 14,
  },
  chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 11,
    borderWidth: 1,
  },
  pinChip: {
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 9,
    borderWidth: 1,
  },
  chipText: { fontSize: 12, fontWeight: '700' },
  row3: { flexDirection: 'row', gap: 8, marginBottom: 14 },
  sizeColorRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  colorsRow: { flexDirection: 'row', gap: 6, marginLeft: 'auto' },
  colorDot: { width: 22, height: 22, borderRadius: 11 },
  colorDotActive: { borderWidth: 3, borderColor: '#FFFFFF', transform: [{ scale: 1.15 }] },
  actions: { flexDirection: 'row', gap: 10, marginTop: 10 },
  btn: {
    flex: 1,
    height: 46,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnText: { fontSize: 14, fontWeight: '700' },
});
