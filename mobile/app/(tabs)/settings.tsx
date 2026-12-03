import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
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

export default function SettingsScreen() {
  const { t } = useTranslation();
  const colors = useColors();
  const {
    user,
    language,
    darkMode,
    updateProfile,
    setLanguage,
    setDarkMode,
    logout,
    showToast,
  } = useSmartHome();

  const [alertEmail, setAlertEmail] = useState(user?.alertEmail || user?.email || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [emailEnabled, setEmailEnabled] = useState(user?.emailEnabled ?? true);
  const [smsEnabled, setSmsEnabled] = useState(user?.smsEnabled ?? true);
  const [savingProfile, setSavingProfile] = useState(false);

  useEffect(() => {
    setAlertEmail(user?.alertEmail || user?.email || '');
    setPhone(user?.phone || '');
    setEmailEnabled(user?.emailEnabled ?? true);
    setSmsEnabled(user?.smsEnabled ?? true);
  }, [user]);

  const handleSaveProfile = async () => {
    setSavingProfile(true);
    try {
      await updateProfile({
        alertEmail: alertEmail.trim(),
        phone: phone.trim(),
        emailEnabled,
        smsEnabled,
      });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Lưu thất bại', 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  return (
    <View style={[styles.safe, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* Fire Notification Contacts (Email & SMS) */}
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={styles.sectionHeader}>
            <View style={[styles.sectionIcon, { backgroundColor: colors.primaryLight }]}>
              <Ionicons name="notifications-outline" size={18} color={colors.primary} />
            </View>
            <Text style={[styles.sectionTitle, { color: colors.textDark, marginBottom: 0 }]}>
              {t('settings.profileSection')}
            </Text>
          </View>

          <View style={styles.fieldGroup}>
            <Text style={[styles.label, { color: colors.textMuted }]}>
              {t('settings.alertEmail')}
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
              value={alertEmail}
              onChangeText={setAlertEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              placeholder="you@gmail.com"
              placeholderTextColor={colors.textMuted}
            />
          </View>

          <View style={styles.fieldGroup}>
            <Text style={[styles.label, { color: colors.textMuted }]}>
              {t('settings.alertPhone')}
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
              value={phone}
              onChangeText={setPhone}
              keyboardType="phone-pad"
              placeholder="+84901234567"
              placeholderTextColor={colors.textMuted}
            />
          </View>

          <View style={styles.toggleRow}>
            <Text style={[styles.toggleLabel, { color: colors.textDark }]}>
              {t('settings.enableEmail')}
            </Text>
            <Toggle checked={emailEnabled} onChange={setEmailEnabled} />
          </View>
          <View style={styles.toggleRow}>
            <Text style={[styles.toggleLabel, { color: colors.textDark }]}>
              {t('settings.enableSms')}
            </Text>
            <Toggle checked={smsEnabled} onChange={setSmsEnabled} />
          </View>

          <TouchableOpacity
            style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
            onPress={handleSaveProfile}
            disabled={savingProfile}
          >
            {savingProfile ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.primaryBtnText}>{t('settings.saveProfile')}</Text>
            )}
          </TouchableOpacity>
        </View>

        {/* Preferences & Account */}
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={styles.sectionHeader}>
            <View style={[styles.sectionIcon, { backgroundColor: colors.primaryLight }]}>
              <Ionicons name="options-outline" size={18} color={colors.primary} />
            </View>
            <Text style={[styles.sectionTitle, { color: colors.textDark, marginBottom: 0 }]}>
              Giao diện & Tài khoản
            </Text>
          </View>

          <View style={styles.toggleRow}>
            <Text style={[styles.toggleLabel, { color: colors.textDark }]}>
              {t('settings.language')}
            </Text>
            <View style={styles.langRow}>
              {(['vi', 'en'] as const).map((lang) => (
                <TouchableOpacity
                  key={lang}
                  onPress={() => setLanguage(lang)}
                  style={[
                    styles.langChip,
                    {
                      backgroundColor: language === lang ? colors.primary : colors.surfaceAlt,
                    },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: '700',
                      color: language === lang ? '#FFFFFF' : colors.textDark,
                    }}
                  >
                    {lang.toUpperCase()}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          <View style={styles.toggleRow}>
            <Text style={[styles.toggleLabel, { color: colors.textDark }]}>
              {t('settings.darkMode')}
            </Text>
            <Toggle checked={darkMode} onChange={setDarkMode} />
          </View>

          <TouchableOpacity
            style={[styles.logoutBtn, { backgroundColor: colors.errorBg }]}
            onPress={logout}
          >
            <Ionicons name="log-out-outline" size={18} color={colors.error} />
            <Text style={[styles.logoutText, { color: colors.error }]}>{t('auth.logout')}</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: { padding: 18, paddingBottom: 36, maxWidth: 720, width: '100%', alignSelf: 'center' },
  headerTitle: { fontSize: 22, fontWeight: '800', marginBottom: 14 },
  card: {
    borderRadius: 22,
    padding: 18,
    borderWidth: 1,
    marginBottom: 14,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 14,
  },
  sectionIcon: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionTitle: { fontSize: 16, fontWeight: '800', marginBottom: 12 },
  fieldGroup: { marginBottom: 12 },
  label: { fontSize: 12, fontWeight: '600', marginBottom: 6 },
  input: {
    height: 46,
    borderRadius: 13,
    borderWidth: 1,
    paddingHorizontal: 14,
    fontSize: 14,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
  },
  toggleLabel: { fontSize: 14, fontWeight: '600' },
  primaryBtn: {
    height: 46,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 10,
  },
  primaryBtnText: { color: '#FFFFFF', fontSize: 13.5, fontWeight: '700' },
  langRow: { flexDirection: 'row', gap: 8 },
  langChip: { paddingHorizontal: 14, paddingVertical: 6, borderRadius: 10 },
  logoutBtn: {
    marginTop: 14,
    height: 46,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  logoutText: { fontSize: 14, fontWeight: '700' },
});
