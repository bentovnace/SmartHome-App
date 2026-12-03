import { Tabs, useRouter } from 'expo-router';
import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { HapticTab } from '@/components/haptic-tab';
import { useColors } from '@/src/hooks/useColors';
import { useSmartHome } from '@/src/store/SmartHomeContext';

export default function TabLayout() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const colors = useColors();
  const router = useRouter();
  const { sensors, connectionMode, wsConnected, isKitOffline } = useSmartHome();

  const isOnline = (connectionMode === 'backend' ? wsConnected : true) && !isKitOffline;

  const renderHeaderRight = () => (
    <View style={styles.headerRightRow}>
      <View
        style={[
          styles.connChip,
          { backgroundColor: isOnline ? '#DCFCE7' : '#FEE2E2' },
        ]}
      >
        <View
          style={[
            styles.connDot,
            { backgroundColor: isOnline ? '#16A34A' : '#EF4444' },
          ]}
        />
        <Text
          style={{
            fontSize: 11,
            fontWeight: '700',
            color: isOnline ? '#15803D' : '#B91C1C',
          }}
        >
          {isOnline ? 'Online' : 'Offline'}
        </Text>
      </View>

      <TouchableOpacity
        onPress={() => router.push('/(tabs)/alerts')}
        style={[
          styles.headerIconBtn,
          { backgroundColor: sensors.fireAlertActive ? colors.errorBg : colors.surfaceAlt },
        ]}
        activeOpacity={0.75}
      >
        <Ionicons
          name={sensors.fireAlertActive ? 'flame' : 'notifications-outline'}
          size={19}
          color={sensors.fireAlertActive ? colors.error : colors.textDark}
        />
        {sensors.fireAlertActive && <View style={[styles.bellDot, { backgroundColor: colors.error }]} />}
      </TouchableOpacity>
    </View>
  );

  return (
    <Tabs
      safeAreaInsets={{ bottom: 0 }}
      screenOptions={{
        headerShown: true,
        headerStyle: {
          backgroundColor: colors.surface,
          elevation: 2,
          shadowColor: '#0F2230',
          shadowOpacity: 0.06,
          shadowRadius: 4,
          borderBottomWidth: 1,
          borderBottomColor: colors.border,
        },
        headerTitleStyle: {
          color: colors.textDark,
          fontSize: 18,
          fontWeight: '700',
        },
        headerTitleAlign: 'left',
        headerRight: renderHeaderRight,
        tabBarButton: HapticTab,
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopWidth: 1,
          borderTopColor: colors.border,
          paddingTop: 6,
          height: 68 + insets.bottom,
          paddingBottom: Math.max(6, insets.bottom),
          elevation: 8,
        },
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarLabelStyle: styles.tabBarLabel,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: t('nav.home'),
          headerTitle: 'SmartHome',
          tabBarIcon: ({ color, focused }) => (
            <View
              style={[
                styles.md3Indicator,
                focused && { backgroundColor: colors.primaryLight },
              ]}
            >
              <Ionicons name={focused ? 'home' : 'home-outline'} size={21} color={color} />
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="stats"
        options={{
          title: t('nav.stats'),
          headerTitle: t('stats.title'),
          tabBarIcon: ({ color, focused }) => (
            <View
              style={[
                styles.md3Indicator,
                focused && { backgroundColor: colors.primaryLight },
              ]}
            >
              <Ionicons
                name={focused ? 'bar-chart' : 'bar-chart-outline'}
                size={21}
                color={color}
              />
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="lock"
        options={{
          title: t('nav.lock'),
          headerTitle: t('lock.title'),
          tabBarIcon: ({ color, focused }) => (
            <View
              style={[
                styles.md3Indicator,
                focused && { backgroundColor: colors.primaryLight },
              ]}
            >
              <Ionicons
                name={focused ? 'lock-closed' : 'lock-closed-outline'}
                size={21}
                color={color}
              />
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="alerts"
        options={{
          title: t('nav.alerts'),
          headerTitle: t('alerts.title'),
          tabBarBadge: sensors.fireAlertActive ? '!' : undefined,
          tabBarBadgeStyle: { backgroundColor: colors.error, color: '#FFFFFF', fontSize: 10 },
          tabBarIcon: ({ color, focused }) => (
            <View
              style={[
                styles.md3Indicator,
                focused && {
                  backgroundColor: sensors.fireAlertActive ? colors.errorBg : colors.primaryLight,
                },
              ]}
            >
              <Ionicons
                name={focused ? 'flame' : 'flame-outline'}
                size={21}
                color={sensors.fireAlertActive ? colors.error : color}
              />
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: t('nav.settings'),
          headerTitle: t('settings.title'),
          tabBarIcon: ({ color, focused }) => (
            <View
              style={[
                styles.md3Indicator,
                focused && { backgroundColor: colors.primaryLight },
              ]}
            >
              <Ionicons
                name={focused ? 'settings' : 'settings-outline'}
                size={21}
                color={color}
              />
            </View>
          ),
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  headerRightRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginRight: 14,
  },
  connChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 12,
  },
  connDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  headerIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  bellDot: {
    position: 'absolute',
    top: 7,
    right: 8,
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  tabBarLabel: {
    fontSize: 11,
    fontWeight: '700',
    marginTop: 2,
  },
  md3Indicator: {
    width: 56,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
