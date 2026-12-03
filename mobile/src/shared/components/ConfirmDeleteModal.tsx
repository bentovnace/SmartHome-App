import React from 'react';
import { Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { useColors } from '@/src/hooks/useColors';

interface ConfirmDeleteModalProps {
  visible: boolean;
  deviceName?: string;
  onCancel: () => void;
  onConfirm: () => void;
}

export function ConfirmDeleteModal({
  visible,
  deviceName,
  onCancel,
  onConfirm,
}: ConfirmDeleteModalProps) {
  const { t } = useTranslation();
  const colors = useColors();

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={[styles.backdrop, { backgroundColor: colors.overlay }]}>
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={[styles.iconWrap, { backgroundColor: colors.errorBg }]}>
            <Ionicons name="trash-outline" size={24} color={colors.error} />
          </View>
          <Text style={[styles.title, { color: colors.textDark }]}>
            {t('device.deleteConfirmTitle')}
          </Text>
          <Text style={[styles.message, { color: colors.textMuted }]}>
            {deviceName ? `"${deviceName}" — ` : ''}
            {t('device.deleteConfirmMsg')}
          </Text>
          <View style={styles.actions}>
            <TouchableOpacity
              style={[
                styles.btn,
                { backgroundColor: colors.surfaceAlt, borderColor: colors.border, borderWidth: 1 },
              ]}
              onPress={onCancel}
            >
              <Text style={[styles.btnText, { color: colors.textDark }]}>{t('device.cancel')}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.btn, { backgroundColor: colors.error }]}
              onPress={onConfirm}
            >
              <Text style={[styles.btnText, { color: '#FFFFFF' }]}>{t('device.deleteBtn')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 380,
    borderRadius: 22,
    padding: 20,
    borderWidth: 1,
    alignItems: 'center',
  },
  iconWrap: {
    width: 52,
    height: 52,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  title: { fontSize: 17, fontWeight: '800', textAlign: 'center' },
  message: { fontSize: 13, textAlign: 'center', marginTop: 6, marginBottom: 18 },
  actions: { flexDirection: 'row', gap: 10, width: '100%' },
  btn: {
    flex: 1,
    height: 44,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnText: { fontSize: 14, fontWeight: '700' },
});
