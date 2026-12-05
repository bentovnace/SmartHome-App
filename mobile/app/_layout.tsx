import { Stack, useRouter, useSegments } from 'expo-router';
import * as Notifications from 'expo-notifications';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect } from 'react';
import { ActivityIndicator, Platform, StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import 'react-native-reanimated';

import '@/src/config/i18n';
import { configureForegroundNotifications } from '@/src/services/pushNotifications';
import { Toast } from '@/src/shared/components/Toast';
import { SmartHomeProvider, useSmartHome } from '@/src/store/SmartHomeContext';
import { useColors } from '@/src/hooks/useColors';

configureForegroundNotifications();

function RootNavigator() {
  const { hydrated, user, darkMode } = useSmartHome();
  const segments = useSegments();
  const router = useRouter();
  const colors = useColors();

  useEffect(() => {
    if (!hydrated) return;
    const inLogin = segments[0] === 'login';
    if (!user && !inLogin) {
      router.replace('/login');
    } else if (user && inLogin) {
      router.replace('/(tabs)');
    }
  }, [hydrated, router, segments, user]);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    const sub = Notifications.addNotificationResponseReceivedListener(() => {
      if (user) {
        router.push('/(tabs)/alerts');
      }
    });
    return () => sub.remove();
  }, [router, user]);

  const content = !hydrated ? (
    <View
      style={{
        flex: 1,
        backgroundColor: colors.background,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <ActivityIndicator size="large" color={colors.primary} />
    </View>
  ) : (
    <>
      <Stack screenOptions={{ headerShown: false, animation: 'slide_from_right' }}>
        <Stack.Screen name="login" />
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="device/[id]" />
      </Stack>
      <Toast />
      <StatusBar style={darkMode ? 'light' : 'dark'} />
    </>
  );

  if (Platform.OS === 'web') {
    return (
      <View
        style={[
          styles.webBackdrop,
          { backgroundColor: darkMode ? '#071018' : '#DCEEEF' },
        ]}
      >
        <View
          style={[
            styles.webPhoneShell,
            {
              backgroundColor: colors.background,
              borderColor: darkMode ? '#1F3445' : '#CBE4E4',
            },
          ]}
        >
          {content}
        </View>
      </View>
    );
  }

  return content;
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <SmartHomeProvider>
          <RootNavigator />
        </SmartHomeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  webBackdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    paddingHorizontal: 10,
  },
  webPhoneShell: {
    flex: 1,
    width: '100%',
    maxWidth: 420,
    maxHeight: 900,
    borderRadius: 28,
    borderWidth: 1.5,
    overflow: 'hidden',
    shadowColor: '#0F2230',
    shadowOffset: { width: 0, height: 18 },
    shadowOpacity: 0.16,
    shadowRadius: 32,
    elevation: 10,
  },
});
