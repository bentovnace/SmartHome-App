import React from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { useColors } from '@/src/hooks/useColors';

type ToggleProps = {
  checked: boolean;
  onChange: (checked: boolean) => void;
};

export function Toggle({ checked, onChange }: ToggleProps) {
  const colors = useColors();

  return (
    <TouchableOpacity
      activeOpacity={0.8}
      onPress={() => onChange(!checked)}
      accessibilityRole="switch"
      accessibilityState={{ checked }}
      style={[
        styles.track,
        {
          backgroundColor: checked ? colors.primary : '#CBD5E1',
        },
      ]}
    >
      <View
        style={[
          styles.thumb,
          { backgroundColor: colors.white },
          checked ? styles.thumbActive : styles.thumbInactive,
        ]}
      />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  track: {
    width: 48,
    height: 28,
    borderRadius: 14,
    padding: 3,
    justifyContent: 'center',
  },
  thumb: {
    width: 22,
    height: 22,
    borderRadius: 11,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.16,
    shadowRadius: 2,
  },
  thumbActive: {
    transform: [{ translateX: 20 }],
  },
  thumbInactive: {
    transform: [{ translateX: 0 }],
  },
});
