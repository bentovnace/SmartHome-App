import React, { useState } from 'react';
import {
  ActivityIndicator,
  Modal,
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
import { SmokeGasGauge } from '@/src/shared/components/SensorGauges';
import { Toggle } from '@/src/shared/components/Toggle';
import type { RuleAction, RuleOperator, RuleSensor } from '@/src/types/smarthome';

export default function AlertsScreen() {
  const { t } = useTranslation();
  const colors = useColors();
  const {
    devices,
    sensors,
    alerts,
    automationRules,
    muteBuzzer,
    unmuteBuzzer,
    resolveFireAlert,
    addRule,
    updateRule,
    removeRule,
    showToast,
  } = useSmartHome();
  const [busy, setBusy] = useState(false);

  const [ruleModalOpen, setRuleModalOpen] = useState(false);
  const [ruleName, setRuleName] = useState('');
  const [ruleSensor, setRuleSensor] = useState<RuleSensor>('smokeLevel');
  const [ruleOp, setRuleOp] = useState<RuleOperator>('>=');
  const [ruleThreshold, setRuleThreshold] = useState('200');
  const [ruleAction, setRuleAction] = useState<RuleAction>('fire_alert');
  const [ruleTargetDeviceId, setRuleTargetDeviceId] = useState(devices[0]?.id || '');
  const [ruleSms, setRuleSms] = useState(false);
  const [ruleEmail, setRuleEmail] = useState(true);
  const [ruleMessenger, setRuleMessenger] = useState(true);

  const handleResolve = async () => {
    setBusy(true);
    try {
      await resolveFireAlert();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Lỗi tắt cảnh báo', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveRule = async () => {
    const num = Number(ruleThreshold);
    if (!ruleName.trim() || Number.isNaN(num)) {
      showToast('Vui lòng nhập tên quy tắc và ngưỡng số hợp lệ.', 'error');
      return;
    }
    try {
      await addRule({
        name: ruleName.trim(),
        sensor: ruleSensor,
        operator: ruleOp,
        threshold: num,
        action: ruleAction,
        targetDeviceId: ruleAction === 'fire_alert' ? null : ruleTargetDeviceId || null,
        sendSms: ruleAction === 'fire_alert' ? ruleSms : false,
        sendEmail: ruleAction === 'fire_alert' ? ruleEmail : false,
        sendMessenger: ruleAction === 'fire_alert' ? ruleMessenger : false,
        enabled: true,
      });
      setRuleName('');
      setRuleModalOpen(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Không thể tạo quy tắc', 'error');
    }
  };

  return (
    <View style={[styles.safe, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <SmokeGasGauge
          smokeLevel={sensors.smokeLevel}
          gasLevel={sensors.gasLevel}
          alarmState={sensors.alarmState}
          warmupRemainingSec={sensors.warmupRemainingSec}
          sensorFault={sensors.sensorFault}
          flameDetected={sensors.flameDetected}
          fireAlertActive={sensors.fireAlertActive}
        />

        {/* Fire / Gas Safety Hero Card */}
        <View
          style={[
            styles.card,
            {
              backgroundColor: sensors.fireAlertActive ? colors.errorBg : colors.surface,
              borderColor: sensors.fireAlertActive ? colors.error : colors.border,
            },
          ]}
        >
          <View style={styles.heroRow}>
            <View
              style={[
                styles.heroIcon,
                {
                  backgroundColor: sensors.fireAlertActive ? colors.error : colors.primaryLight,
                },
              ]}
            >
              <Ionicons
                name={sensors.fireAlertActive ? 'flame' : 'shield-checkmark'}
                size={30}
                color={sensors.fireAlertActive ? '#FFFFFF' : colors.primary}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text
                style={[
                  styles.heroTitle,
                  { color: sensors.fireAlertActive ? colors.error : colors.textDark },
                ]}
              >
                {sensors.alarmState === 'ALARM_GAS'
                  ? 'BÁO ĐỘNG RÒ RỈ KHÍ GAS!'
                  : sensors.fireAlertActive
                    ? t('alerts.dangerTitle')
                    : sensors.sensorFault
                      ? 'CẢNH BÁO LỖI CẢM BIẾN'
                      : t('alerts.safeTitle')}
              </Text>
              <Text style={[styles.heroSub, { color: colors.textMuted }]}>
                {sensors.fireAlertActive
                  ? sensors.buzzerMuted
                    ? 'Còi đã tắt tạm thời, trạng thái báo động vẫn giữ cho đến khi an toàn.'
                    : 'Còi báo động đang kêu • Cửa thoát hiểm tự động mở khi nhiệt độ và khói vượt ngưỡng.'
                  : 'Cảnh báo khi Gas/Khói ≥ 120 (mức 0–500) hoặc Nhiệt ≥ 45°C • Báo cháy khi Khói ≥ 200 hoặc Nhiệt ≥ 57°C.'}
              </Text>
            </View>
          </View>

          {(sensors.fireAlertActive || sensors.sensorFault) && (
            <View style={styles.actionsCol}>
              {sensors.fireAlertActive && (!sensors.buzzerMuted ? (
                <TouchableOpacity
                  style={[styles.actionBtn, { backgroundColor: '#D97706' }]}
                  onPress={() => muteBuzzer().catch(() => {})}
                  disabled={busy}
                >
                  <Ionicons name="volume-mute-outline" size={18} color="#FFFFFF" />
                  <Text style={styles.actionText}>Tắt còi cảnh báo</Text>
                </TouchableOpacity>
              ) : (
                <TouchableOpacity
                  style={[styles.actionBtn, { backgroundColor: '#0284C7' }]}
                  onPress={() => unmuteBuzzer().catch(() => {})}
                  disabled={busy}
                >
                  <Ionicons name="volume-high-outline" size={18} color="#FFFFFF" />
                  <Text style={styles.actionText}>Bật lại còi cảnh báo</Text>
                </TouchableOpacity>
              ))}
              <TouchableOpacity
                style={[styles.actionBtn, { backgroundColor: colors.primary }]}
                onPress={handleResolve}
                disabled={busy}
              >
                {busy ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <>
                    <Ionicons name="checkmark-circle-outline" size={18} color="#FFFFFF" />
                    <Text style={styles.actionText}>Đưa hệ thống về an toàn</Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          )}
        </View>

        {/* Automation Rules */}
        <View style={styles.sectionHeaderRow}>
          <Text style={[styles.sectionHeading, { color: colors.textDark }]}>
            Quy tắc Tự động & Ngưỡng cháy
          </Text>
          <TouchableOpacity
            onPress={() => setRuleModalOpen(true)}
            style={[styles.addRulePill, { backgroundColor: colors.primary }]}
          >
            <Ionicons name="add" size={15} color="#FFFFFF" />
            <Text style={styles.addRuleText}>Thêm</Text>
          </TouchableOpacity>
        </View>

        {automationRules.map((rule) => {
          const sensorLabel =
            rule.sensor === 'smokeLevel'
              ? 'Khói'
              : rule.sensor === 'gasLevel'
                ? 'Khí Gas'
                : rule.sensor === 'temperature'
                  ? 'Nhiệt độ'
                  : 'Độ ẩm';
          const unit =
            rule.sensor === 'smokeLevel' || rule.sensor === 'gasLevel'
              ? '(0–500)'
              : rule.sensor === 'temperature'
                ? '°C'
                : '%';
          const targetDev = devices.find((d) => d.id === rule.targetDeviceId);
          const actionText =
            rule.action === 'fire_alert'
              ? `Báo cháy${rule.sendMessenger !== false ? ' + Messenger' : ''}${rule.sendEmail ? ' + Email' : ''}${rule.sendSms ? ' + SMS' : ''}`
              : `${rule.action === 'turn_on_device' ? 'Bật' : 'Tắt'} ${targetDev?.name || 'thiết bị'}`;

          return (
            <View
              key={rule.id}
              style={[
                styles.ruleCard,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <View style={{ flex: 1, paddingRight: 10 }}>
                <Text style={[styles.ruleTitle, { color: colors.textDark }]}>{rule.name}</Text>
                <Text style={[styles.ruleCondition, { color: colors.primary }]}>
                  Khi {sensorLabel} {rule.operator} {rule.threshold} {unit} → {actionText}
                </Text>
              </View>
              <View style={styles.ruleControls}>
                <Toggle
                  checked={rule.enabled}
                  onChange={(val) => updateRule(rule.id, { enabled: val })}
                />
                <TouchableOpacity onPress={() => removeRule(rule.id)} style={{ padding: 4 }}>
                  <Ionicons name="trash-outline" size={18} color={colors.error} />
                </TouchableOpacity>
              </View>
            </View>
          );
        })}

        {/* Alert & SMS/Email Delivery Log */}
        <Text style={[styles.sectionHeading, { color: colors.textDark, marginTop: 10 }]}>
          {t('alerts.historyTitle')}
        </Text>

        {alerts.length === 0 ? (
          <View
            style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}
          >
            <Text style={[styles.emptyText, { color: colors.textMuted }]}>
              {t('alerts.noAlerts')}
            </Text>
          </View>
        ) : (
          alerts.map((alert) => (
            <View
              key={alert.id}
              style={[
                styles.card,
                {
                  backgroundColor: colors.surface,
                  borderColor: alert.resolved ? colors.border : colors.error,
                },
              ]}
            >
              <View style={styles.alertHeader}>
                <View style={styles.alertTitleRow}>
                  <Ionicons
                    name={alert.resolved ? 'checkmark-circle' : 'flame'}
                    size={18}
                    color={alert.resolved ? colors.primary : colors.error}
                  />
                  <Text style={[styles.alertMsg, { color: colors.textDark }]}>{alert.message}</Text>
                </View>
                <Text style={[styles.alertTime, { color: colors.textMuted }]}>
                  {new Date(alert.createdAt).toLocaleString('vi-VN')}
                </Text>
              </View>

              <Text style={[styles.alertTelemetry, { color: colors.textMuted }]}>
                {alert.temperature.toFixed(1)}°C • {alert.humidity.toFixed(1)}% • Khói{' '}
                {alert.smokeLevel}/500 • Gas {alert.gasLevel ?? 0}/500
              </Text>

              {alert.notifications.map((receipt, idx) => (
                <View
                  key={`${alert.id}-${receipt.channel}-${idx}`}
                  style={[styles.receiptBox, { backgroundColor: colors.surfaceAlt }]}
                >
                  <View style={styles.receiptTop}>
                    <Ionicons
                      name={
                        receipt.channel === 'messenger'
                          ? 'chatbubbles-outline'
                          : receipt.channel === 'push'
                            ? 'notifications-outline'
                            : receipt.channel === 'sms'
                              ? 'chatbubble-ellipses-outline'
                              : 'mail-outline'
                      }
                      size={15}
                      color={colors.primary}
                    />
                    <Text style={[styles.receiptChannel, { color: colors.textDark }]}>
                      {receipt.channel === 'messenger'
                        ? 'Messenger'
                        : receipt.channel === 'push'
                          ? 'App Push'
                          : receipt.channel === 'sms'
                            ? 'SMS'
                            : 'Email'}{' '}
                      → {receipt.recipient}
                    </Text>
                    <View
                      style={[
                        styles.modeTag,
                        {
                          backgroundColor:
                            receipt.status === 'sent' ? colors.primaryLight : colors.errorBg,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          fontSize: 10,
                          fontWeight: '700',
                          color: receipt.status === 'sent' ? colors.primary : colors.error,
                        }}
                      >
                        {receipt.status === 'sent' ? 'ĐÃ GỬI' : 'LỖI'}
                      </Text>
                    </View>
                  </View>
                  <Text style={[styles.receiptDetail, { color: colors.textMuted }]}>
                    {receipt.detail}
                  </Text>
                </View>
              ))}
            </View>
          ))
        )}
      </ScrollView>

      {/* Add Automation Rule Modal */}
      <Modal
        visible={ruleModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setRuleModalOpen(false)}
      >
        <View style={[styles.modalBackdrop, { backgroundColor: colors.overlay }]}>
          <View
            style={[styles.modalCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
          >
            <Text style={[styles.modalTitle, { color: colors.textDark }]}>
              Tạo quy tắc tự động mới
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
              value={ruleName}
              onChangeText={setRuleName}
              placeholder="Tên quy tắc (vd: Tự bật quạt khi nóng)"
              placeholderTextColor={colors.textMuted}
            />

            <Text style={[styles.modalLabel, { color: colors.textMuted }]}>Cảm biến theo dõi</Text>
            <View style={styles.chipsRow}>
              {(
                [
                  { key: 'smokeLevel', label: 'Khói (0–500)' },
                  { key: 'gasLevel', label: 'Khí Gas (0–500)' },
                  { key: 'temperature', label: 'Nhiệt độ (°C)' },
                  { key: 'humidity', label: 'Độ ẩm (%)' },
                ] as const
              ).map((s) => (
                <TouchableOpacity
                  key={s.key}
                  onPress={() => setRuleSensor(s.key)}
                  style={[
                    styles.chipBtn,
                    { backgroundColor: ruleSensor === s.key ? colors.primary : colors.surfaceAlt },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: '700',
                      color: ruleSensor === s.key ? '#FFFFFF' : colors.textDark,
                    }}
                  >
                    {s.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <View style={styles.opRow}>
              {(['>=', '<='] as const).map((op) => (
                <TouchableOpacity
                  key={op}
                  onPress={() => setRuleOp(op)}
                  style={[
                    styles.opBtn,
                    { backgroundColor: ruleOp === op ? colors.primary : colors.surfaceAlt },
                  ]}
                >
                  <Text
                    style={{
                      fontWeight: '800',
                      color: ruleOp === op ? '#FFFFFF' : colors.textDark,
                    }}
                  >
                    {op}
                  </Text>
                </TouchableOpacity>
              ))}
              <TextInput
                style={[
                  styles.input,
                  {
                    flex: 1,
                    marginBottom: 0,
                    borderColor: colors.border,
                    backgroundColor: colors.surfaceAlt,
                    color: colors.textDark,
                  },
                ]}
                value={ruleThreshold}
                onChangeText={setRuleThreshold}
                keyboardType="decimal-pad"
                placeholder="Ngưỡng"
              />
            </View>

            <Text style={[styles.modalLabel, { color: colors.textMuted }]}>Hành động</Text>
            <View style={styles.chipsRow}>
              {(
                [
                  { key: 'fire_alert', label: 'Báo cháy + Thông báo' },
                  { key: 'turn_on_device', label: 'Bật thiết bị' },
                  { key: 'turn_off_device', label: 'Tắt thiết bị' },
                ] as const
              ).map((act) => (
                <TouchableOpacity
                  key={act.key}
                  onPress={() => setRuleAction(act.key)}
                  style={[
                    styles.chipBtn,
                    { backgroundColor: ruleAction === act.key ? colors.primary : colors.surfaceAlt },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: '700',
                      color: ruleAction === act.key ? '#FFFFFF' : colors.textDark,
                    }}
                  >
                    {act.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            {ruleAction === 'fire_alert' ? (
              <View style={styles.chipsRow}>
                <TouchableOpacity
                  onPress={() => setRuleMessenger((v) => !v)}
                  style={[
                    styles.chipBtn,
                    { backgroundColor: ruleMessenger ? colors.navy : colors.surfaceAlt },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: '700',
                      color: ruleMessenger ? '#FFF' : colors.textDark,
                    }}
                  >
                    Gửi Messenger
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => setRuleSms((v) => !v)}
                  style={[
                    styles.chipBtn,
                    { backgroundColor: ruleSms ? colors.navy : colors.surfaceAlt },
                  ]}
                >
                  <Text style={{ fontSize: 12, fontWeight: '700', color: ruleSms ? '#FFF' : colors.textDark }}>
                    Gửi SMS
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => setRuleEmail((v) => !v)}
                  style={[
                    styles.chipBtn,
                    { backgroundColor: ruleEmail ? colors.navy : colors.surfaceAlt },
                  ]}
                >
                  <Text style={{ fontSize: 12, fontWeight: '700', color: ruleEmail ? '#FFF' : colors.textDark }}>
                    Gửi Email
                  </Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View style={styles.chipsRow}>
                {devices.map((dev) => (
                  <TouchableOpacity
                    key={dev.id}
                    onPress={() => setRuleTargetDeviceId(dev.id)}
                    style={[
                      styles.chipBtn,
                      {
                        backgroundColor:
                          ruleTargetDeviceId === dev.id ? colors.navy : colors.surfaceAlt,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        fontSize: 11,
                        fontWeight: '700',
                        color: ruleTargetDeviceId === dev.id ? '#FFFFFF' : colors.textDark,
                      }}
                    >
                      {dev.name}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={[styles.modalBtn, { backgroundColor: colors.surfaceAlt }]}
                onPress={() => setRuleModalOpen(false)}
              >
                <Text style={{ fontWeight: '700', color: colors.textDark }}>Hủy</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalBtn, { backgroundColor: colors.primary }]}
                onPress={handleSaveRule}
              >
                <Text style={{ fontWeight: '700', color: '#FFFFFF' }}>Lưu quy tắc</Text>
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
  content: { padding: 16, paddingBottom: 32 },
  headerTitle: { fontSize: 22, fontWeight: '800', marginBottom: 14 },
  card: {
    borderRadius: 22,
    padding: 18,
    borderWidth: 1,
    marginBottom: 14,
  },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 14 },
  heroIcon: {
    width: 56,
    height: 56,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroTitle: { fontSize: 17, fontWeight: '800' },
  heroSub: { fontSize: 12, marginTop: 3 },
  actionsCol: { gap: 10 },
  actionBtn: {
    height: 46,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  actionText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
    marginTop: 4,
  },
  sectionHeading: { fontSize: 15, fontWeight: '800', flex: 1 },
  addRulePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
  },
  addRuleText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  ruleCard: {
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    marginBottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  ruleTitle: { fontSize: 14, fontWeight: '700' },
  ruleCondition: { fontSize: 12, fontWeight: '600', marginTop: 3 },
  ruleControls: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  emptyText: { fontSize: 13, textAlign: 'center', paddingVertical: 10 },
  alertHeader: { marginBottom: 6 },
  alertTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  alertMsg: { fontSize: 14, fontWeight: '700', flex: 1 },
  alertTime: { fontSize: 11, marginTop: 3 },
  alertTelemetry: { fontSize: 12, marginBottom: 10 },
  receiptBox: { padding: 10, borderRadius: 12, marginTop: 6 },
  receiptTop: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 3 },
  receiptChannel: { fontSize: 12, fontWeight: '700', flex: 1 },
  modeTag: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6 },
  receiptDetail: { fontSize: 11 },
  modalBackdrop: { flex: 1, justifyContent: 'center', padding: 18 },
  modalCard: {
    borderRadius: 22,
    padding: 18,
    borderWidth: 1,
    maxWidth: 440,
    width: '100%',
    alignSelf: 'center',
  },
  modalTitle: { fontSize: 17, fontWeight: '800', marginBottom: 12 },
  modalLabel: { fontSize: 12, fontWeight: '600', marginBottom: 6, marginTop: 8 },
  input: {
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 14,
    marginBottom: 8,
  },
  chipsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginBottom: 8 },
  chipBtn: { paddingHorizontal: 10, paddingVertical: 7, borderRadius: 10 },
  opRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 },
  opBtn: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  modalActions: { flexDirection: 'row', gap: 10, marginTop: 12 },
  modalBtn: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
