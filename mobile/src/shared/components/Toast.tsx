import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSmartHome } from '@/src/store/SmartHomeContext';
import { useColors } from '@/src/hooks/useColors';

export function Toast() {
  const { toast } = useSmartHome();
  const colors = useColors();
  const insets = useSafeAreaInsets();

  if (!toast) return null;

  const bgColor =
    toast.tone === 'error'
      ? colors.error
      : toast.tone === 'success'
        ? colors.primary
        : colors.navy;

  const iconName =
    toast.tone === 'error'
      ? 'alert-circle'
      : toast.tone === 'success'
        ? 'checkmark-circle'
        : 'information-circle';

  return (
    <View style={[styles.container, { top: insets.top + 10 }]} pointerEvents="none">
      <View style={[styles.pill, { backgroundColor: bgColor }]}>
        <Ionicons name={iconName} size={18} color="#FFFFFF" />
        <Text style={styles.text} numberOfLines={2}>
          {toast.text}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    left: 16,
    right: 16,
    zIndex: 999,
    alignItems: 'center',
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 6,
    maxWidth: 460,
  },
  text: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
    flexShrink: 1,
  },
});
