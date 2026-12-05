import React, { useMemo, useState } from 'react';
import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useColors } from '@/src/hooks/useColors';
import { useSmartHome } from '@/src/store/SmartHomeContext';
import { AddDeviceModal } from '@/src/shared/components/AddDeviceModal';
import { ConfirmDeleteModal } from '@/src/shared/components/ConfirmDeleteModal';
import { FireAlertBanner } from '@/src/shared/components/FireAlertBanner';
import {
  HumidityDialGauge,
  SmokeGasGauge,
  ThermometerGauge,
} from '@/src/shared/components/SensorGauges';
import { Toggle } from '@/src/shared/components/Toggle';
import { WidgetConfigModal } from '@/src/shared/components/WidgetConfigModal';
import type { DashboardWidget, DeviceType, RoomKey, SmartDevice } from '@/src/types/smarthome';

const ROOM_TABS: RoomKey[] = ['all', 'living_room', 'entrance', 'bedroom', 'kitchen', 'bathroom'];

function getDeviceIcon(type: DeviceType): keyof typeof Ionicons.glyphMap {
  switch (type) {
    case 'light':
      return 'bulb-outline';
    case 'ac':
      return 'snow-outline';
    case 'fan':
      return 'aperture-outline';
    case 'speaker':
      return 'volume-medium-outline';
    case 'plug':
    default:
      return 'flash-outline';
  }
}

export default function HomeScreen() {
  const { t } = useTranslation();
  const colors = useColors();
  const router = useRouter();
  const {
    devices,
    doorLock,
    sensors,
    widgets,
    toggleDevice,
    updateDeviceLevel,
    toggleDoorLock,
    applyScene,
    muteBuzzer,
    resolveFireAlert,
    removeDevice,
    moveWidget,
    removeWidget,
    showToast,
  } = useSmartHome();

  const [selectedRoom, setSelectedRoom] = useState<RoomKey>('all');
  const [editMode, setEditMode] = useState(false);
  const [widgetModalOpen, setWidgetModalOpen] = useState(false);
  const [editingWidget, setEditingWidget] = useState<DashboardWidget | null>(null);

  const [deviceModalOpen, setDeviceModalOpen] = useState(false);
  const [editingDevice, setEditingDevice] = useState<SmartDevice | null>(null);
  const [deviceToDelete, setDeviceToDelete] = useState<SmartDevice | null>(null);
  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [quickPin, setQuickPin] = useState('');

  const filteredDevices = useMemo(() => {
    if (selectedRoom === 'all') return devices;
    return devices.filter((d) => d.room === selectedRoom);
  }, [devices, selectedRoom]);

  // Only render non-duplicate interactive widgets (sliders + any custom extra widgets)
  const extraWidgets = useMemo(
    () =>
      widgets.filter(
        (w) =>
          w.widgetType === 'slider' ||
          (w.widgetType === 'switch' &&
            w.id !== 'w-sw-light' &&
            w.id !== 'w-sw-ac' &&
            w.id !== 'w-sw-light1' &&
            w.id !== 'w-sw-light2'),
      ),
    [widgets],
  );

  const openAddWidget = () => {
    setEditingWidget(null);
    setWidgetModalOpen(true);
  };

  const openEditWidget = (w: DashboardWidget) => {
    setEditingWidget(w);
    setWidgetModalOpen(true);
  };

  const openAddDevice = () => {
    setEditingDevice(null);
    setDeviceModalOpen(true);
  };

  const openSetupDevice = (device: SmartDevice) => {
    setEditingDevice(device);
    setDeviceModalOpen(true);
  };

  return (
    <View style={[styles.safe, { backgroundColor: colors.background }]}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Compact Modern Gradient Header */}
        <LinearGradient
          colors={sensors.fireAlertActive ? ['#DC2626', '#7F1D1D'] : ['#0BB5AD', '#142B3B']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.heroCard}
        >
          <View style={styles.heroTopRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.heroTitle}>{t('home.houseTitle')}</Text>
            </View>

            <TouchableOpacity
              style={[
                styles.modeBtn,
                { backgroundColor: editMode ? '#F59E0B' : 'rgba(255,255,255,0.22)' },
              ]}
              onPress={() => setEditMode((prev) => !prev)}
            >
              <Ionicons
                name={editMode ? 'checkmark' : 'options-outline'}
                size={15}
                color="#FFFFFF"
              />
              <Text style={styles.modeBtnText}>{editMode ? 'Xong' : 'Tùy chỉnh'}</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.scenesRow}>
            {(
              [
                { key: 'home', label: 'Về nhà', icon: 'sunny-outline' },
                { key: 'away', label: 'Ra ngoài', icon: 'walk-outline' },
                { key: 'night', label: 'Ngủ đêm', icon: 'moon-outline' },
              ] as const
            ).map((sc) => (
              <TouchableOpacity
                key={sc.key}
                style={styles.sceneBtn}
                onPress={() => applyScene(sc.key)}
                activeOpacity={0.8}
              >
                <Ionicons name={sc.icon} size={14} color="#FFFFFF" />
                <Text style={styles.sceneText}>{sc.label}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </LinearGradient>

        <FireAlertBanner />

        {/* Bento Row 1: Matching Semi-Circular Temperature & Humidity Instrument Dials */}
        <View style={styles.bentoRow}>
          <ThermometerGauge
            temperature={sensors.temperature}
            fireAlertActive={sensors.fireAlertActive}
            compact
          />
          <HumidityDialGauge humidity={sensors.humidity} compact />
        </View>

        {/* Bento Row 2: Smoke & Gas Dial + 4-Tier Risk Meter */}
        <SmokeGasGauge
          smokeLevel={sensors.smokeLevel}
          gasLevel={sensors.gasLevel}
          alarmState={sensors.alarmState}
          warmupRemainingSec={sensors.warmupRemainingSec}
          sensorFault={sensors.sensorFault}
          flameDetected={sensors.flameDetected}
          fireAlertActive={sensors.fireAlertActive}
        />

        {/* Quick Security & Fire Row */}
        <View style={styles.bentoRow}>
          <TouchableOpacity
            activeOpacity={0.88}
            onPress={() => {
              if (doorLock.isLocked) {
                setQuickPin('');
                setPinModalOpen(true);
              } else {
                toggleDoorLock(true).catch((err) =>
                  showToast(err instanceof Error ? err.message : 'Lỗi khóa cửa', 'error'),
                );
              }
            }}
            style={[
              styles.quickTile,
              {
                backgroundColor: colors.surface,
                borderColor: doorLock.isLocked ? colors.primary + '55' : colors.error,
              },
            ]}
          >
            <View style={styles.tileHeader}>
              <View
                style={[
                  styles.smallBadge,
                  { backgroundColor: doorLock.isLocked ? colors.primaryLight : colors.errorBg },
                ]}
              >
                <Ionicons
                  name={doorLock.isLocked ? 'lock-closed' : 'lock-open'}
                  size={16}
                  color={doorLock.isLocked ? colors.primary : colors.error}
                />
              </View>
              <TouchableOpacity onPress={() => router.push('/(tabs)/lock')}>
                <Text style={[styles.linkText, { color: colors.primary }]}>Cài đặt ›</Text>
              </TouchableOpacity>
            </View>
            <Text style={[styles.quickTitle, { color: colors.textDark }]}>
              Khóa cửa chính
            </Text>
            <Text
              style={[
                styles.quickSub,
                { color: doorLock.isLocked ? colors.primary : colors.error },
              ]}
            >
              {doorLock.doorState === 'OPEN'
                ? `Đang mở (${doorLock.pulseSeconds || 3}s)`
                : doorLock.doorState === 'REST'
                  ? 'Cửa vừa đóng (5s)'
                  : doorLock.doorState === 'LOCKED'
                    ? 'Tạm khóa nhập sai 60s'
                    : 'Đang khóa — Chạm mở cửa'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.88}
            onPress={() => {
              if (sensors.fireAlertActive && !sensors.buzzerMuted) {
                muteBuzzer().catch(() => {});
              } else if (sensors.fireAlertActive) {
                resolveFireAlert().catch(() => {});
              } else {
                router.push('/(tabs)/alerts');
              }
            }}
            style={[
              styles.quickTile,
              {
                backgroundColor: sensors.fireAlertActive ? colors.errorBg : colors.surface,
                borderColor: sensors.fireAlertActive ? colors.error : colors.border,
              },
            ]}
          >
            <View style={styles.tileHeader}>
              <View
                style={[
                  styles.smallBadge,
                  { backgroundColor: sensors.fireAlertActive ? colors.errorBg : '#DCFCE7' },
                ]}
              >
                <Ionicons
                  name={sensors.fireAlertActive ? 'flame' : 'shield-checkmark'}
                  size={16}
                  color={sensors.fireAlertActive ? colors.error : '#16A34A'}
                />
              </View>
              <TouchableOpacity onPress={() => router.push('/(tabs)/alerts')}>
                <Text style={[styles.linkText, { color: colors.textMuted }]}>Chi tiết ›</Text>
              </TouchableOpacity>
            </View>
            <Text style={[styles.quickTitle, { color: colors.textDark }]}>
              Cảnh báo cháy
            </Text>
            <Text
              style={[
                styles.quickSub,
                { color: sensors.fireAlertActive ? colors.error : '#16A34A' },
              ]}
            >
              {sensors.fireAlertActive
                ? sensors.buzzerMuted
                  ? 'Đã tắt còi • Về an toàn'
                  : 'Tắt còi cảnh báo'
                : sensors.alertSuppressedUntil && sensors.alertSuppressedUntil * 1000 > Date.now()
                  ? `Tạm tắt thông báo (${Math.max(1, Math.ceil((sensors.alertSuppressedUntil * 1000 - Date.now()) / 60000))}p)`
                  : 'Hệ thống an toàn'}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Edit Mode Action Banner */}
        {editMode && (
          <View style={styles.editActionsRow}>
            <TouchableOpacity
              style={[styles.editBannerBtn, { backgroundColor: colors.primary }]}
              onPress={openAddDevice}
            >
              <Ionicons name="add-circle-outline" size={17} color="#FFFFFF" />
              <Text style={styles.editBannerText}>Thêm Thiết bị</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.editBannerBtn, { backgroundColor: colors.navy }]}
              onPress={openAddWidget}
            >
              <Ionicons name="apps-outline" size={17} color="#FFFFFF" />
              <Text style={styles.editBannerText}>Thêm Widget</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Extra Widgets (Sliders / Custom Pin Widgets) */}
        {extraWidgets.map((widget) => {
          const accent = widget.accentColor || colors.primary;
          const linked = devices.find((d) => d.id === widget.deviceId) || devices[0];

          if (widget.widgetType === 'slider') {
            const min = widget.min ?? 0;
            const max = widget.max ?? 100;
            const currentVal = linked?.level ?? min;
            const step = Math.max(1, Math.round((max - min) / 10));
            const pct = Math.max(
              0,
              Math.min(100, ((currentVal - min) / Math.max(1, max - min)) * 100),
            );

            return (
              <View
                key={widget.id}
                style={[
                  styles.sliderCard,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              >
                <View style={styles.sliderTop}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                    <View style={[styles.pinChip, { backgroundColor: accent + '1E' }]}>
                      <Text style={[styles.pinChipText, { color: accent }]}>{widget.pin}</Text>
                    </View>
                    <Text style={[styles.sliderTitle, { color: colors.textDark }]} numberOfLines={1}>
                      {widget.title}
                    </Text>
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Text style={[styles.sliderVal, { color: accent }]}>
                      {currentVal}
                      {widget.unit || ''}
                    </Text>
                    {editMode && (
                      <TouchableOpacity onPress={() => openEditWidget(widget)}>
                        <Ionicons name="settings-outline" size={16} color={colors.textMuted} />
                      </TouchableOpacity>
                    )}
                  </View>
                </View>

                <View style={[styles.sliderTrack, { backgroundColor: colors.surfaceAlt }]}>
                  <View style={[styles.sliderFill, { width: `${pct}%`, backgroundColor: accent }]} />
                </View>

                <View style={styles.sliderBtns}>
                  <TouchableOpacity
                    onPress={() =>
                      linked && updateDeviceLevel(linked.id, Math.max(min, currentVal - step))
                    }
                    style={[
                      styles.stepBtn,
                      { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
                    ]}
                  >
                    <Ionicons name="remove" size={15} color={colors.textDark} />
                  </TouchableOpacity>
                  {[25, 50, 75, 100].map((presetPct) => {
                    const val = Math.round(min + ((max - min) * presetPct) / 100);
                    return (
                      <TouchableOpacity
                        key={presetPct}
                        onPress={() => linked && updateDeviceLevel(linked.id, val)}
                        style={[
                          styles.presetBtn,
                          {
                            backgroundColor: currentVal === val ? accent : colors.surfaceAlt,
                          },
                        ]}
                      >
                        <Text
                          style={{
                            fontSize: 11,
                            fontWeight: '700',
                            color: currentVal === val ? '#FFFFFF' : colors.textDark,
                          }}
                        >
                          {val}
                          {widget.unit || ''}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                  <TouchableOpacity
                    onPress={() =>
                      linked && updateDeviceLevel(linked.id, Math.min(max, currentVal + step))
                    }
                    style={[
                      styles.stepBtn,
                      { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
                    ]}
                  >
                    <Ionicons name="add" size={15} color={colors.textDark} />
                  </TouchableOpacity>
                </View>
              </View>
            );
          }

          const isOn = linked?.isOn ?? false;
          return (
            <View
              key={widget.id}
              style={[
                styles.sliderCard,
                {
                  backgroundColor: colors.surface,
                  borderColor: isOn ? accent : colors.border,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                },
              ]}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                <View style={[styles.pinChip, { backgroundColor: accent + '1E' }]}>
                  <Text style={[styles.pinChipText, { color: accent }]}>{widget.pin}</Text>
                </View>
                <Text style={[styles.sliderTitle, { color: colors.textDark }]}>{widget.title}</Text>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                {editMode && (
                  <>
                    <TouchableOpacity onPress={() => moveWidget(widget.id, 'up')}>
                      <Ionicons name="arrow-up" size={16} color={colors.textMuted} />
                    </TouchableOpacity>
                    <TouchableOpacity onPress={() => removeWidget(widget.id)}>
                      <Ionicons name="trash-outline" size={16} color={colors.error} />
                    </TouchableOpacity>
                  </>
                )}
                <Toggle
                  checked={isOn}
                  onChange={(val) => linked && toggleDevice(linked.id, val)}
                />
              </View>
            </View>
          );
        })}

        {/* Room Filter Tabs + Add Device */}
        <View style={styles.roomToolbar}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.roomTabs}
            style={{ flex: 1 }}
          >
            {ROOM_TABS.map((room) => {
              const active = selectedRoom === room;
              return (
                <TouchableOpacity
                  key={room}
                  onPress={() => setSelectedRoom(room)}
                  style={styles.roomTabItem}
                >
                  <Text
                    style={[
                      styles.roomTabText,
                      { color: active ? colors.textDark : colors.textMuted },
                      active && styles.roomTabTextActive,
                    ]}
                  >
                    {t(`rooms.${room}`)}
                  </Text>
                  {active && (
                    <View style={[styles.roomTabLine, { backgroundColor: colors.primary }]} />
                  )}
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>

        {/* Clean 2-Column Unified Device Grid */}
        {filteredDevices.length === 0 ? (
          <View
            style={{
              backgroundColor: colors.surface,
              borderColor: colors.border,
              borderWidth: 1,
              borderRadius: 20,
              padding: 18,
              alignItems: 'center',
              gap: 6,
            }}
          >
            <Ionicons name="hardware-chip-outline" size={26} color={colors.primary} />
            <Text style={{ fontSize: 14, fontWeight: '800', color: colors.textDark }}>
              Chưa có thiết bị nào
            </Text>
            <Text style={{ fontSize: 12, color: colors.textMuted, textAlign: 'center' }}>
              Chạm &quot;Tùy chỉnh&quot; rồi chọn &quot;Thêm Thiết bị&quot; để gắn công tắc / đèn cho phần cứng thật.
            </Text>
          </View>
        ) : (
          <View style={styles.deviceGrid}>
            {filteredDevices.map((device) => (
            <TouchableOpacity
              key={device.id}
              activeOpacity={0.88}
              onPress={() => {
                if (editMode) {
                  openSetupDevice(device);
                } else {
                  router.push(`/device/${device.id}`);
                }
              }}
              style={[
                styles.deviceCard,
                {
                  backgroundColor: device.isOn ? colors.surface : colors.surfaceAlt,
                  borderColor: editMode
                    ? colors.warning
                    : device.isOn
                      ? colors.primary + '70'
                      : colors.border,
                },
              ]}
            >
              <View style={styles.deviceCardTop}>
                <View
                  style={[
                    styles.deviceIconCircle,
                    {
                      backgroundColor: device.isOn ? colors.primaryLight : colors.surface,
                    },
                  ]}
                >
                  <Ionicons
                    name={getDeviceIcon(device.type)}
                    size={20}
                    color={device.isOn ? colors.primary : colors.textMuted}
                  />
                </View>

                <View style={styles.cardTopActions}>
                  {editMode ? (
                    <>
                      <TouchableOpacity
                        onPress={() => openSetupDevice(device)}
                        style={[styles.iconActionBtn, { backgroundColor: colors.primaryLight }]}
                      >
                        <Ionicons name="settings-outline" size={14} color={colors.primary} />
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => setDeviceToDelete(device)}
                        style={[styles.iconActionBtn, { backgroundColor: colors.errorBg }]}
                      >
                        <Ionicons name="trash-outline" size={14} color={colors.error} />
                      </TouchableOpacity>
                    </>
                  ) : (
                    <TouchableOpacity
                      onPress={() => openSetupDevice(device)}
                      style={[styles.pinBadge, { backgroundColor: colors.surfaceAlt }]}
                    >
                      <Ionicons name="settings-outline" size={11} color={colors.textMuted} />
                      <Text style={[styles.pinBadgeText, { color: colors.textMuted }]}>
                        {device.gpioPin || 'GPIO'}
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>

              <Text style={[styles.deviceName, { color: colors.textDark }]} numberOfLines={2}>
                {device.name}
              </Text>
              <Text style={[styles.deviceRoom, { color: colors.textMuted }]} numberOfLines={1}>
                {t(`rooms.${device.room}`)} • {device.powerWatts}W
                {typeof device.level === 'number'
                  ? device.type === 'ac'
                    ? ` • ${device.level}°C`
                    : device.type === 'fan'
                      ? ` • Mức ${device.level}`
                      : ` • ${device.level}%`
                  : ''}
              </Text>

              <View style={styles.deviceCardFooter}>
                <Text
                  style={[
                    styles.stateLabel,
                    { color: device.isOn ? colors.primary : colors.textMuted },
                  ]}
                >
                  {device.isOn ? t('device.on') : t('device.off')}
                </Text>
                <Toggle
                  checked={device.isOn}
                  onChange={(nextVal) => toggleDevice(device.id, nextVal)}
                />
              </View>
            </TouchableOpacity>
          ))}
          </View>
        )}
      </ScrollView>

      <WidgetConfigModal
        visible={widgetModalOpen}
        editingWidget={editingWidget}
        onClose={() => {
          setWidgetModalOpen(false);
          setEditingWidget(null);
        }}
      />

      <AddDeviceModal
        visible={deviceModalOpen}
        defaultRoom={selectedRoom}
        editingDevice={editingDevice}
        onClose={() => {
          setDeviceModalOpen(false);
          setEditingDevice(null);
        }}
      />

      <ConfirmDeleteModal
        visible={Boolean(deviceToDelete)}
        deviceName={deviceToDelete?.name}
        onCancel={() => setDeviceToDelete(null)}
        onConfirm={() => {
          if (!deviceToDelete) return;
          const targetId = deviceToDelete.id;
          setDeviceToDelete(null);
          removeDevice(targetId).catch((err) => {
            showToast(err instanceof Error ? err.message : 'Không thể xóa thiết bị', 'error');
          });
        }}
      />

      {/* Mandatory PIN Prompt Modal */}
      <Modal
        visible={pinModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setPinModalOpen(false)}
      >
        <View style={styles.pinBackdrop}>
          <View
            style={[
              styles.pinCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.pinModalTitle, { color: colors.textDark }]}>
              Nhập mã PIN mở cửa
            </Text>
            <Text style={[styles.pinModalSub, { color: colors.textMuted }]}>
              Vui lòng nhập mã PIN 4–6 chữ số để mở khóa cửa chính.
            </Text>
            <TextInput
              style={[
                styles.pinInput,
                {
                  borderColor: colors.border,
                  backgroundColor: colors.surfaceAlt,
                  color: colors.textDark,
                },
              ]}
              value={quickPin}
              onChangeText={setQuickPin}
              keyboardType="number-pad"
              secureTextEntry
              maxLength={6}
              placeholder="••••••"
              placeholderTextColor={colors.textMuted}
              autoFocus
            />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <TouchableOpacity
                style={[styles.pinBtn, { backgroundColor: colors.surfaceAlt }]}
                onPress={() => setPinModalOpen(false)}
              >
                <Text style={{ fontWeight: '700', color: colors.textDark }}>Hủy</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.pinBtn, { backgroundColor: colors.primary }]}
                onPress={async () => {
                  try {
                    await toggleDoorLock(false, quickPin.trim(), 'APP');
                    setPinModalOpen(false);
                  } catch (err) {
                    showToast(
                      err instanceof Error ? err.message : 'Mã PIN không đúng',
                      'error',
                    );
                  }
                }}
              >
                <Text style={{ fontWeight: '800', color: '#FFFFFF' }}>Mở cửa</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scrollContent: {
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 28,
  },
  heroCard: {
    borderRadius: 24,
    padding: 16,
    marginBottom: 12,
    shadowColor: '#0BB5AD',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.2,
    shadowRadius: 12,
    elevation: 4,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  heroTitle: { color: '#FFFFFF', fontSize: 19, fontWeight: '900' },
  heroStatusRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 3 },
  liveDot: { width: 8, height: 8, borderRadius: 4 },
  heroSub: { color: '#E2F8F7', fontSize: 11, fontWeight: '600', flex: 1 },
  modeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 11,
  },
  modeBtnText: { color: '#FFFFFF', fontSize: 11.5, fontWeight: '800' },
  scenesRow: { flexDirection: 'row', gap: 8, marginTop: 12 },
  sceneBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingVertical: 8,
    borderRadius: 11,
  },
  sceneText: { color: '#FFFFFF', fontSize: 11.5, fontWeight: '700' },
  bentoRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 12,
  },
  quickTile: {
    flex: 1,
    borderRadius: 20,
    padding: 13,
    borderWidth: 1,
  },
  tileHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  smallBadge: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  linkText: { fontSize: 11, fontWeight: '700' },
  quickTitle: { fontSize: 13.5, fontWeight: '800' },
  quickSub: { fontSize: 11.5, fontWeight: '700', marginTop: 2 },
  editActionsRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  editBannerBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 42,
    borderRadius: 13,
  },
  editBannerText: { color: '#FFFFFF', fontSize: 12.5, fontWeight: '800' },
  sliderCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 14,
    marginBottom: 12,
  },
  sliderTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  sliderTitle: { fontSize: 13.5, fontWeight: '800', flex: 1 },
  sliderVal: { fontSize: 16, fontWeight: '900' },
  pinChip: { paddingHorizontal: 7, paddingVertical: 3, borderRadius: 7 },
  pinChipText: { fontSize: 10.5, fontWeight: '800' },
  sliderTrack: { height: 8, borderRadius: 4, overflow: 'hidden', marginBottom: 10 },
  sliderFill: { height: '100%', borderRadius: 4 },
  sliderBtns: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  stepBtn: {
    width: 32,
    height: 30,
    borderRadius: 9,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  presetBtn: {
    flex: 1,
    height: 30,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  roomToolbar: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 },
  roomTabs: { gap: 14, paddingVertical: 4 },
  roomTabItem: { paddingVertical: 4, alignItems: 'center' },
  roomTabText: { fontSize: 13.5, fontWeight: '600' },
  roomTabTextActive: { fontWeight: '800' },
  roomTabLine: { marginTop: 4, width: 22, height: 3, borderRadius: 2 },
  addPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    height: 32,
    paddingHorizontal: 10,
    borderRadius: 10,
  },
  addPillText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  deviceGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 10,
  },
  deviceCard: {
    width: '48.5%',
    borderRadius: 20,
    padding: 13,
    borderWidth: 1.5,
  },
  deviceCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  deviceIconCircle: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTopActions: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  iconActionBtn: {
    width: 26,
    height: 26,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pinBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 8,
  },
  pinBadgeText: { fontSize: 10, fontWeight: '700' },
  deviceName: { fontSize: 13.5, fontWeight: '800', minHeight: 34 },
  deviceRoom: { fontSize: 10.5, marginTop: 2, marginBottom: 10 },
  deviceCardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  stateLabel: { fontSize: 11.5, fontWeight: '800' },
  pinBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(10, 22, 34, 0.55)',
    justifyContent: 'center',
    padding: 20,
  },
  pinCard: {
    borderRadius: 22,
    borderWidth: 1,
    padding: 18,
    gap: 12,
  },
  pinModalTitle: { fontSize: 16, fontWeight: '800' },
  pinModalSub: { fontSize: 12, lineHeight: 18 },
  pinInput: {
    height: 46,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: 6,
    textAlign: 'center',
  },
  pinBtn: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
