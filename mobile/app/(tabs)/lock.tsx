import React, { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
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
import { FireAlertBanner } from '@/src/shared/components/FireAlertBanner';

export default function DoorLockScreen() {
  const { t } = useTranslation();
  const colors = useColors();
  const {
    doorLock,
    eventLog,
    toggleDoorLock,
    changeDoorPin,
    showToast,
  } = useSmartHome();

  const [unlockPin, setUnlockPin] = useState('');
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [busyToggle, setBusyToggle] = useState(false);
  const [busyPin, setBusyPin] = useState(false);

  const nowSec = Date.now() / 1000;
  const appLockedRemain = doorLock.appLockedUntil
    ? Math.max(0, Math.ceil(doorLock.appLockedUntil - nowSec))
    : 0;

  const doorStateMeta =
    doorLock.doorState === 'OPEN'
      ? { label: `ĐANG MỞ CỬA (${doorLock.pulseSeconds}s)`, color: colors.error }
      : doorLock.doorState === 'LOCKED' || appLockedRemain > 0
        ? { label: `TẠM KHÓA NHẬP SAI (${appLockedRemain}s)`, color: colors.error }
        : { label: 'CỬA ĐANG KHÓA AN TOÀN', color: colors.primary };

  const handleToggleLock = async () => {
    if (doorLock.isLocked && !unlockPin.trim()) {
      showToast('Vui lòng nhập mã PIN 4–6 chữ số để mở cửa.', 'error');
      return;
    }
    setBusyToggle(true);
    try {
      await toggleDoorLock(!doorLock.isLocked, unlockPin.trim() || undefined, 'APP');
      setUnlockPin('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Thao tác khóa cửa thất bại', 'error');
    } finally {
      setBusyToggle(false);
    }
  };

  const handleChangePin = async () => {
    if (!currentPin.trim() || !newPin.trim()) {
      showToast('Vui lòng nhập mã PIN hiện tại và mã PIN mới.', 'error');
      return;
    }
    if (!/^\d{4,6}$/.test(newPin.trim())) {
      showToast('Mã PIN mới phải gồm 4 đến 6 chữ số.', 'error');
      return;
    }
    if (newPin.trim() !== confirmPin.trim()) {
      showToast('Xác nhận mã PIN mới không khớp.', 'error');
      return;
    }

    setBusyPin(true);
    try {
      await changeDoorPin(currentPin.trim(), newPin.trim());
      setCurrentPin('');
      setNewPin('');
      setConfirmPin('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Đổi mã PIN thất bại', 'error');
    } finally {
      setBusyPin(false);
    }
  };

  return (
    <View style={[styles.safe, { backgroundColor: colors.background }]}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <FireAlertBanner />

          {/* Lock Status Hero Card */}
          <View
            style={[
              styles.card,
              {
                backgroundColor: colors.surface,
                borderColor: doorLock.isLocked ? colors.primary + '55' : colors.error + '66',
              },
            ]}
          >
            <View style={styles.lockHero}>
              <View
                style={[
                  styles.bigCircle,
                  {
                    backgroundColor: doorLock.isLocked ? colors.primaryLight : colors.errorBg,
                  },
                ]}
              >
                <Ionicons
                  name={doorLock.isLocked ? 'lock-closed' : 'lock-open'}
                  size={44}
                  color={doorLock.isLocked ? colors.primary : colors.error}
                />
              </View>
              <View style={[styles.stateChip, { backgroundColor: doorStateMeta.color + '1E' }]}>
                <Text style={[styles.stateChipText, { color: doorStateMeta.color }]}>
                  {doorStateMeta.label}
                </Text>
              </View>
              <Text style={[styles.lockStateTitle, { color: colors.textDark }]}>
                {doorLock.isLocked ? 'Khóa cửa chính' : 'Cửa đang mở khóa'}
              </Text>
              <Text style={[styles.lockMeta, { color: colors.textMuted }]}>
                {t('lock.lastUpdated')}:{' '}
                {new Date(doorLock.lastChangedAt).toLocaleTimeString('vi-VN')}
                {doorLock.lastActionBy ? ` • ${doorLock.lastActionBy}` : ''}
              </Text>
            </View>

            {doorLock.mustChangeDefaultPin && (
              <View
                style={[
                  styles.defaultPinBanner,
                  { backgroundColor: '#FEF3C7', borderColor: '#F59E0B' },
                ]}
              >
                <Ionicons name="warning-outline" size={18} color="#B45309" />
                <Text style={{ flex: 1, fontSize: 12.5, fontWeight: '600', color: '#92400E' }}>
                  Nếu phần cứng vừa nạp mới (PIN 1234), vui lòng đổi PIN bên dưới. Nếu kit đã cài PIN riêng (vd: 4321), hãy nhập đúng PIN đó để mở cửa hoặc làm mã hiện tại khi đổi PIN.
                </Text>
              </View>
            )}

            {doorLock.isLocked && (
              <TextInput
                style={[
                  styles.input,
                  {
                    borderColor: colors.border,
                    backgroundColor: colors.surfaceAlt,
                    color: colors.textDark,
                    marginBottom: 12,
                  },
                ]}
                value={unlockPin}
                onChangeText={setUnlockPin}
                keyboardType="number-pad"
                secureTextEntry
                maxLength={6}
                placeholder="Nhập mã PIN mở cửa (4–6 chữ số)"
                placeholderTextColor={colors.textMuted}
              />
            )}

            <TouchableOpacity
              style={[
                styles.primaryBtn,
                {
                  backgroundColor:
                    appLockedRemain > 0
                      ? colors.textMuted
                      : doorLock.isLocked
                        ? colors.primary
                        : colors.error,
                },
              ]}
              onPress={handleToggleLock}
              disabled={busyToggle || (doorLock.isLocked && appLockedRemain > 0)}
              activeOpacity={0.85}
            >
              {busyToggle ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <>
                  <Ionicons
                    name={doorLock.isLocked ? 'lock-open-outline' : 'lock-closed-outline'}
                    size={18}
                    color="#FFFFFF"
                  />
                  <Text style={styles.primaryBtnText}>
                    {appLockedRemain > 0
                      ? `Tạm khóa nhập sai (${appLockedRemain}s)`
                      : doorLock.isLocked
                        ? t('lock.unlockNow')
                        : t('lock.lockNow')}
                  </Text>
                </>
              )}
            </TouchableOpacity>
          </View>

          {/* Change Door PIN Card */}
          <View
            style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}
          >
            <View style={styles.sectionHeader}>
              <View style={[styles.smallIcon, { backgroundColor: colors.primaryLight }]}>
                <Ionicons name="keypad-outline" size={18} color={colors.primary} />
              </View>
              <Text style={[styles.sectionTitle, { color: colors.textDark }]}>
                {t('lock.changePinTitle')}
              </Text>
            </View>

            <View style={styles.fieldGroup}>
              <Text style={[styles.label, { color: colors.textMuted }]}>{t('lock.currentPin')}</Text>
              <TextInput
                style={[
                  styles.input,
                  {
                    borderColor: colors.border,
                    backgroundColor: colors.surfaceAlt,
                    color: colors.textDark,
                  },
                ]}
                value={currentPin}
                onChangeText={setCurrentPin}
                keyboardType="number-pad"
                secureTextEntry
                maxLength={6}
                placeholder="••••••"
                placeholderTextColor={colors.textMuted}
              />
            </View>

            <View style={styles.fieldGroup}>
              <Text style={[styles.label, { color: colors.textMuted }]}>{t('lock.newPin')}</Text>
              <TextInput
                style={[
                  styles.input,
                  {
                    borderColor: colors.border,
                    backgroundColor: colors.surfaceAlt,
                    color: colors.textDark,
                  },
                ]}
                value={newPin}
                onChangeText={setNewPin}
                keyboardType="number-pad"
                secureTextEntry
                maxLength={6}
                placeholder="••••••"
                placeholderTextColor={colors.textMuted}
              />
            </View>

            <View style={styles.fieldGroup}>
              <Text style={[styles.label, { color: colors.textMuted }]}>{t('lock.confirmPin')}</Text>
              <TextInput
                style={[
                  styles.input,
                  {
                    borderColor: colors.border,
                    backgroundColor: colors.surfaceAlt,
                    color: colors.textDark,
                  },
                ]}
                value={confirmPin}
                onChangeText={setConfirmPin}
                keyboardType="number-pad"
                secureTextEntry
                maxLength={6}
                placeholder="••••••"
                placeholderTextColor={colors.textMuted}
              />
            </View>

            <TouchableOpacity
              style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
              onPress={handleChangePin}
              disabled={busyPin}
              activeOpacity={0.85}
            >
              {busyPin ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.primaryBtnText}>{t('lock.savePin')}</Text>
              )}
            </TouchableOpacity>
          </View>

          {/* Access & Event Log */}
          <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={styles.sectionHeader}>
              <View style={[styles.smallIcon, { backgroundColor: colors.primaryLight }]}>
                <Ionicons name="list-outline" size={18} color={colors.primary} />
              </View>
              <Text style={[styles.sectionTitle, { color: colors.textDark }]}>
                Nhật ký mở cửa ({eventLog.length})
              </Text>
            </View>
            {eventLog.slice(0, 12).map((evt) => (
              <View
                key={evt.id}
                style={[styles.listRow, { borderColor: colors.border, backgroundColor: colors.surfaceAlt }]}
              >
                <View style={[styles.evtBadge, { backgroundColor: colors.primaryLight }]}>
                  <Text style={{ fontSize: 10, fontWeight: '800', color: colors.primary }}>
                    {evt.source}
                  </Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 12.5, fontWeight: '700', color: colors.textDark }}>
                    {evt.message}
                  </Text>
                  <Text style={{ fontSize: 10.5, color: colors.textMuted }}>
                    {new Date(evt.timestamp).toLocaleTimeString('vi-VN')}
                  </Text>
                </View>
              </View>
            ))}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: { padding: 18, paddingBottom: 32 },
  headerTitle: { fontSize: 22, fontWeight: '800', marginBottom: 14 },
  stateChip: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
    marginBottom: 8,
  },
  stateChipText: { fontSize: 11, fontWeight: '800' },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderRadius: 12,
    borderWidth: 1,
    marginTop: 8,
  },
  evtBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  card: {
    borderRadius: 22,
    padding: 18,
    borderWidth: 1,
    marginBottom: 14,
  },
  lockHero: {
    alignItems: 'center',
    marginBottom: 16,
  },
  bigCircle: {
    width: 88,
    height: 88,
    borderRadius: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  lockStateTitle: { fontSize: 20, fontWeight: '800' },
  lockStateSub: { fontSize: 13, marginTop: 4, textAlign: 'center' },
  lockMeta: { fontSize: 11, marginTop: 6 },
  defaultPinBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 12,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 14,
  },
  smallIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionTitle: { fontSize: 16, fontWeight: '800' },
  fieldGroup: { marginBottom: 12 },
  label: { fontSize: 12, fontWeight: '600', marginBottom: 6 },
  input: {
    height: 46,
    borderRadius: 13,
    borderWidth: 1,
    paddingHorizontal: 14,
    fontSize: 15,
  },
  primaryBtn: {
    height: 48,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 4,
  },
  primaryBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
});
