import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

export function OklahomeLogo({ size = 64 }: { size?: number }) {
  return (
    <View
      style={[
        styles.badge,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
        },
      ]}
    >
      <Svg width={size * 0.62} height={size * 0.62} viewBox="0 0 48 48">
        {/* Left/top teal half-ring */}
        <Circle
          cx="24"
          cy="24"
          r="15"
          stroke="#0BB5AD"
          strokeWidth="8"
          fill="none"
          strokeDasharray="55 45"
          strokeDashoffset="12"
          strokeLinecap="round"
        />
        {/* Right/bottom dark navy accent arc */}
        <Path
          d="M 24 9 A 15 15 0 0 1 39 24 A 15 15 0 0 1 24 39"
          stroke="#142B3B"
          strokeWidth="8"
          fill="none"
          strokeLinecap="round"
        />
      </Svg>
    </View>
  );
}

export function OklahomeArcsDecoration() {
  return (
    <Svg width="100%" height={110} viewBox="0 0 360 110" preserveAspectRatio="none">
      <Circle cx="30" cy="115" r="56" stroke="#53A9CA" strokeWidth="20" fill="none" />
      <Circle cx="115" cy="115" r="44" stroke="#0BB5AD" strokeWidth="18" fill="none" />
      <Circle cx="180" cy="122" r="64" stroke="#142B3B" strokeWidth="22" fill="none" />
      <Circle cx="268" cy="118" r="42" stroke="#1B3C4E" strokeWidth="18" fill="none" />
      <Circle cx="330" cy="112" r="54" stroke="#0BB5AD" strokeWidth="22" fill="none" />
    </Svg>
  );
}

const styles = StyleSheet.create({
  badge: {
    backgroundColor: '#E1F8F7',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
