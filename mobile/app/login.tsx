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
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { useColors } from '@/src/hooks/useColors';
import { useSmartHome } from '@/src/store/SmartHomeContext';
import { OklahomeArcsDecoration, OklahomeLogo } from '@/src/shared/components/OklahomeLogo';

export default function LoginScreen() {
  const { t } = useTranslation();
  const colors = useColors();
  const { login, register, showToast } = useSmartHome();

  const [isSignUp, setIsSignUp] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async () => {
    setSubmitting(true);
    try {
      if (isSignUp) {
        await register({ email, password, phone });
      } else {
        await login(email, password);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Đăng nhập thất bại', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={styles.logoWrap}>
              <OklahomeLogo size={68} />
            </View>

            <Text style={[styles.title, { color: colors.textDark }]}>
              {isSignUp ? t('auth.createAccount') : t('auth.welcomeBack')}
            </Text>
            <Text style={[styles.subtitle, { color: colors.textMuted }]}>
              {isSignUp ? t('auth.createSubtitle') : t('auth.welcomeSubtitle')}
            </Text>

            <View style={styles.fieldGroup}>
              <Text style={[styles.label, { color: colors.primary }]}>{t('auth.email')}</Text>
              <TextInput
                style={[
                  styles.input,
                  {
                    borderColor: colors.primary + '55',
                    color: colors.textDark,
                    backgroundColor: colors.surfaceAlt,
                  },
                ]}
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                placeholder="Email hoặc tên tài khoản (vd: user1)"
                placeholderTextColor={colors.textMuted}
              />
            </View>

            <View style={styles.fieldGroup}>
              <Text style={[styles.label, { color: colors.primary }]}>{t('auth.password')}</Text>
              <View
                style={[
                  styles.passwordRow,
                  {
                    borderColor: colors.primary + '55',
                    backgroundColor: colors.surfaceAlt,
                  },
                ]}
              >
                <TextInput
                  style={[styles.passwordInput, { color: colors.textDark }]}
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry={!showPassword}
                  placeholder="••••••"
                  placeholderTextColor={colors.textMuted}
                />
                <TouchableOpacity
                  onPress={() => setShowPassword((prev) => !prev)}
                  style={styles.eyeBtn}
                >
                  <Ionicons
                    name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                    size={20}
                    color={colors.textMuted}
                  />
                </TouchableOpacity>
              </View>
            </View>

            {isSignUp && (
              <View style={styles.fieldGroup}>
                <Text style={[styles.label, { color: colors.primary }]}>{t('auth.phone')}</Text>
                <TextInput
                  style={[
                    styles.input,
                    {
                      borderColor: colors.primary + '55',
                      color: colors.textDark,
                      backgroundColor: colors.surfaceAlt,
                    },
                  ]}
                  value={phone}
                  onChangeText={setPhone}
                  keyboardType="phone-pad"
                  placeholder="+84901234567"
                  placeholderTextColor={colors.textMuted}
                />
              </View>
            )}

            <TouchableOpacity
              style={[styles.submitBtn, { backgroundColor: colors.primary }]}
              onPress={handleSubmit}
              disabled={submitting}
              activeOpacity={0.85}
            >
              {submitting ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.submitText}>
                  {isSignUp ? t('auth.signUp') : t('auth.signIn')}
                </Text>
              )}
            </TouchableOpacity>

            {!isSignUp && (
              <TouchableOpacity
                style={[
                  styles.quickFillBtn,
                  {
                    backgroundColor: colors.primaryLight,
                    borderColor: colors.primary + '55',
                  },
                ]}
                onPress={() => {
                  setEmail('user1');
                  setPassword('123456');
                }}
                activeOpacity={0.8}
              >
                <Ionicons name="hardware-chip-outline" size={16} color={colors.primary} />
                <Text style={[styles.quickFillText, { color: colors.primary }]}>
                  Điền sẵn user1 (Phần cứng STM32 + ESP8266)
                </Text>
              </TouchableOpacity>
            )}

            <View style={styles.switchRow}>
              <Text style={[styles.switchLabel, { color: colors.textMuted }]}>
                {isSignUp ? t('auth.hasAccount') : t('auth.noAccount')}
              </Text>
              <TouchableOpacity onPress={() => setIsSignUp((prev) => !prev)}>
                <Text style={[styles.switchAction, { color: colors.primary }]}>
                  {isSignUp ? t('auth.signIn') : t('auth.signUp')}
                </Text>
              </TouchableOpacity>
            </View>
          </View>

          <View style={styles.arcsWrap}>
            <OklahomeArcsDecoration />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'space-between',
    paddingTop: 24,
    paddingHorizontal: 18,
  },
  card: {
    borderRadius: 28,
    padding: 24,
    borderWidth: 1,
    shadowColor: '#142B3B',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.06,
    shadowRadius: 16,
    elevation: 4,
    maxWidth: 460,
    width: '100%',
    alignSelf: 'center',
  },
  logoWrap: {
    alignItems: 'center',
    marginBottom: 14,
  },
  title: {
    fontSize: 24,
    fontWeight: '800',
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 13,
    textAlign: 'center',
    marginTop: 4,
    marginBottom: 22,
  },
  fieldGroup: {
    marginBottom: 14,
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 6,
    marginLeft: 4,
  },
  input: {
    height: 48,
    borderRadius: 14,
    borderWidth: 1.5,
    paddingHorizontal: 14,
    fontSize: 15,
  },
  passwordRow: {
    height: 48,
    borderRadius: 14,
    borderWidth: 1.5,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 14,
    paddingRight: 8,
  },
  passwordInput: {
    flex: 1,
    fontSize: 15,
    height: '100%',
  },
  eyeBtn: {
    padding: 6,
  },
  submitBtn: {
    height: 50,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
    shadowColor: '#0BB5AD',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.28,
    shadowRadius: 8,
    elevation: 4,
  },
  submitText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
  quickFillBtn: {
    marginTop: 12,
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 10,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  quickFillText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
    marginTop: 18,
  },
  switchLabel: {
    fontSize: 13,
  },
  switchAction: {
    fontSize: 13,
    fontWeight: '700',
  },
  arcsWrap: {
    marginTop: 20,
    marginHorizontal: -18,
  },
});
